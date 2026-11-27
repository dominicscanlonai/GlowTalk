require('dotenv').config();

const express = require('express');
const path = require('node:path');
const compression = require('compression');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const pino = require('pino');
const { z } = require('zod');
const { v4: uuidv4 } = require('uuid');
const StellarSdk = require('@stellar/stellar-sdk');
const { openStore } = require('./store');

const watcherHost = process.env.SERVICE_BIND_HOST || process.env.HEAVY_WATCHER_HOST || process.env.WATCHER_HOST || '127.0.0.1';
const watcherPort = Number(process.env.HEAVY_WATCHER_PORT || process.env.WATCHER_PORT || 4160);
const dbPath = path.resolve(process.cwd(), process.env.HEAVY_DB_PATH || './data/heavy.db');
const microBaseUrl = process.env.MICRO_BASE || process.env.MICRO_BASE_URL || 'http://127.0.0.1:3100';
const horizonUrl = process.env.STELLAR_HORIZON_URL || 'https://horizon.stellar.org';
const watchAccount = process.env.STELLAR_WATCH_ACCOUNT || process.env.WATCH_ACCOUNT;
const initialCursor = process.env.WATCHER_STREAM_CURSOR || 'now';
const internalServiceToken = process.env.INTERNAL_SERVICE_TOKEN || (process.env.NODE_ENV !== 'production' ? 'dev-internal-token-change-me' : null);

const db = openStore(dbPath);
const app = express();
const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: ['*.secret', '*.secretKey', '*.seed', '*.authorization', '*.x-internal-service-token'],
    censor: '[redacted]'
  },
  transport: process.env.NODE_ENV !== 'production'
    ? { target: 'pino-pretty', options: { colorize: false } }
    : undefined
});
const server = new StellarSdk.Horizon.Server(horizonUrl);
const STELLAR_PUBLIC_KEY_REGEX = /^G[A-Z0-9]{20,120}$/;

app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX || 300),
  standardHeaders: true,
  legacyHeaders: false
}));
app.use((error, _req, res, next) => {
  if (error && error.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, error: 'Invalid JSON body' });
  }
  return next(error);
});
app.use((req, res, next) => {
  const startedAt = Date.now();
  res.on('finish', () => {
    logger.info({ method: req.method, path: req.path, statusCode: res.statusCode, durationMs: Date.now() - startedAt }, 'request complete');
  });
  next();
});

function envNumber(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function createRouteLimiter({ windowMs, max, error }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ ok: false, error })
  });
}

const paymentSimulationLimiter = createRouteLimiter({
  windowMs: envNumber('WATCHER_SIMULATE_PAYMENT_RATE_LIMIT_WINDOW_MS', 60 * 1000),
  max: envNumber('WATCHER_SIMULATE_PAYMENT_RATE_LIMIT_MAX', 25),
  error: 'Too many payment simulation attempts'
});

const simulationSchema = z.object({
  txHash: z.string().min(1).optional(),
  stellarOperationId: z.string().min(1).optional(),
  fromWallet: z.string().min(1).refine((value) => looksLikeStellarPublicKey(value), 'Invalid fromWallet public key'),
  toWallet: z.string().min(1).refine((value) => looksLikeStellarPublicKey(value), 'Invalid toWallet public key'),
  amount: z.string().min(1).refine((value) => /^(0|[1-9]\d*)(\.\d{1,7})?$/.test(value) && Number(value) > 0, 'Invalid amount format'),
  assetCode: z.string().min(1).default('XLM'),
  memo: z.string().optional().default('simulated payment event'),
  relatedMessagePublicId: z.string().optional()
});

