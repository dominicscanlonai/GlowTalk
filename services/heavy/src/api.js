require('dotenv').config();

const express = require('express');
const path = require('node:path');
const compression = require('compression');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const pino = require('pino');
const { z } = require('zod');
const StellarSdk = require('@stellar/stellar-sdk');
const { openStore } = require('./store');

const app = express();
const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: ['*.secret', '*.secretKey', '*.seed', '*.authorization', '*.x-internal-service-token', '*.unsignedTransactionXdr', '*.unsignedXdr', '*.xdr'],
    censor: '[redacted]'
  },
  transport: process.env.NODE_ENV !== 'production'
    ? { target: 'pino-pretty', options: { colorize: false } }
    : undefined
});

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

const host = process.env.SERVICE_BIND_HOST || process.env.HEAVY_API_HOST || '127.0.0.1';
const port = Number(process.env.HEAVY_API_PORT || 4100);
const dbPath = path.resolve(process.cwd(), process.env.HEAVY_DB_PATH || './data/heavy.db');
const microBaseUrl = process.env.MICRO_BASE || process.env.MICRO_BASE_URL || 'http://127.0.0.1:3100';
const stellarNetwork = process.env.HEAVY_API_STELLAR_NETWORK || process.env.STELLAR_NETWORK || 'PUBLIC';
const horizonUrl = process.env.HEAVY_API_STELLAR_HORIZON_URL || process.env.STELLAR_HORIZON_URL || 'https://horizon.stellar.org';
const testnetNetwork = 'TESTNET';
const publicNetwork = 'PUBLIC';
const testnetHorizonUrl = 'https://horizon-testnet.stellar.org';
const publicHorizonUrl = 'https://horizon.stellar.org';
const preparePaymentTimeoutSeconds = Number(process.env.HEAVY_API_PREPARE_PAYMENT_TIMEOUT_SECONDS || 300);
const internalServiceToken = process.env.INTERNAL_SERVICE_TOKEN || (process.env.NODE_ENV !== 'production' ? 'dev-internal-token-change-me' : null);
const db = openStore(dbPath);
const horizon = new StellarSdk.Horizon.Server(horizonUrl);
const AMOUNT_REGEX = /^(0|[1-9]\d*)(\.\d{1,7})?$/;
const STELLAR_PUBLIC_KEY_REGEX = /^G[A-Z0-9]{20,120}$/;

const getPayments = db.prepare(`SELECT * FROM payment_events ORDER BY id DESC LIMIT ?`);
const getWatcherState = db.prepare(`SELECT * FROM watcher_state WHERE watcher_key = ?`);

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

const walletSyncLimiter = createRouteLimiter({
  windowMs: envNumber('HEAVY_WALLET_SYNC_RATE_LIMIT_WINDOW_MS', 60 * 1000),
  max: envNumber('HEAVY_WALLET_SYNC_RATE_LIMIT_MAX', 30),
  error: 'Too many wallet sync attempts'
});
const preparePaymentLimiter = createRouteLimiter({
  windowMs: envNumber('HEAVY_PREPARE_PAYMENT_RATE_LIMIT_WINDOW_MS', 60 * 1000),
  max: envNumber('HEAVY_PREPARE_PAYMENT_RATE_LIMIT_MAX', 30),
  error: 'Too many payment preparation attempts'
});

const syncWalletSchema = z.object({
  userId: z.string().min(1),
  walletPublicId: z.string().min(1),
  stellarPublicKey: z.string().min(1).refine((value) => looksLikeStellarPublicKey(value), 'Invalid Stellar public key'),
  network: z.enum([testnetNetwork, publicNetwork]).optional()
});