const getWatcherState = db.prepare(`SELECT * FROM watcher_state WHERE watcher_key = ?`);
const upsertWatcherState = db.prepare(`
  INSERT INTO watcher_state (watcher_key, last_cursor, last_seen_at, last_error, updated_at)
  VALUES (?, ?, ?, ?, datetime('now'))
  ON CONFLICT(watcher_key) DO UPDATE SET
    last_cursor = excluded.last_cursor,
    last_seen_at = excluded.last_seen_at,
    last_error = excluded.last_error,
    updated_at = datetime('now')
`);
const insertPayment = db.prepare(`
  INSERT OR IGNORE INTO payment_events (
    public_id, stellar_id, transaction_hash, from_account, to_account, amount, asset_code, memo, raw_json, relayed_to_micro
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const markRelayed = db.prepare(`UPDATE payment_events SET relayed_to_micro = 1 WHERE stellar_id = ?`);
const recentPayments = db.prepare(`SELECT * FROM payment_events ORDER BY id DESC LIMIT ?`);

let streamHandle = null;
let watcherStartedAt = new Date().toISOString();
let lastRelayError = null;

function hasValidInternalServiceToken(req) {
  const headerToken = req.headers['x-internal-service-token'];
  if (!headerToken || !internalServiceToken) return false;
  const left = Buffer.from(String(headerToken));
  const right = Buffer.from(String(internalServiceToken));
  if (left.length !== right.length) return false;
  return require('node:crypto').timingSafeEqual(left, right);
}

function requireInternalService(req, res, next) {
  if (!hasValidInternalServiceToken(req)) {
    return res.status(401).json({ ok: false, error: 'Internal service token required' });
  }
  return next();
}

function dbHealth() {
  try {
    const row = db.prepare(`SELECT COUNT(*) AS c FROM sqlite_master WHERE type = 'table'`).get();
    return { connected: true, file: path.basename(dbPath), tableCount: Number(row?.c || 0) };
  } catch (error) {
    return { connected: false, file: path.basename(dbPath), error: error.message };
  }
}

function getAssetCode(record) {
  if (record.asset_type === 'native') return 'XLM';
  return record.asset_code || record.asset_type || 'UNKNOWN';
}

async function recordTransactionInMicro(payload) {
  const response = await fetch(`${microBaseUrl}/transactions/record`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(internalServiceToken ? { 'x-internal-service-token': internalServiceToken } : {}) },
    body: JSON.stringify(payload)
  });

  const json = await response.json();
  if (!response.ok) {
    throw new Error(`Micro transaction record failed: ${response.status} ${JSON.stringify(json)}`);
  }
  return json;
}

async function relayAuditToMicro(eventPayload) {
  const response = await fetch(`${microBaseUrl}/audit/relay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(internalServiceToken ? { 'x-internal-service-token': internalServiceToken } : {}) },
    body: JSON.stringify(eventPayload)
  });

  const json = await response.json();
  if (!response.ok) {
    throw new Error(`Micro audit relay failed: ${response.status} ${JSON.stringify(json)}`);
  }
  return json;
}

async function handlePayment(record) {
  const publicId = uuidv4();
  const stellarId = String(record.id);
  const transactionHash = record.transaction_hash || null;
  const amount = record.amount || null;
  const fromWallet = record.from || null;
  const toWallet = record.to || null;
  const assetCode = getAssetCode(record);
  const relatedMessagePublicId = record.related_message_public_id || null;

  insertPayment.run(
    publicId,
    stellarId,
    transactionHash,
    fromWallet,
    toWallet,
    amount,
    assetCode,
    record.memo || null,
    JSON.stringify(record),
    0
  );

  let transactionResult = null;
  let auditResult = null;

  try {
    transactionResult = await recordTransactionInMicro({
      txHash: transactionHash,
      stellarOperationId: stellarId,
      fromWallet,
      toWallet,
      amount,
      assetCode,
      memo: record.memo || null,
      status: record.simulated ? 'simulated' : 'observed',
      relatedMessagePublicId,
      confirmedAt: record.simulated ? null : new Date().toISOString()
    });

    auditResult = await relayAuditToMicro({
      eventType: 'stellar_payment',
      sender: fromWallet,
      recipient: toWallet,
      amount,
      assetCode,
      transactionHash,
      relatedMessagePublicId,
      relatedTransactionPublicId: transactionResult.transaction.publicId,
      confirmationState: record.simulated ? 'simulated' : 'observed',
      payload: record
    });

    markRelayed.run(stellarId);
    lastRelayError = null;
  } catch (error) {
    lastRelayError = error.message;
    logger.error({ err: error.message, transactionHash }, 'payment handling relay error');
  }

  if (!record.simulated) {
    upsertWatcherState.run('stellar-main', record.paging_token, new Date().toISOString(), null);
  }
  return { publicId, stellarId, transactionResult, auditResult };
}

function startStream() {
  if (!watchAccount) {
    const message = 'STELLAR_WATCH_ACCOUNT is required';
    upsertWatcherState.run('stellar-main', initialCursor, null, message);
    throw new Error(message);
  }

  const saved = getWatcherState.get('stellar-main');
  const savedCursor = saved?.last_cursor;
  const cursor = savedCursor && !String(savedCursor).startsWith('sim-') ? savedCursor : initialCursor;

  streamHandle = server
    .payments()
    .forAccount(watchAccount)
    .cursor(cursor)
    .stream({
      onmessage: async (record) => {
        try {
          if (record.type !== 'payment') return;
          await handlePayment(record);
        } catch (error) {
          upsertWatcherState.run('stellar-main', record?.paging_token || cursor, new Date().toISOString(), error.message);
          logger.error({ err: error.message }, 'Watcher processing error');
        }
      },
      onerror: (error) => {
        upsertWatcherState.run('stellar-main', cursor, new Date().toISOString(), error.message);
        logger.error({ err: error.message }, 'Watcher stream error');
        setTimeout(() => {
          try {
            startStream();
          } catch (restartError) {
            logger.error({ err: restartError.message }, 'Watcher restart error');
          }
        }, 5000);
      }
    });

  upsertWatcherState.run('stellar-main', cursor, new Date().toISOString(), null);
}