const preparePaymentSchema = z.object({
  sourcePublicKey: z.string().min(1).refine((value) => StellarSdk.StrKey.isValidEd25519PublicKey(value), 'Invalid source public key'),
  destinationPublicKey: z.string().min(1).refine((value) => StellarSdk.StrKey.isValidEd25519PublicKey(value), 'Invalid destination public key'),
  amount: z.string().min(1).refine((value) => AMOUNT_REGEX.test(value) && Number(value) > 0, 'Invalid amount format'),
  memo: z.string().max(28).optional().nullable(),
  network: z.enum([testnetNetwork, publicNetwork]).default(testnetNetwork)
});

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

function buildNetworkAlignment() {
  const lower = horizonUrl.toLowerCase();
  const horizonNetworkHint = lower.includes('testnet') ? testnetNetwork : (lower.includes('stellar.org') ? publicNetwork : 'UNKNOWN');
  return {
    configuredNetwork: stellarNetwork,
    horizonNetworkHint,
    ok: horizonNetworkHint === 'UNKNOWN' ? null : horizonNetworkHint === stellarNetwork
  };
}

function buildStatusPayload() {
  return {
    ok: true,
    service: 'glowtalk-heavy-api',
    node: 'heavy-api',
    host,
    port,
    db: dbHealth(),
    stellarNetwork,
    networkAlignment: buildNetworkAlignment(),
    security: {
      internalServiceTokenConfigured: Boolean(internalServiceToken)
    },
    uptimeSeconds: process.uptime()
  };
}

function resolveNetworkConfig(network) {
  if (network === testnetNetwork) {
    return {
      network,
      networkPassphrase: StellarSdk.Networks.TESTNET,
      horizonUrl: testnetHorizonUrl,
      server: new StellarSdk.Horizon.Server(testnetHorizonUrl)
    };
  }
  if (network === publicNetwork) {
    return {
      network,
      networkPassphrase: StellarSdk.Networks.PUBLIC,
      horizonUrl: publicHorizonUrl,
      server: new StellarSdk.Horizon.Server(publicHorizonUrl)
    };
  }
  throw new Error(`Unsupported network ${network}.`);
}

function normalizePaymentRow(row) {
  return {
    ...row,
    publicId: row.public_id,
    raw: JSON.parse(row.raw_json)
  };
}

function accountNotFoundPayload(publicKey) {
  return {
    ok: false,
    error: 'account_not_found',
    network: stellarNetwork,
    publicKey,
    suggestion: stellarNetwork === 'TESTNET' ? 'TESTNET account does not exist yet. Fund with Friendbot first.' : undefined
  };
}

function horizonUnavailablePayload(publicKey, error) {
  return {
    ok: false,
    error: 'horizon_unavailable',
    network: stellarNetwork,
    publicKey,
    detail: error.message
  };
}

function isAccountNotFound(error) {
  return error?.response?.status === 404 || error?.status === 404;
}

function getNativeBalance(balances) {
  const native = balances.find((balance) => balance.asset_type === 'native');
  return native?.balance || null;
}

function validatePublicKey(publicKey, fieldName) {
  if (!StellarSdk.StrKey.isValidEd25519PublicKey(publicKey)) {
    throw new Error(`${fieldName} is not a valid Stellar ed25519 public key`);
  }
}

function normalizeMemoValue(memo) {
  const value = memo == null ? '' : String(memo);
  if (Buffer.byteLength(value, 'utf8') > 28) {
    throw new Error('memo exceeds Stellar text memo limit of 28 bytes');
  }
  return value;
}

async function fetchAccountSummary(publicKey, network = stellarNetwork, { fallbackAcrossNetworks = false } = {}) {
  const networkConfig = resolveNetworkConfig(network);
  try {
    const account = await networkConfig.server.loadAccount(publicKey);
    const balances = Array.isArray(account.balances) ? account.balances : [];
    return {
      ok: true,
      network: networkConfig.network,
      publicKey,
      accountExists: true,
      accountId: account.accountId(),
      sequence: account.sequence,
      subentryCount: account.subentry_count,
      balances,
      nativeXlmBalance: getNativeBalance(balances),
      lastLedger: account.last_modified_ledger || null,
      thresholds: account.thresholds || null,
      signers: account.signers || []
    };
  } catch (error) {
    if (isAccountNotFound(error)) {
      if (fallbackAcrossNetworks && networkConfig.network === publicNetwork) {
        const testnetSummary = await fetchAccountSummary(publicKey, testnetNetwork, { fallbackAcrossNetworks: false });
        if (testnetSummary.accountExists) {
          return {
            ...testnetSummary,
            inferredFromPreferredNetwork: publicNetwork
          };
        }
      }
      return {
        ok: true,
        network: networkConfig.network,
        publicKey,
        accountExists: false,
        balances: [],
        nativeXlmBalance: null,
        lastLedger: null,
        error: 'account_not_found',
        suggestion: networkConfig.network === testnetNetwork
          ? 'TESTNET account does not exist yet. Fund with Friendbot first.'
          : 'PUBLIC account not found. If this key is intended for TESTNET, TESTNET account does not exist yet. Fund with Friendbot first.'
      };
    }
    throw error;
  }
}

async function fetchPayments(publicKey, limit = 20, network = stellarNetwork) {
  return resolveNetworkConfig(network).server.payments().forAccount(publicKey).limit(limit).order('desc').call();
}

async function fetchTransactions(publicKey, limit = 20, network = stellarNetwork) {
  return resolveNetworkConfig(network).server.transactions().forAccount(publicKey).limit(limit).order('desc').call();
}

async function postWalletSyncResult(payload) {
  const response = await fetch(`${microBaseUrl}/wallet/sync-result`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(internalServiceToken ? { 'x-internal-service-token': internalServiceToken } : {}) },
    body: JSON.stringify(payload)
  });
  const json = await response.json();
  if (!response.ok) throw new Error(`Micro wallet sync failed: ${response.status} ${JSON.stringify(json)}`);
  return json;
}

app.get('/', (_req, res) => {
  res.json(buildStatusPayload());
});

app.get('/status', (_req, res) => {
  res.json(buildStatusPayload());
});

app.get('/ping', async (_req, res) => {
  try {
    const response = await fetch(`${microBaseUrl}/status`);
    const body = await response.json();
    res.json({ ok: true, microReachable: response.ok, micro: body });
  } catch (error) {
    logger.warn({ err: error.message }, 'micro connectivity failed');
    res.status(502).json({ ok: false, microReachable: false, error: error.message });
  }
});

app.get('/audit', (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const watcherState = getWatcherState.get('stellar-main') || null;
  const payments = getPayments.all(limit).map(normalizePaymentRow);
  res.json({ ok: true, watcherState, payments });
});

app.get('/payments', (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const payments = getPayments.all(limit).map(normalizePaymentRow);
  res.json({ ok: true, payments });
});

app.get('/xlm/account/:publicKey', async (req, res) => {
  try {
    const summary = await fetchAccountSummary(req.params.publicKey, stellarNetwork, { fallbackAcrossNetworks: true });
    res.status(summary.error === 'account_not_found' ? 404 : 200).json(summary);
  } catch (error) {
    logger.warn({ err: error.message, publicKey: req.params.publicKey }, 'xlm account lookup failed');
    res.status(502).json(horizonUnavailablePayload(req.params.publicKey, error));
  }
});

app.get('/xlm/account/:publicKey/balance', async (req, res) => {
  try {
    const summary = await fetchAccountSummary(req.params.publicKey, stellarNetwork, { fallbackAcrossNetworks: true });
    if (!summary.accountExists) return res.status(404).json(summary);
    res.json({
      ok: true,
      network: summary.network,
      publicKey: summary.publicKey,
      accountExists: true,
      balances: summary.balances,
      nativeXlmBalance: summary.nativeXlmBalance,
      lastLedger: summary.lastLedger
    });
  } catch (error) {
    logger.warn({ err: error.message, publicKey: req.params.publicKey }, 'xlm balance lookup failed');
    res.status(502).json(horizonUnavailablePayload(req.params.publicKey, error));
  }
});