function buildWatcherStatusPayload() {
  const state = getWatcherState.get('stellar-main') || null;
  const paymentRows = recentPayments.all(10);
  const recentPaymentSample = paymentRows.slice(0, 5).map((row) => ({
    publicId: row.public_id,
    transactionHash: row.transaction_hash,
    assetCode: row.asset_code,
    amount: row.amount,
    relayedToMicro: Boolean(row.relayed_to_micro),
    createdAt: row.created_at
  }));
  const lower = horizonUrl.toLowerCase();
  const horizonNetworkHint = lower.includes('testnet') ? 'TESTNET' : (lower.includes('stellar.org') ? 'PUBLIC' : 'UNKNOWN');
  return {
    ok: true,
    service: 'glowtalk-heavy-watcher',
    node: 'heavy-watcher',
    host: watcherHost,
    port: watcherPort,
    db: dbHealth(),
    startedAt: watcherStartedAt,
    security: { internalServiceTokenConfigured: Boolean(internalServiceToken) },
    streamActive: Boolean(streamHandle),
    lastRelayError,
    networkAlignment: {
      horizonNetworkHint,
      ok: horizonNetworkHint === 'UNKNOWN' ? null : true
    },
    watcherState: state
      ? {
          watcherKey: state.watcher_key,
          lastCursor: state.last_cursor,
          lastSeenAt: state.last_seen_at,
          updatedAt: state.updated_at,
          hasError: Boolean(state.last_error)
        }
      : null,
    watchAccountConfigured: Boolean(watchAccount),
    recentPaymentCount: paymentRows.length,
    recentPaymentSample
  };
}

app.get('/', (_req, res) => {
  res.json(buildWatcherStatusPayload());
});

app.get('/health', (_req, res) => {
  res.json(buildWatcherStatusPayload());
});

app.get('/status', (_req, res) => {
  res.json(buildWatcherStatusPayload());
});

app.get('/watcher/status', (_req, res) => {
  res.json(buildWatcherStatusPayload());
});

app.post('/simulate/payment', requireInternalService, paymentSimulationLimiter, async (req, res) => {
  const parsed = simulationSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'Invalid payment simulation payload', issues: parsed.error.flatten() });
  }

  const data = parsed.data;
  const now = new Date().toISOString();
  const transactionHash = data.txHash || `sim-${uuidv4()}`;
  const stellarOperationId = data.stellarOperationId || `sim-op-${uuidv4()}`;
  const record = {
    id: stellarOperationId,
    paging_token: `sim-${Date.now()}`,
    type: 'payment',
    from: data.fromWallet,
    to: data.toWallet,
    amount: data.amount,
    asset_type: data.assetCode === 'XLM' ? 'native' : 'credit_alphanum4',
    asset_code: data.assetCode,
    memo: data.memo,
    transaction_hash: transactionHash,
    created_at: now,
    related_message_public_id: data.relatedMessagePublicId || null,
    simulated: true
  };

  const stored = await handlePayment(record);
  logger.info({ transactionHash, publicId: stored.publicId, relatedMessagePublicId: data.relatedMessagePublicId || null }, 'simulated payment event stored');
  res.status(201).json({
    ok: true,
    simulated: true,
    transactionHash,
    stellarOperationId,
    publicId: stored.publicId,
    stellarId: stored.stellarId,
    transactionResult: stored.transactionResult,
    auditRelayResult: stored.auditResult
  });
});

app.listen(watcherPort, watcherHost, () => {
  logger.info({ host: watcherHost, port: watcherPort, dbFile: path.basename(dbPath), internalServiceTokenConfigured: Boolean(internalServiceToken), watchAccountConfigured: Boolean(watchAccount) }, 'glowtalk-heavy-watcher listening');
  try {
    startStream();
    logger.info('Stellar watcher stream started');
  } catch (error) {
    logger.error({ err: error.message }, 'Unable to start watcher stream');
  }
});
function looksLikeStellarPublicKey(value) {
  return typeof value === 'string' && STELLAR_PUBLIC_KEY_REGEX.test(value);
}