app.get('/xlm/account/:publicKey/payments', async (req, res) => {
  const limit = Math.min(Number(req.query.limit || 20), 50);
  try {
    const summary = await fetchAccountSummary(req.params.publicKey, stellarNetwork, { fallbackAcrossNetworks: true });
    if (!summary.accountExists) return res.status(404).json(summary);
    const payments = await fetchPayments(req.params.publicKey, limit, summary.network);
    res.json({ ok: true, network: summary.network, publicKey: req.params.publicKey, accountExists: true, payments: payments.records || [] });
  } catch (error) {
    if (isAccountNotFound(error)) return res.status(404).json(accountNotFoundPayload(req.params.publicKey));
    logger.warn({ err: error.message, publicKey: req.params.publicKey }, 'xlm payments lookup failed');
    res.status(502).json(horizonUnavailablePayload(req.params.publicKey, error));
  }
});

app.get('/xlm/account/:publicKey/transactions', async (req, res) => {
  const limit = Math.min(Number(req.query.limit || 20), 50);
  try {
    const summary = await fetchAccountSummary(req.params.publicKey, stellarNetwork, { fallbackAcrossNetworks: true });
    if (!summary.accountExists) return res.status(404).json(summary);
    const transactions = await fetchTransactions(req.params.publicKey, limit, summary.network);
    res.json({ ok: true, network: summary.network, publicKey: req.params.publicKey, accountExists: true, transactions: transactions.records || [] });
  } catch (error) {
    if (isAccountNotFound(error)) return res.status(404).json(accountNotFoundPayload(req.params.publicKey));
    logger.warn({ err: error.message, publicKey: req.params.publicKey }, 'xlm transactions lookup failed');
    res.status(502).json(horizonUnavailablePayload(req.params.publicKey, error));
  }
});

app.post('/xlm/sync-wallet', requireInternalService, walletSyncLimiter, async (req, res) => {
  const parsed = syncWalletSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid wallet sync payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const walletNetwork = data.network || stellarNetwork;

  let syncPayload;
  try {
    const summary = await fetchAccountSummary(data.stellarPublicKey, walletNetwork);
    syncPayload = {
      userId: data.userId,
      walletPublicId: data.walletPublicId,
      stellarPublicKey: data.stellarPublicKey,
      network: summary.network,
      lastKnownBalance: summary.nativeXlmBalance,
      lastSyncedAt: new Date().toISOString(),
      syncStatus: summary.accountExists ? 'ok' : 'account_not_found',
      syncError: summary.accountExists ? null : 'account_not_found',
      accountExists: summary.accountExists,
      balances: summary.balances || []
    };
  } catch (error) {
    logger.warn({ err: error.message, publicKey: data.stellarPublicKey, network: walletNetwork }, 'wallet sync horizon lookup failed');
    syncPayload = {
      userId: data.userId,
      walletPublicId: data.walletPublicId,
      stellarPublicKey: data.stellarPublicKey,
      network: walletNetwork,
      lastKnownBalance: null,
      lastSyncedAt: new Date().toISOString(),
      syncStatus: 'horizon_unavailable',
      syncError: error.message,
      accountExists: null,
      balances: []
    };
  }

  try {
    const microResult = await postWalletSyncResult(syncPayload);
    res.json({ ok: true, network: stellarNetwork, walletSync: syncPayload, micro: microResult });
  } catch (error) {
    logger.error({ err: error.message, walletPublicId: data.walletPublicId }, 'wallet sync relay failed');
    res.status(502).json({ ok: false, error: 'micro_sync_failed', detail: error.message, walletSync: syncPayload });
  }
});

app.post('/xlm/prepare-payment', preparePaymentLimiter, async (req, res) => {
  const parsed = preparePaymentSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid prepare payment payload', issues: parsed.error.flatten() });

  try {
    const data = parsed.data;
    validatePublicKey(data.sourcePublicKey, 'sourcePublicKey');
    validatePublicKey(data.destinationPublicKey, 'destinationPublicKey');
    const memo = normalizeMemoValue(data.memo);
    const networkConfig = resolveNetworkConfig(data.network);

    let sourceAccount;
    let destinationAccount;
    try {
      [sourceAccount, destinationAccount] = await Promise.all([
        networkConfig.server.loadAccount(data.sourcePublicKey),
        networkConfig.server.loadAccount(data.destinationPublicKey)
      ]);
    } catch (error) {
      if (isAccountNotFound(error)) {
        const missing = String(error?.response?.config?.url || '').includes(encodeURIComponent(data.destinationPublicKey)) || String(error?.message || '').includes(data.destinationPublicKey)
          ? 'destination'
          : 'source';
        return res.status(404).json({
          ok: false,
          error: `${missing}_account_not_found`,
          network: networkConfig.network,
          sourcePublicKey: data.sourcePublicKey,
          destinationPublicKey: data.destinationPublicKey,
          suggestion: networkConfig.network === testnetNetwork
            ? 'Use TESTNET wallets only and fund both accounts before preparing payment.'
            : 'Use PUBLIC-network wallets that already exist on Stellar before preparing payment.'
        });
      }
      throw error;
    }

    void destinationAccount;
    const fee = await networkConfig.server.fetchBaseFee();
    const txBuilder = new StellarSdk.TransactionBuilder(sourceAccount, {
      fee: String(fee),
      networkPassphrase: networkConfig.networkPassphrase
    }).addOperation(StellarSdk.Operation.payment({
      destination: data.destinationPublicKey,
      asset: StellarSdk.Asset.native(),
      amount: data.amount
    }));

    if (memo) txBuilder.addMemo(StellarSdk.Memo.text(memo));

    const transaction = txBuilder.setTimeout(preparePaymentTimeoutSeconds).build();
    const expiresAt = new Date(Date.now() + preparePaymentTimeoutSeconds * 1000).toISOString();

    return res.json({
      ok: true,
      network: networkConfig.network,
      sourcePublicKey: data.sourcePublicKey,
      destinationPublicKey: data.destinationPublicKey,
      amount: data.amount,
      memo,
      fee: transaction.fee,
      sequence: sourceAccount.sequence,
      unsignedTransactionXdr: transaction.toXDR(),
      expiresAt,
      warning: `Prepared ${networkConfig.network} unsigned transaction only. Server did not sign, store, or submit any private key material.`
    });
  } catch (error) {
    if (String(error.message || '').includes('Unsupported network')) {
      return res.status(400).json({ ok: false, error: 'unsupported_network', detail: error.message });
    }
    if (String(error.message || '').includes('memo exceeds') || String(error.message || '').includes('valid Stellar ed25519 public key')) {
      return res.status(400).json({ ok: false, error: 'invalid_prepare_payment_request', detail: error.message });
    }
    logger.warn({ err: error.message }, 'xlm prepare payment failed');
    return res.status(502).json({ ok: false, error: 'prepare_payment_failed', detail: error.message, network: req.body?.network || stellarNetwork });
  }
});

app.post('/control/restart', (_req, res) => {
  res.status(501).json({ ok: false, error: 'Restart control is not enabled in the scaffold. Wire this to authenticated PM2 control later.' });
});

app.listen(port, host, () => {
  logger.info({ host, port, dbFile: path.basename(dbPath), stellarNetwork, internalServiceTokenConfigured: Boolean(internalServiceToken) }, 'glowtalk-heavy-api listening');
});
function looksLikeStellarPublicKey(value) {
  return typeof value === 'string' && STELLAR_PUBLIC_KEY_REGEX.test(value);
}
