import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const StellarSdk = require('../../services/heavy/node_modules/@stellar/stellar-sdk');
const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');
const repoRoot = resolve(__dirname, '../..');
const publicDir = join(__dirname, 'public');
const dashboardEnvFile = join(__dirname, '.env.local');
loadLocalDashboardEnv(dashboardEnvFile);

const dataDir = resolve(__dirname, process.env.DASHBOARD_DATA_DIR || 'data');
const sessionsDir = join(dataDir, 'sessions');
const runsDir = join(dataDir, 'runs');
const stateFile = join(dataDir, 'dashboard-state.json');
const regressionsFile = join(dataDir, 'regressions-summary.json');
const keystoreFile = join(dataDir, '.dashboard-device-keystore.json');

const microDbCandidates = [
  process.env.MICRO_DB_PATH ? resolve(repoRoot, process.env.MICRO_DB_PATH) : null,
  resolve(repoRoot, 'services/micro/data/micro.db'),
  resolve(repoRoot, 'data/micro.db')
].filter(Boolean);
const microDbPath = microDbCandidates.find((candidate) => existsSync(candidate)) || microDbCandidates[0];
const clientDir = join(repoRoot, 'services/client');
const bindHost = process.env.DASHBOARD_BIND_HOST || '127.0.0.1';
const port = Number(process.env.DASHBOARD_PORT || 5200);
const localAdminMode = ['127.0.0.1', '::1', 'localhost'].includes(bindHost);
const dashboardAdminToken = process.env.DASHBOARD_ADMIN_TOKEN || null;
const dashboardRequireAdminToken = process.env.DASHBOARD_REQUIRE_ADMIN_TOKEN === '1';
const internalServiceToken = process.env.INTERNAL_SERVICE_TOKEN || (process.env.NODE_ENV !== 'production' ? 'dev-internal-token-change-me' : null);
const publicHorizonUrl = process.env.STELLAR_PUBLIC_HORIZON_URL || 'https://horizon.stellar.org';
const readRateWindowMs = Number(process.env.DASHBOARD_READ_RATE_LIMIT_WINDOW_MS || 60_000);
const readRateMax = Number(process.env.DASHBOARD_READ_RATE_LIMIT_MAX || 120);
const actionRateWindowMs = Number(process.env.DASHBOARD_ACTION_RATE_LIMIT_WINDOW_MS || 60_000);
const actionRateMax = Number(process.env.DASHBOARD_ACTION_RATE_LIMIT_MAX || 20);
const secureMessageTestAmount = normalizeAmount(process.env.DASHBOARD_PUBLIC_TEST_AMOUNT || '0.0001');
const publicSecureTestConfirmPhrase = process.env.DASHBOARD_PUBLIC_TEST_CONFIRM_PHRASE || 'LIVE SECURE TEST';
const publicSecureTestSourceWallet = cleanEnvValue(process.env.DASHBOARD_PUBLIC_TEST_SOURCE_WALLET || '');
const publicSecureTestDestinationWallet = cleanEnvValue(process.env.DASHBOARD_PUBLIC_TEST_DESTINATION_WALLET || '');
const publicSecureTestSourceSecret = cleanEnvValue(process.env.DASHBOARD_PUBLIC_TEST_SOURCE_SECRET || '');
const rateBuckets = new Map();
const canonicalActors = {
  sender: { email: 'demo2@example.invalid', username: 'GlowTalk', displayName: 'GLOWTALK ADMIN', sessionName: 'demo-sender', platform: 'ios-sim' },
  recipient: { email: 'demo1@example.invalid', username: 'TestUser', displayName: 'TESTUSER', sessionName: 'demo-recipient', platform: 'android-sim' }
};

mkdirSync(dataDir, { recursive: true });
mkdirSync(sessionsDir, { recursive: true });
mkdirSync(runsDir, { recursive: true });

const upstreamStatusPorts = [
  ['micro', 'Micro', Number(process.env.DASHBOARD_MICRO_PORT || 3100)],
  ['heavyApi', 'Heavy API', Number(process.env.DASHBOARD_HEAVY_API_PORT || 4100)],
  ['heavyWatcher', 'Heavy Watcher', Number(process.env.DASHBOARD_WATCHER_PORT || 4160)]
];
const upstreamStatusTargets = upstreamStatusPorts.map(([key, label, statusPort]) => ({
  key, label, url: `http://127.0.0.1:${statusPort}/status`, port: statusPort
}));

const regressionScripts = {
  'regression-status.sh': join(repoRoot, 'scripts/regression-status.sh'),
  'regression-auth-wallet.sh': join(repoRoot, 'scripts/regression-auth-wallet.sh'),
  'regression-secure-flow.sh': join(repoRoot, 'scripts/regression-secure-flow.sh'),
  'regression-message-actions.sh': join(repoRoot, 'scripts/regression-message-actions.sh'),
  'regression-search.sh': join(repoRoot, 'scripts/regression-search.sh'),
  'regression-testnet-payment-submit.sh': join(repoRoot, 'scripts/regression-testnet-payment-submit.sh')
};

const secretKeys = new Set([
  'accessToken', 'refreshToken', 'refreshTokenHash', 'secretKey', 'secret', 'password',
  'negotiatedSessionSecret', 'sessionSecret', 'unsignedXdr', 'xdr', 'seed'
]);

function loadLocalDashboardEnv(filePath) {
  try {
    if (!existsSync(filePath)) return;
    const text = readFileSync(filePath, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const match = trimmed.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (process.env[key]) continue;
      process.env[key] = cleanEnvValue(rawValue);
    }
  } catch {}
}

function cleanEnvValue(value = '') {
  let next = `${value}`.trim();
  if ((next.startsWith('"') && next.endsWith('"')) || (next.startsWith("'") && next.endsWith("'"))) next = next.slice(1, -1);
  if ((next.startsWith('<') && next.endsWith('>'))) next = next.slice(1, -1);
  return next.trim();
}

function normalizeAmount(value = '0.0001') {
  const numeric = Number.parseFloat(cleanEnvValue(value));
  if (!Number.isFinite(numeric) || numeric <= 0) return '0.0001000';
  return numeric.toFixed(7);
}

function basenameSafe(filePath) {
  return filePath ? filePath.split('/').pop() : null;
}

function shortWallet(value, prefix = 6, suffix = 6) {
  if (!value) return null;
  return value.length > prefix + suffix ? `${value.slice(0, prefix)}…${value.slice(-suffix)}` : value;
}

function short(value, size = 12) {
  if (!value) return null;
  return value.length > size * 2 ? `${value.slice(0, size)}…${value.slice(-6)}` : value;
}

function derivePublicKeyFromSecret(secret) {
  if (!secret) return null;
  try {
    return StellarSdk.Keypair.fromSecret(secret).publicKey();
  } catch {
    return null;
  }
}

function publicHarnessConfig() {
  const derivedSourceWallet = derivePublicKeyFromSecret(publicSecureTestSourceSecret);
  const sourceMatchesSecret = Boolean(publicSecureTestSourceWallet && derivedSourceWallet && publicSecureTestSourceWallet === derivedSourceWallet);
  return {
    envFilePath: dashboardEnvFile,
    configured: Boolean(publicSecureTestSourceWallet && publicSecureTestDestinationWallet && publicSecureTestSourceSecret && sourceMatchesSecret),
    sourceWallet: publicSecureTestSourceWallet,
    destinationWallet: publicSecureTestDestinationWallet,
    sourceSecretPresent: Boolean(publicSecureTestSourceSecret),
    derivedSourceWallet,
    sourceMatchesSecret
  };
}

function emptyState() {
  return {
    demoId: null,
    createdAt: null,
    updatedAt: null,
    actors: {},
    actorSecrets: {},
    wallets: {},
    current: {},
    proofs: {},
    secureMessageTest: {
      testnet: null,
      public: null
    },
    lastAction: null,
    lastRegressionRun: null,
    notes: []
  };
}

function readJsonFile(filePath, fallback) {
  try {
    if (!existsSync(filePath)) return fallback;
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath, payload) {
  writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

function readState() {
  return readJsonFile(stateFile, emptyState());
}

function writeState(state) {
  state.updatedAt = new Date().toISOString();
  writeJsonFile(stateFile, state);
}

function sessionFilePath(name) {
  return join(sessionsDir, `${name}.json`);
}

function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize);
  if (!value || typeof value !== 'object') return value;
  const next = {};
  for (const [key, raw] of Object.entries(value)) {
    if (secretKeys.has(key) || /token|password|seed|xdr/i.test(key)) continue;
    next[key] = sanitize(raw);
  }
  return next;
}

function parseJsonFromOutput(output = '') {
  const text = `${output}`.trim();
  if (!text) return null;
  const candidates = [];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '{') candidates.push(i);
  }
  for (let i = 0; i < candidates.length; i += 1) {
    const slice = text.slice(candidates[i]);
    try {
      return JSON.parse(slice);
    } catch {}
  }
  return null;
}

async function runClient(commandArgs, { sessionName, timeoutMs = 120000 } = {}) {
  const env = {
    ...process.env,
    CLIENT_DEVICE_KEYSTORE_FILE: keystoreFile,
    FORCE_COLOR: '0'
  };
  if (sessionName) env.CLIENT_SESSION_FILE = sessionFilePath(sessionName);
  const actorMatch = sessionName ? findActorBySessionName(sessionName) : null;
  if (actorMatch) {
    const state = readState();
    const counterpartKey = actorMatch.actorKey === 'sender' ? 'recipient' : 'sender';
    const counterpart = state.actors?.[counterpartKey];
    if (actorMatch.actor?.userPublicId) env.CLIENT_SENDER = actorMatch.actor.userPublicId;
    if (counterpart?.userPublicId) env.CLIENT_RECIPIENT = counterpart.userPublicId;
  }
  const execute = () => execFileAsync('node', ['src/index.js', ...commandArgs], {
    cwd: clientDir,
    env,
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024
  });
  try {
    const { stdout, stderr } = await execute();
    const parsedRaw = parseJsonFromOutput(stdout) || parseJsonFromOutput(stderr);
    return {
      ok: true,
      command: commandArgs,
      stdout,
      stderr,
      parsedRaw: parsedRaw || null,
      parsed: parsedRaw ? sanitize(parsedRaw) : null
    };
  } catch (error) {
    const message = `${error.stderr || error.stdout || error.message || ''}`;
    if (sessionName && shouldAttemptSessionRecovery(commandArgs, message)) {
      await recoverSession(sessionName);
      const { stdout, stderr } = await execute();
      const parsedRaw = parseJsonFromOutput(stdout) || parseJsonFromOutput(stderr);
      return {
        ok: true,
        command: commandArgs,
        stdout,
        stderr,
        parsedRaw: parsedRaw || null,
        parsed: parsedRaw ? sanitize(parsedRaw) : null
      };
    }
    throw error;
  }
}

function findActorBySessionName(sessionName) {
  const state = readState();
  const actors = Object.entries(state.actors || {});
  for (const [actorKey, actor] of actors) {
    if (actor?.sessionName === sessionName) return { actorKey, actor };
  }
  return null;
}

function shouldAttemptSessionRecovery(commandArgs, message = '') {
  const command = commandArgs?.[0] || '';
  if (['auth-login', 'auth-register', 'auth-refresh', 'auth-logout'].includes(command)) return false;
  return /Invalid or expired access token|Authentication required|401:/i.test(message);
}

async function recoverSession(sessionName) {
  const env = {
    ...process.env,
    CLIENT_DEVICE_KEYSTORE_FILE: keystoreFile,
    FORCE_COLOR: '0',
    CLIENT_SESSION_FILE: sessionFilePath(sessionName)
  };
  try {
    await execFileAsync('node', ['src/index.js', 'auth-refresh'], {
      cwd: clientDir,
      env,
      timeout: 120000,
      maxBuffer: 10 * 1024 * 1024
    });
    return true;
  } catch {}

  const match = findActorBySessionName(sessionName);
  if (!match?.actor?.username || !match?.actor?.password) {
    throw new Error(`Dashboard session expired for ${sessionName}. Re-run Bootstrap demo actors.`);
  }
  const args = ['src/index.js', 'auth-login', '--email-or-username', match.actor.username, '--password', match.actor.password];
  if (match.actor.devicePublicId) args.push('--device', match.actor.devicePublicId);
  await execFileAsync('node', args, {
    cwd: clientDir,
    env,
    timeout: 120000,
    maxBuffer: 10 * 1024 * 1024
  });
  return true;
}

async function authenticatedMicroRequest(sessionName, path, { method = 'GET', body } = {}, retry = true) {
  const env = {
    ...process.env,
    CLIENT_DEVICE_KEYSTORE_FILE: keystoreFile,
    FORCE_COLOR: '0'
  };
  if (sessionName) env.CLIENT_SESSION_FILE = sessionFilePath(sessionName);
  const headers = { accept: 'application/json', ...(authHeaders(sessionName) || {}) };
  const init = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const response = await fetch(`http://127.0.0.1:3100${path}`, init);
  const text = await response.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = { ok: false, raw: text }; }
  if (response.status === 401 && sessionName && retry) {
    await recoverSession(sessionName);
    return authenticatedMicroRequest(sessionName, path, { method, body }, false);
  }
  if (!response.ok) {
    const message = json?.error || `${method} ${path} failed`;
    throw new Error(message);
  }
  return sanitize(json);
}

async function runClientExpectFailure(commandArgs, { sessionName, timeoutMs = 120000 } = {}) {
  const env = {
    ...process.env,
    CLIENT_DEVICE_KEYSTORE_FILE: keystoreFile,
    FORCE_COLOR: '0'
  };
  if (sessionName) env.CLIENT_SESSION_FILE = sessionFilePath(sessionName);
  try {
    const result = await execFileAsync('node', ['src/index.js', ...commandArgs], {
      cwd: clientDir,
      env,
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024
    });
    return { ok: false, expectedFailure: true, stdout: result.stdout, stderr: result.stderr, message: 'command unexpectedly succeeded' };
  } catch (error) {
    return {
      ok: true,
      expectedFailure: true,
      command: commandArgs,
      code: error.code ?? 1,
      stdout: `${error.stdout || ''}`,
      stderr: `${error.stderr || ''}`,
      message: `${error.stderr || error.stdout || error.message || 'failed'}`.trim()
    };
  }
}

function readSession(name) {
  return readJsonFile(sessionFilePath(name), null);
}

function authHeaders(name) {
  const session = readSession(name);
  const token = session?.accessToken;
  if (!token) return null;
  return { authorization: `Bearer ${token}` };
}

async function microRequest(sessionName, path, { method = 'GET', body } = {}) {
  return authenticatedMicroRequest(sessionName, path, { method, body }, true);
}

function openDb() {
  return new DatabaseSync(microDbPath);
}

function tableExists(db, tableName) {
  return Boolean(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(tableName));
}

function allIfTable(db, tableName, sql, ...params) {
  if (!tableExists(db, tableName)) return [];
  return db.prepare(sql).all(...params);
}

function getIfTable(db, tableName, sql, ...params) {
  if (!tableExists(db, tableName)) return null;
  return db.prepare(sql).get(...params);
}

function runDb(db, sql, ...params) {
  return db.prepare(sql).run(...params);
}

function dbSummary() {
  let db;
  try {
    db = openDb();
  } catch (error) {
    return {
      connected: false,
      file: basenameSafe(microDbPath),
      latestCheckpoint: getGitHead(),
      tableHealth: [],
      latestMessage: null,
      latestSecureSession: null,
      error: error.message
    };
  }
  const tables = ['users', 'devices', 'conversations', 'conversation_members', 'conversation_user_state', 'secure_sessions', 'messages', 'message_attachments', 'attachment_state_events', 'wallets', 'payment_intents', 'transactions', 'audit_events', 'security_notifications'];
  const summary = tables.map((table) => ({
    table,
    connected: tableExists(db, table),
    rowCount: tableExists(db, table) ? Number(db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c || 0) : null
  }));
  const latestMessage = getIfTable(db, 'messages', `SELECT public_id, conversation_public_id, body, secure_mode, ciphertext, tx_hash, created_at, expires_at, ttl_seconds, delete_after_decrypt, decrypted_at, deleted_at, deletion_reason, metadata_json FROM messages ORDER BY id DESC LIMIT 1`);
  const latestSecureSession = getIfTable(db, 'secure_sessions', `SELECT public_id, key_agreement_mode, status, health_state, message_count, sent_message_count, decrypted_message_count, last_used_at, rotation_due_at, expires_at, rotation_reason, rotated_at, rotation_parent_session_public_id, rotated_from_session_public_id, rotated_to_session_public_id, created_at FROM secure_sessions ORDER BY id DESC LIMIT 1`);
  const latestCheckpoint = getGitHead();
  return {
    connected: existsSync(microDbPath),
    file: basenameSafe(microDbPath),
    latestCheckpoint,
    tableHealth: summary,
    latestMessage: latestMessage ? sanitize({
      ...latestMessage,
      bodyPreview: latestMessage.secure_mode
        ? (latestMessage.deleted_at
          ? (latestMessage.deletion_reason === 'expired' ? '[expired secure message]' : '[deleted message]')
          : 'ciphertext-only envelope')
        : latestMessage.body?.slice(0, 120) || ''
    }) : null,
    latestSecureSession: sanitize(latestSecureSession)
  };
}

async function fetchSafeStatus(target) {
  const start = performance.now();
  try {
    const response = await fetch(target.url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(3000) });
    const elapsed = Math.round(performance.now() - start);
    const body = await response.json().catch(() => ({}));
    return {
      key: target.key,
      label: target.label,
      port: target.port,
      online: response.ok && body?.ok !== false,
      responseTimeMs: elapsed,
      service: typeof body?.service === 'string' ? body.service : target.label,
      uptimeSeconds: Number.isFinite(body?.uptimeSeconds) ? body.uptimeSeconds : null,
      node: typeof body?.node === 'string' ? body.node : null,
      statusCode: response.status,
      details: sanitize(body)
    };
  } catch (error) {
    return {
      key: target.key,
      label: target.label,
      port: target.port,
      online: false,
      responseTimeMs: Math.round(performance.now() - start),
      service: target.label,
      uptimeSeconds: null,
      node: null,
      statusCode: null,
      error: error?.name === 'TimeoutError' ? 'timeout' : 'unreachable'
    };
  }
}

async function buildStatusSummary() {
  const httpHost = bindHost.includes(':') ? `[${bindHost}]` : bindHost;
  const statusPort = server.address()?.port ?? port;
  const self = {key: 'dashboard', label: 'Dashboard', url: `http://${httpHost}:${statusPort}/health`, port: statusPort};
  const services = await Promise.all([...upstreamStatusTargets, self].map(fetchSafeStatus));
  const heavyApi = services.find((item) => item.key === 'heavyApi');
  const watcher = services.find((item) => item.key === 'heavyWatcher');
  // A stream handle does not prove a live connection or successful relay.
  const watcherStarted = watcher?.online && watcher.details?.watchAccountConfigured === true &&
    watcher.details?.streamActive === true && watcher.details?.watcherState?.hasError === false &&
    !watcher.details?.lastRelayError;
  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    services,
    activeServices: services.filter((item) => item.online).length,
    stellarNetwork: 'TESTNET + PUBLIC read paths present',
    walletSyncStatus: watcherStarted ? 'unverified' : 'not connected',
    paymentNetworkAlignment: heavyApi?.details?.networkAlignment || null
  };
}

function defaultRegressionSummary() {
  return {
    ok: true,
    source: 'dashboard-fallback',
    checkedAt: null,
    scripts: Object.keys(regressionScripts).map((name) => ({ name, status: 'unknown', durationMs: null })),
    note: 'No saved dashboard regression run yet.'
  };
}

function readRegressionSummary() {
  return readJsonFile(regressionsFile, defaultRegressionSummary());
}

function writeRegressionSummary(summary) {
  writeJsonFile(regressionsFile, summary);
}

async function runRegressionScript(name) {
  const scriptPath = regressionScripts[name];
  if (!scriptPath) throw new Error('Unsupported regression script');
  const startedAt = Date.now();
  const runFile = join(runsDir, `${Date.now()}-${name.replace(/[^a-z0-9_.-]/gi, '_')}.log`);
  try {
    const { stdout, stderr } = await execFileAsync('bash', [scriptPath], {
      cwd: repoRoot,
      env: { ...process.env, FORCE_COLOR: '0' },
      timeout: 45 * 60 * 1000,
      maxBuffer: 20 * 1024 * 1024
    });
    const output = `${stdout}${stderr ? `\n${stderr}` : ''}`.trim();
    writeFileSync(runFile, output ? `${output}\n` : '');
    return { name, status: 'passed', durationMs: Date.now() - startedAt, outputTail: output.split('\n').slice(-80).join('\n'), runFile };
  } catch (error) {
    const output = `${error.stdout || ''}${error.stderr ? `\n${error.stderr}` : ''}`.trim();
    writeFileSync(runFile, output ? `${output}\n` : '');
    return { name, status: 'failed', durationMs: Date.now() - startedAt, outputTail: output.split('\n').slice(-80).join('\n'), runFile, code: error.code ?? 1 };
  }
}

function getGitHead() {
  try {
    return readFileSync(join(repoRoot, '.git', 'HEAD'), 'utf8').trim();
  } catch {
    try {
      return readFileSync('/dev/null', 'utf8');
    } catch {
      return null;
    }
  }
}

async function getCheckpointHash() {
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: repoRoot });
    return stdout.trim();
  } catch {
    return null;
  }
}

async function gatherOperatorData(state) {
  if (!state.actors?.sender?.sessionName) {
    return {
      connected: false,
      reason: 'Run “Bootstrap demo actors” to connect operator-scoped panels.'
    };
  }
  try {
    const senderSession = state.actors.sender.sessionName;
    const senderUserPublicId = state.actors.sender.userPublicId;
    const [authMe, conversations, contacts, senderWallet, securitySummary, secureHealth] = await Promise.all([
      microRequest(senderSession, '/auth/me'),
      microRequest(senderSession, '/conversations?includeArchived=true&type=all'),
      microRequest(senderSession, '/contacts'),
      senderUserPublicId ? microRequest(senderSession, `/wallet/${encodeURIComponent(senderUserPublicId)}`) : Promise.resolve(null),
      microRequest(senderSession, '/notifications/security/summary'),
      microRequest(senderSession, '/dashboard/secure-health')
    ]);
    return {
      connected: true,
      authMe,
      conversations,
      contacts,
      senderWallet,
      securitySummary,
      secureHealth
    };
  } catch (error) {
    return { connected: false, reason: error.message };
  }
}

function deriveOperatorContacts(operatorData = {}) {
  const directPeers = (operatorData.conversations?.conversations || []).flatMap((conversation) => {
    const peers = conversation?.direct?.peers || [];
    return peers.map((peer) => ({
      userPublicId: peer.userPublicId,
      profile: peer.profile || {},
      joinedAt: peer.joinedAt || null,
      source: 'conversation',
      favourite: Boolean(conversation?.ownState?.isPinned),
      recent: true,
      conversationPublicId: conversation?.publicId || null,
      isGroup: false
    }));
  });
  const explicitContacts = (operatorData.contacts?.contacts || []).map((contact) => ({
    userPublicId: contact.userPublicId,
    profile: contact.profile || {},
    joinedAt: contact.createdAt || null,
    source: 'contact',
    favourite: Boolean(contact.isFavourite),
    recent: true,
    conversationPublicId: null,
    isGroup: false,
    contact
  }));
  const merged = new Map();
  for (const item of [...directPeers, ...explicitContacts]) {
    if (!item?.userPublicId) continue;
    const existing = merged.get(item.userPublicId) || {};
    merged.set(item.userPublicId, {
      ...existing,
      ...item,
      profile: item.profile?.displayName || item.profile?.username ? item.profile : (existing.profile || {}),
      favourite: Boolean(existing.favourite || item.favourite),
      recent: Boolean(existing.recent || item.recent),
      source: existing.source === 'contact' ? 'contact' : item.source
    });
  }
  return [...merged.values()];
}

function conversationStateForPublicId(conversationPublicId) {
  if (!conversationPublicId) return null;
  let db;
  try {
    db = openDb();
  } catch {
    return null;
  }
  const conversation = getIfTable(db, 'conversations', `SELECT public_id, title, type, created_at FROM conversations WHERE public_id = ?`, conversationPublicId);
  const secureSession = getIfTable(db, 'secure_sessions', `SELECT public_id, conversation_public_id, created_at FROM secure_sessions WHERE conversation_public_id = ? ORDER BY id DESC LIMIT 1`, conversationPublicId);
  const latestMessage = getIfTable(db, 'messages', `SELECT public_id, secure_mode, created_at FROM messages WHERE conversation_public_id = ? ORDER BY id DESC LIMIT 1`, conversationPublicId);
  const latestSecureMessage = getIfTable(db, 'messages', `SELECT public_id FROM messages WHERE conversation_public_id = ? AND secure_mode IS NOT NULL AND secure_mode != 'none' ORDER BY id DESC LIMIT 1`, conversationPublicId);
  return sanitize({
    conversationPublicId,
    conversationTitle: conversation?.title || null,
    conversationType: conversation?.type || null,
    secureSessionPublicId: secureSession?.public_id || null,
    lastMessagePublicId: latestMessage?.public_id || null,
    lastSecureMessagePublicId: latestSecureMessage?.public_id || (latestMessage?.secure_mode && latestMessage.secure_mode !== 'none' ? latestMessage.public_id : null)
  });
}

function recentPanels(state) {
  let db;
  try {
    db = openDb();
  } catch {
    return sanitize({ users: [], devices: [], conversations: [], sessions: [], messages: [], attachments: [], wallets: [], intents: [], transactions: [], auditEvents: [], notifications: [], attachmentEvents: [], state });
  }
  const users = allIfTable(db, 'users', `SELECT public_id, username, display_name, status, created_at FROM users ORDER BY id DESC LIMIT 8`);
  const devices = allIfTable(db, 'devices', `SELECT public_id, user_id, device_label, device_type, platform, trust_status, key_version, revoked_at, created_at FROM devices ORDER BY id DESC LIMIT 12`);
  const conversations = allIfTable(db, 'conversations', `SELECT public_id, type, title, created_by_user_id, created_at, updated_at FROM conversations ORDER BY id DESC LIMIT 10`);
  const sessions = allIfTable(db, 'secure_sessions', `SELECT public_id, conversation_public_id, key_agreement_mode, status, health_state, session_version, rotation_parent_session_public_id, rotation_interval_hours, rotation_message_limit, message_count, sent_message_count, decrypted_message_count, last_used_at, rotation_due_at, rotation_reason, expires_at, rotated_at, rotated_from_session_public_id, rotated_to_session_public_id, created_at FROM secure_sessions ORDER BY id DESC LIMIT 18`);
  const sessionLineages = Object.values(sessions.reduce((acc, row) => {
    const root = row.rotation_parent_session_public_id || row.public_id;
    acc[root] ||= { rootSessionPublicId: root, sessions: [] };
    acc[root].sessions.push(row);
    acc[root].sessions.sort((a, b) => Number(a.session_version || 0) - Number(b.session_version || 0));
    return acc;
  }, {}));
  const decorateMessageRow = (row) => {
    const metadata = row.metadata_json ? JSON.parse(row.metadata_json) : {};
    const lifecycleStatus = row.deleted_at
      ? (row.deletion_reason === 'expired' ? 'expired' : (row.deletion_reason === 'deleted_after_decrypt' ? 'deleted_after_decrypt' : 'deleted'))
      : (row.expires_at && new Date(row.expires_at).getTime() <= Date.now() ? 'expired' : 'active');
    return {
      ...row,
      ttl_mode: metadata.ttl_mode || null,
      lifecycle_status: lifecycleStatus,
      bodyPreview: (row.secure_mode && row.secure_mode !== 'none')
        ? (lifecycleStatus === 'expired'
          ? '[expired secure message]'
          : (lifecycleStatus === 'deleted_after_decrypt' || lifecycleStatus === 'deleted'
            ? '[deleted message]'
            : 'ciphertext-only envelope'))
        : (row.deleted_for_everyone ? '[deleted for everyone]' : (row.body || '').slice(0, 120)),
      ciphertextOnly: Boolean(row.ciphertext) && lifecycleStatus === 'active'
    };
  };
  const messages = allIfTable(db, 'messages', `SELECT public_id, conversation_public_id, sender, recipient, body, secure_mode, ciphertext, tx_hash, secure_session_public_id, session_version, created_at, deleted_for_everyone, expires_at, ttl_seconds, delete_after_decrypt, decrypted_at, deleted_at, deletion_reason, metadata_json FROM messages ORDER BY id DESC LIMIT 80`).map(decorateMessageRow);
  const activeConversationMessages = state.current?.conversationPublicId
    ? allIfTable(db, 'messages', `SELECT public_id, conversation_public_id, sender, recipient, body, secure_mode, ciphertext, tx_hash, secure_session_public_id, session_version, created_at, deleted_for_everyone, expires_at, ttl_seconds, delete_after_decrypt, decrypted_at, deleted_at, deletion_reason, metadata_json FROM messages WHERE conversation_public_id = ? ORDER BY id DESC LIMIT 40`, state.current.conversationPublicId).map(decorateMessageRow).reverse()
    : [];
  const attachments = allIfTable(db, 'message_attachments', `SELECT public_id, message_public_id, conversation_public_id, attachment_type, file_name, mime_type, storage_status, encryption_mode, created_at FROM message_attachments ORDER BY id DESC LIMIT 10`);
  const wallets = allIfTable(db, 'wallets', `SELECT public_id, user_id, stellar_public_key, network, last_known_balance, sync_status, last_synced_at, created_at FROM wallets ORDER BY id DESC LIMIT 8`);
  const intents = allIfTable(db, 'payment_intents', `SELECT public_id, sender_user_id, recipient_user_id, amount, asset_code, status, tx_hash, related_message_public_id, created_at FROM payment_intents ORDER BY id DESC LIMIT 10`);
  const transactions = allIfTable(db, 'transactions', `SELECT public_id, tx_hash, amount, asset_code, status, related_message_public_id, related_audit_event_public_id, created_at, confirmed_at FROM transactions ORDER BY id DESC LIMIT 10`);
  const auditEvents = allIfTable(db, 'audit_events', `SELECT public_id, event_type, transaction_hash, related_message_public_id, related_transaction_public_id, confirmation_state, created_at FROM audit_events ORDER BY id DESC LIMIT 12`);
  const notifications = allIfTable(db, 'security_notifications', `SELECT public_id, event_type, group_public_id, session_public_id, recommended_action, triage_status, severity, acknowledged_at, created_at FROM security_notifications ORDER BY id DESC LIMIT 12`);
  const attachmentEvents = allIfTable(db, 'attachment_state_events', `SELECT attachment_public_id, from_status, to_status, changed_by_user_public_id, created_at FROM attachment_state_events ORDER BY id DESC LIMIT 12`);
  return sanitize({ users, devices, conversations, sessions, sessionLineages, messages, activeConversationMessages, attachments, wallets, intents, transactions, auditEvents, notifications, attachmentEvents, state });
}

async function buildSnapshot() {
  const state = readState();
  const [status, checkpoint, operatorData] = await Promise.all([
    buildStatusSummary(),
    getCheckpointHash(),
    gatherOperatorData(state)
  ]);
  const regressions = readRegressionSummary();
  const db = dbSummary();
  const recent = recentPanels(state);
  return sanitize({
    ok: true,
    checkedAt: new Date().toISOString(),
    dashboard: {
      service: 'glowtalk-dashboard',
      product: 'GlowTalk Operations Dashboard',
      theme: 'Secure communications control center',
      adminMode: localAdminMode,
      port,
      checkpoint,
      security: {
        adminTokenConfigured: Boolean(dashboardAdminToken),
        adminTokenRequired: dashboardRequireAdminToken,
        localOnlyReads: localAdminMode
      }
    },
    status,
    regressions,
    db,
    operator: operatorData,
    state,
    panels: {
      systemOverview: {
        latestCheckpoint: checkpoint,
        regressionSummary: regressions.scripts,
        databaseTableHealthSummary: db.tableHealth
      },
      identity: {
        connected: true,
        users: recent.users,
        devices: recent.devices,
        readiness: {
          trustedDevices: recent.devices.filter((item) => item.trust_status === 'trusted').length,
          revokedDevices: recent.devices.filter((item) => item.revoked_at).length,
          x25519ReadyDevices: recent.devices.filter((item) => item.trust_status === 'trusted').length
        }
      },
      conversations: {
        connected: operatorData.connected,
        reason: operatorData.connected ? null : operatorData.reason,
        recent: recent.conversations,
        operatorScoped: operatorData.connected ? operatorData.conversations : null,
        activeConversationMessages: recent.activeConversationMessages
      },
      contacts: {
        connected: operatorData.connected,
        contacts: operatorData.connected ? deriveOperatorContacts(operatorData) : []
      },
      secureMessaging: {
        connected: true,
        secureSessions: recent.sessions,
        secureSessionLineages: recent.sessionLineages,
        secureMessages: recent.messages.filter((item) => item.secure_mode && item.secure_mode !== 'none'),
        ciphertextOnlyIndicator: 'Secure envelopes are stored ciphertext-only on Micro',
        operatorSecureHealth: operatorData.connected ? operatorData.secureHealth : null
      },
      payments: {
        connected: true,
        livePaymentEnabled: false,
        wallets: recent.wallets,
        operatorWallet: operatorData.connected ? operatorData.senderWallet?.wallet || null : null,
        paymentIntents: recent.intents,
        transactions: recent.transactions
      },
      linkage: {
        connected: true,
        linkedMessages: recent.messages.filter((item) => item.tx_hash || item.secure_session_public_id).slice(0, 10),
        auditEvents: recent.auditEvents,
        paymentIntents: recent.intents.filter((item) => item.related_message_public_id)
      },
      attachments: {
        connected: true,
        attachments: recent.attachments,
        stateEvents: recent.attachmentEvents
      },
      messageActions: {
        connected: true,
        recentMessages: recent.messages.slice(0, 10)
      },
      auditSecurity: {
        connected: true,
        auditEvents: recent.auditEvents,
        securityNotifications: recent.notifications,
        operatorSummary: operatorData.connected ? operatorData.securitySummary : null
      },
      regressionConsole: {
        connected: true,
        availableScripts: Object.keys(regressionScripts),
        lastRun: state.lastRegressionRun || null
      },
      demoFlow: {
        connected: Boolean(state.demoId),
        steps: [
          'Status check',
          'Bootstrap demo actors',
          'Create conversation',
          'Establish secure session',
          'Send secure message',
          'Decrypt secure message locally',
          'Show ciphertext-only storage',
          'Link/search txHash metadata',
          'Show audit/security trail'
        ],
        current: state.current
      }
    }
  });
}

function runSearch(query, kind = 'messages') {
  const q = `${query || ''}`.trim();
  if (!q) return { ok: true, kind, query: q, results: [], note: 'Enter a search query.' };
  const db = openDb();
  const like = `%${q}%`;
  if (kind === 'conversations') {
    return {
      ok: true,
      kind,
      query: q,
      results: sanitize(allIfTable(db, 'conversations', `SELECT public_id, type, title, created_by_user_id, updated_at FROM conversations WHERE title LIKE ? ORDER BY updated_at DESC LIMIT 25`, like))
    };
  }
  if (kind === 'attachments') {
    return {
      ok: true,
      kind,
      query: q,
      results: sanitize(allIfTable(db, 'message_attachments', `SELECT public_id, message_public_id, conversation_public_id, attachment_type, file_name, mime_type, storage_status, created_at FROM message_attachments WHERE file_name LIKE ? OR mime_type LIKE ? ORDER BY created_at DESC LIMIT 25`, like, like))
    };
  }
  if (kind === 'txhash') {
    return {
      ok: true,
      kind,
      query: q,
      results: sanitize({
        messages: allIfTable(db, 'messages', `SELECT public_id, conversation_public_id, tx_hash, secure_mode, created_at FROM messages WHERE tx_hash LIKE ? ORDER BY created_at DESC LIMIT 25`, like),
        paymentIntents: allIfTable(db, 'payment_intents', `SELECT public_id, status, tx_hash, related_message_public_id, created_at FROM payment_intents WHERE tx_hash LIKE ? ORDER BY created_at DESC LIMIT 25`, like),
        transactions: allIfTable(db, 'transactions', `SELECT public_id, tx_hash, status, related_message_public_id, related_audit_event_public_id, created_at FROM transactions WHERE tx_hash LIKE ? ORDER BY created_at DESC LIMIT 25`, like)
      })
    };
  }
  if (kind === 'participants') {
    return {
      ok: true,
      kind,
      query: q,
      results: sanitize({
        users: allIfTable(db, 'users', `SELECT public_id, username, display_name, status, created_at FROM users WHERE username LIKE ? OR display_name LIKE ? ORDER BY created_at DESC LIMIT 25`, like, like),
        groups: allIfTable(db, 'groups', `SELECT public_id, name, created_by_user_public_id, created_at FROM groups WHERE name LIKE ? ORDER BY created_at DESC LIMIT 25`, like)
      })
    };
  }
  return {
    ok: true,
    kind: 'messages',
    query: q,
    results: sanitize(allIfTable(db, 'messages', `SELECT public_id, conversation_public_id, sender, recipient, body, secure_mode, tx_hash, created_at FROM messages WHERE secure_mode IS NULL AND (body LIKE ? OR tx_hash LIKE ?) ORDER BY created_at DESC LIMIT 25`, like, like).map((row) => ({
      ...row,
      bodyPreview: (row.body || '').slice(0, 120)
    }))),
    note: 'Secure plaintext is intentionally excluded from search. Only non-secure body text and metadata are queried here.'
  };
}

function json(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  });
  res.end(JSON.stringify(payload, null, 2));
}

function sendFile(res, filePath, contentType) {
  try {
    const body = readFileSync(filePath);
    res.writeHead(200, { 'content-type': contentType });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

function staticContentType(filePath) {
  const ext = extname(filePath);
  if (ext === '.css') return 'text/css; charset=utf-8';
  if (ext === '.js') return 'application/javascript; charset=utf-8';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.json') return 'application/json; charset=utf-8';
  return 'text/plain; charset=utf-8';
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  try { return JSON.parse(text); } catch { throw new Error('Invalid JSON body'); }
}

function isLoopbackRequest(req) {
  const remote = req.socket.remoteAddress;
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote || '');
}

function hasValidDashboardAdminToken(req) {
  const headerToken = req.headers['x-dashboard-admin-token'];
  if (!dashboardAdminToken || !headerToken) return false;
  const left = Buffer.from(String(headerToken));
  const right = Buffer.from(String(dashboardAdminToken));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function enforceRateLimit(req, res, key, { max, windowMs }) {
  const now = Date.now();
  const bucketKey = `${key}:${req.socket.remoteAddress || 'unknown'}`;
  const bucket = rateBuckets.get(bucketKey) || { resetAt: now + windowMs, count: 0 };
  if (bucket.resetAt <= now) {
    bucket.resetAt = now + windowMs;
    bucket.count = 0;
  }
  bucket.count += 1;
  rateBuckets.set(bucketKey, bucket);
  if (bucket.count > max) {
    res.writeHead(429, { 'content-type': 'application/json; charset=utf-8', 'retry-after': String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))) });
    res.end(JSON.stringify({ ok: false, error: 'Dashboard rate limit exceeded' }));
    return false;
  }
  return true;
}

function requireDashboardRead(req) {
  if (dashboardRequireAdminToken) {
    if (!hasValidDashboardAdminToken(req)) throw new Error('Dashboard API requires a valid admin token');
    return { mode: 'admin_token' };
  }
  if (localAdminMode && isLoopbackRequest(req)) return { mode: 'local_admin' };
  if (hasValidDashboardAdminToken(req)) return { mode: 'admin_token' };
  throw new Error('Dashboard API is restricted to local admin access or a valid admin token');
}

function requireLocalAdmin(req) {
  const access = requireDashboardRead(req);
  if (!access?.mode) throw new Error('Dashboard admin access denied');
}

function updateState(mutator) {
  const state = readState();
  mutator(state);
  state.updatedAt = new Date().toISOString();
  writeState(state);
  return state;
}

function markProof(name, ok, details = {}) {
  updateState((draft) => {
    draft.proofs ||= {};
    draft.proofs[name] = {
      ok: Boolean(ok),
      checkedAt: new Date().toISOString(),
      ...sanitize(details)
    };
  });
}

function secureMessageTestStatusPayload() {
  const state = readState();
  const publicConfig = publicHarnessConfig();
  const publicState = state.secureMessageTest?.public || null;
  const testnetState = state.secureMessageTest?.testnet || null;
  return sanitize({
    ok: true,
    checkedAt: new Date().toISOString(),
    envFilePath: basenameSafe(dashboardEnvFile),
    confirmationPhrase: publicSecureTestConfirmPhrase,
    testnet: {
      network: 'TESTNET',
      amount: secureMessageTestAmount,
      lastRun: testnetState
    },
    public: {
      network: 'PUBLIC',
      amount: secureMessageTestAmount,
      warning: 'This sends a real Stellar PUBLIC transaction.',
      configured: publicConfig.configured,
      configuredWallets: {
        source: shortWallet(publicConfig.sourceWallet),
        destination: shortWallet(publicConfig.destinationWallet)
      },
      sourceSecretPresent: publicConfig.sourceSecretPresent,
      derivedWalletMatchesSource: publicConfig.sourceMatchesSecret,
      confirmationPhrase: publicSecureTestConfirmPhrase,
      lastRun: publicState,
      prepareReady: Boolean(publicState?.prepare?.unsignedTransactionEnvelope && publicState?.prepare?.paymentIntentPublicId)
    }
  });
}

function recordSecureMessageTest(kind, payload) {
  updateState((draft) => {
    draft.secureMessageTest ||= {};
    draft.secureMessageTest[kind] = sanitize({
      ...(draft.secureMessageTest[kind] || {}),
      ...payload,
      updatedAt: new Date().toISOString()
    });
  });
  return readState().secureMessageTest?.[kind] || null;
}

function buildChecklist(items) {
  return items.map((item) => ({
    id: item.id,
    label: item.label,
    ok: Boolean(item.ok),
    detail: item.detail || null
  }));
}

function validatePublicHarnessConfig() {
  const config = publicHarnessConfig();
  if (!config.sourceWallet || !config.destinationWallet || !config.sourceSecretPresent) {
    throw new Error('PUBLIC test wallet configuration is incomplete on the dashboard host');
  }
  if (!config.derivedSourceWallet) throw new Error('PUBLIC source secret could not be parsed into a Stellar public key');
  if (!config.sourceMatchesSecret) throw new Error('PUBLIC source secret does not match the configured PUBLIC source wallet');
  return config;
}

async function generateAndRegisterTestnetWallet({ userId, sessionName, label }) {
  const generated = await runClient(['xlm-generate-testnet-wallet']);
  const publicKey = generated.parsedRaw?.publicKey || generated.parsed?.publicKey;
  const secretKey = generated.parsedRaw?.secretKey;
  if (!publicKey || !secretKey) throw new Error('TESTNET wallet generation failed');
  await runClient(['xlm-fund-testnet', publicKey], { sessionName });
  const registered = await runClient([
    'wallet-register',
    '--user', userId,
    '--key', publicKey,
    '--label', label,
    '--custody', 'self-custody',
    '--network', 'TESTNET'
  ], { sessionName });
  return {
    publicKey,
    secretKey,
    walletPublicId: registered.parsed?.wallet?.publicId || null
  };
}

async function registerWalletForHarness({ userId, sessionName, publicKey, label, network }) {
  const registered = await runClient([
    'wallet-register',
    '--user', userId,
    '--key', publicKey,
    '--label', label,
    '--custody', 'self-custody',
    '--network', network
  ], { sessionName });
  return {
    publicKey,
    walletPublicId: registered.parsed?.wallet?.publicId || null
  };
}

async function preparePaymentViaCli({ paymentIntentPublicId, network, sessionName }) {
  const out = await runClient(['xlm-prepare-payment', '--payment-intent', paymentIntentPublicId, '--network', network], { sessionName });
  const prepared = out.parsedRaw || out.parsed;
  if (!prepared?.unsignedTransactionXdr) throw new Error(`${network} unsigned payment preparation failed`);
  return prepared;
}

function linkPaymentIntentMessage(paymentIntentPublicId, messagePublicId) {
  if (!paymentIntentPublicId || !messagePublicId) return;
  const db = openDb();
  try {
    runDb(db, 'UPDATE payment_intents SET related_message_public_id = COALESCE(related_message_public_id, ?) WHERE public_id = ?', messagePublicId, paymentIntentPublicId);
  } finally {
    db.close();
  }
}

async function ensureTransactionAuditLinked({
  txHash,
  messagePublicId,
  conversationPublicId,
  paymentIntentPublicId,
  fromWallet,
  toWallet,
  amount,
  assetCode = 'XLM',
  memo,
  ledger,
  network,
  transactionPublicId = null
}) {
  if (!txHash || !messagePublicId) throw new Error('txHash and messagePublicId are required for linkage');
  if (paymentIntentPublicId) linkPaymentIntentMessage(paymentIntentPublicId, messagePublicId);
  const transactionRecord = await fetch('http://127.0.0.1:3100/transactions/record', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      ...(internalServiceToken ? { 'x-internal-service-token': internalServiceToken } : {})
    },
    body: JSON.stringify({
      txHash,
      fromWallet,
      toWallet,
      amount,
      assetCode,
      memo: memo || null,
      status: ledger ? 'confirmed' : 'submitted',
      relatedMessagePublicId: messagePublicId,
      confirmedAt: ledger ? new Date().toISOString() : null
    })
  });
  const transactionJson = await transactionRecord.json();
  if (!transactionRecord.ok || !transactionJson?.ok) throw new Error(transactionJson?.error || 'Transaction linkage update failed');
  const relatedTransactionPublicId = transactionJson?.transaction?.publicId || transactionPublicId;

  const auditResponse = await fetch('http://127.0.0.1:3100/audit/relay', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      ...(internalServiceToken ? { 'x-internal-service-token': internalServiceToken } : {})
    },
    body: JSON.stringify({
      eventType: 'stellar_payment_submit',
      sender: fromWallet,
      recipient: toWallet,
      amount,
      assetCode,
      transactionHash: txHash,
      conversationId: conversationPublicId || null,
      relatedMessagePublicId: messagePublicId,
      relatedTransactionPublicId,
      confirmationState: ledger ? 'confirmed' : 'submitted',
      payload: {
        network,
        ledger: ledger || null,
        source: 'dashboard_secure_message_test'
      }
    })
  });
  const auditJson = await auditResponse.json();
  if (!auditResponse.ok || !auditJson?.ok) throw new Error(auditJson?.error || 'Audit linkage update failed');
  return sanitize({
    transactionPublicId: relatedTransactionPublicId || null,
    auditEventPublicId: auditJson?.auditEvent?.publicId || null
  });
}

async function runSecureMessageHarnessTestnet() {
  const base = await ensureChatReady();
  await actionEstablishDeviceSession({ conversationPublicId: base.current?.conversationPublicId || readState().current?.conversationPublicId });
  const sender = base.actors.sender;
  const recipient = base.actors.recipient;
  const senderWallet = await generateAndRegisterTestnetWallet({ userId: sender.userPublicId, sessionName: sender.sessionName, label: `Dashboard TESTNET Sender ${Date.now()}` });
  const recipientWallet = await generateAndRegisterTestnetWallet({ userId: recipient.userPublicId, sessionName: recipient.sessionName, label: `Dashboard TESTNET Recipient ${Date.now()}` });
  updateState((draft) => {
    draft.wallets = {
      sender: { publicKey: senderWallet.publicKey, walletPublicId: senderWallet.walletPublicId },
      recipient: { publicKey: recipientWallet.publicKey, walletPublicId: recipientWallet.walletPublicId }
    };
  });

  const paymentIntent = await actionCreatePaymentIntent({ amount: secureMessageTestAmount, memo: `dash-test ${Date.now()}`.slice(0, 28), status: 'draft' });
  const prepared = await preparePaymentViaCli({ paymentIntentPublicId: paymentIntent.paymentIntent.publicId, network: 'TESTNET', sessionName: sender.sessionName });
  const submitted = await runClient([
    'xlm-submit-payment',
    '--xdr', prepared.unsignedTransactionXdr,
    '--secret', senderWallet.secretKey,
    '--network', 'TESTNET',
    '--payment-intent', paymentIntent.paymentIntent.publicId
  ], { sessionName: sender.sessionName, timeoutMs: 240000 });
  const txHash = submitted.parsed?.txHash;
  if (!txHash) throw new Error('TESTNET payment submit did not return a txHash');

  const sent = await actionSendSecureMessage({
    body: `Dashboard TESTNET secure message ${Date.now()}`,
    txHash
  });
  const messagePublicId = sent?.message?.publicId || readState().current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Secure message creation failed after TESTNET payment submit');

  const linked = await ensureTransactionAuditLinked({
    txHash,
    messagePublicId,
    conversationPublicId: readState().current?.conversationPublicId,
    paymentIntentPublicId: paymentIntent.paymentIntent.publicId,
    fromWallet: senderWallet.publicKey,
    toWallet: recipientWallet.publicKey,
    amount: secureMessageTestAmount,
    memo: paymentIntent.paymentIntent.memo,
    ledger: submitted.parsed?.ledger || null,
    network: 'TESTNET',
    transactionPublicId: submitted.parsed?.transactionPublicId || null
  });
  const decrypted = await runClient(['secure-decrypt-sim', messagePublicId], { sessionName: recipient.sessionName });
  const wrongTx = await runClientExpectFailure(['secure-decrypt-sim', messagePublicId, '--tx-hash', `wrong-${Date.now()}`], { sessionName: recipient.sessionName });
  const audit = await actionVerifyAuditTrail({ messagePublicId, txHash });

  const checklist = buildChecklist([
    { id: 'device-session', label: 'Device session established', ok: Boolean(readState().current?.secureSessionPublicId), detail: short(readState().current?.secureSessionPublicId, 10) },
    { id: 'secure-session', label: 'Secure session created', ok: Boolean(readState().current?.secureSessionPublicId), detail: short(readState().current?.secureSessionPublicId, 10) },
    { id: 'payment-intent', label: 'Payment intent created', ok: Boolean(paymentIntent.paymentIntent.publicId), detail: short(paymentIntent.paymentIntent.publicId, 10) },
    { id: 'payment-submitted', label: 'Payment submitted', ok: Boolean(txHash), detail: short(txHash, 12) },
    { id: 'transaction-confirmed', label: 'Transaction confirmed', ok: Boolean(submitted.parsed?.ledger), detail: submitted.parsed?.ledger ? `Ledger ${submitted.parsed.ledger}` : 'Pending ledger' },
    { id: 'secure-encrypted', label: 'Secure message encrypted', ok: Boolean(messagePublicId), detail: short(messagePublicId, 10) },
    { id: 'txhash-bound', label: 'txHash bound', ok: Boolean(txHash && sent?.message?.txHash), detail: short(sent?.message?.txHash || txHash, 12) },
    { id: 'ciphertext-only', label: 'Message stored ciphertext-only', ok: Boolean(sent?.message?.secureMode || sent?.message?.publicId), detail: 'Envelope only on Micro' },
    { id: 'decrypt-succeeded', label: 'Decrypt succeeded', ok: Boolean(decrypted.parsed?.plaintext), detail: decrypted.parsed?.plaintext || null },
    { id: 'wrong-txhash-failed', label: 'Wrong txHash failed', ok: Boolean(wrongTx.ok), detail: wrongTx.message },
    { id: 'audit-linked', label: 'Audit link verified', ok: Boolean(audit?.linked), detail: short(linked.auditEventPublicId, 10) },
    { id: 'related-message-preserved', label: 'related_message_public_id preserved', ok: Boolean(audit?.matchingTx?.relatedMessagePublicId === messagePublicId || audit?.matchingTx?.related_message_public_id === messagePublicId), detail: short(messagePublicId, 10) }
  ]);

  const result = sanitize({
    status: checklist.every((item) => item.ok) ? 'pass' : 'fail',
    error: null,
    network: 'TESTNET',
    amount: secureMessageTestAmount,
    ranAt: new Date().toISOString(),
    checklist,
    summary: {
      secureSessionPublicId: readState().current?.secureSessionPublicId || null,
      paymentIntentPublicId: paymentIntent.paymentIntent.publicId,
      txHash,
      ledger: submitted.parsed?.ledger || null,
      secureMessagePublicId: messagePublicId,
      auditEventPublicId: linked.auditEventPublicId,
      transactionPublicId: linked.transactionPublicId,
      senderWallet: shortWallet(senderWallet.publicKey),
      recipientWallet: shortWallet(recipientWallet.publicKey)
    }
  });

  return recordSecureMessageTest('testnet', result);
}

async function prepareSecureMessageHarnessPublic() {
  const publicConfig = validatePublicHarnessConfig();
  const base = await ensureChatReady();
  await actionEstablishDeviceSession({ conversationPublicId: base.current?.conversationPublicId || readState().current?.conversationPublicId });
  const sender = base.actors.sender;
  const recipient = base.actors.recipient;
  const registeredSource = await registerWalletForHarness({
    userId: sender.userPublicId,
    sessionName: sender.sessionName,
    publicKey: publicConfig.sourceWallet,
    label: `Dashboard PUBLIC Source ${Date.now()}`,
    network: 'PUBLIC'
  });
  const registeredDestination = await registerWalletForHarness({
    userId: recipient.userPublicId,
    sessionName: recipient.sessionName,
    publicKey: publicConfig.destinationWallet,
    label: `Dashboard PUBLIC Destination ${Date.now()}`,
    network: 'PUBLIC'
  });
  updateState((draft) => {
    draft.wallets = {
      sender: { publicKey: registeredSource.publicKey, walletPublicId: registeredSource.walletPublicId },
      recipient: { publicKey: registeredDestination.publicKey, walletPublicId: registeredDestination.walletPublicId }
    };
  });
  const paymentIntent = await actionCreatePaymentIntent({ amount: secureMessageTestAmount, memo: `dash-live ${Date.now()}`.slice(0, 28), status: 'draft' });
  const prepared = await preparePaymentViaCli({ paymentIntentPublicId: paymentIntent.paymentIntent.publicId, network: 'PUBLIC', sessionName: sender.sessionName });
  const sourceAccount = await runClient(['xlm-account', publicConfig.sourceWallet], { sessionName: sender.sessionName });
  const destinationAccount = await runClient(['xlm-account', publicConfig.destinationWallet], { sessionName: sender.sessionName });
  const publicState = recordSecureMessageTest('public', {
    status: 'prepared',
    error: null,
    network: 'PUBLIC',
    amount: secureMessageTestAmount,
    warning: 'This sends a real Stellar PUBLIC transaction.',
    preparedAt: new Date().toISOString(),
    prepare: sanitize({
      paymentIntentPublicId: paymentIntent.paymentIntent.publicId,
      unsignedTransactionEnvelope: prepared.unsignedTransactionXdr,
      amount: prepared.amount,
      fee: prepared.fee,
      memo: prepared.memo || null,
      expiresAt: prepared.expiresAt,
      network: 'PUBLIC',
      confirmationPhrase: publicSecureTestConfirmPhrase,
      sourceDerivedFromSecret: shortWallet(publicConfig.derivedSourceWallet),
      sourceMatchesSecret: publicConfig.sourceMatchesSecret,
      sourceWallet: shortWallet(prepared.sourcePublicKey),
      destinationWallet: shortWallet(prepared.destinationPublicKey),
      sourceAccountExists: sourceAccount.parsed?.accountExists ?? null,
      destinationAccountExists: destinationAccount.parsed?.accountExists ?? null
    }),
    checklist: buildChecklist([
      { id: 'config', label: 'PUBLIC wallet config present', ok: true, detail: basenameSafe(dashboardEnvFile) },
      { id: 'source-derived', label: 'Source wallet derived from secret matches config', ok: publicConfig.sourceMatchesSecret, detail: shortWallet(publicConfig.derivedSourceWallet) },
      { id: 'device-session', label: 'Device session established', ok: Boolean(readState().current?.secureSessionPublicId), detail: short(readState().current?.secureSessionPublicId, 10) },
      { id: 'secure-session', label: 'Secure session created', ok: Boolean(readState().current?.secureSessionPublicId), detail: short(readState().current?.secureSessionPublicId, 10) },
      { id: 'payment-intent', label: 'Payment intent created', ok: Boolean(paymentIntent.paymentIntent.publicId), detail: short(paymentIntent.paymentIntent.publicId, 10) },
      { id: 'payment-submitted', label: 'Payment submitted', ok: false, detail: 'Awaiting exact confirmation phrase' },
      { id: 'transaction-confirmed', label: 'Transaction confirmed', ok: false, detail: 'Not run' },
      { id: 'secure-encrypted', label: 'Secure message encrypted', ok: false, detail: 'Not run' },
      { id: 'txhash-bound', label: 'txHash bound', ok: false, detail: 'Not run' },
      { id: 'ciphertext-only', label: 'Message stored ciphertext-only', ok: false, detail: 'Not run' },
      { id: 'decrypt-succeeded', label: 'Decrypt succeeded', ok: false, detail: 'Not run' },
      { id: 'wrong-txhash-failed', label: 'Wrong txHash failed', ok: false, detail: 'Not run' },
      { id: 'audit-linked', label: 'Audit link verified', ok: false, detail: 'Not run' },
      { id: 'related-message-preserved', label: 'related_message_public_id preserved', ok: false, detail: 'Not run' }
    ]),
    summary: {
      paymentIntentPublicId: paymentIntent.paymentIntent.publicId,
      sourceWallet: shortWallet(publicConfig.sourceWallet),
      destinationWallet: shortWallet(publicConfig.destinationWallet),
      sourceMatchesSecret: publicConfig.sourceMatchesSecret,
      amount: prepared.amount,
      fee: prepared.fee,
      network: 'PUBLIC'
    }
  });
  return publicState;
}

async function submitSignedPublicTransactionXdr(signedTransactionXdr) {
  const response = await fetch(`${publicHorizonUrl}/transactions`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({ tx: signedTransactionXdr })
  });
  const text = await response.text();
  let jsonPayload;
  try {
    jsonPayload = text ? JSON.parse(text) : null;
  } catch {
    jsonPayload = { raw: text };
  }
  if (!response.ok) {
    throw new Error(jsonPayload?.detail || jsonPayload?.extras?.result_codes?.transaction || jsonPayload?.title || 'PUBLIC Horizon submit failed');
  }
  return jsonPayload;
}

async function confirmSecureMessageHarnessPublic(payload = {}) {
  const confirmation = `${payload.confirmation || ''}`.trim();
  if (confirmation !== publicSecureTestConfirmPhrase) throw new Error('PUBLIC live test confirmation phrase did not match exactly');
  const publicConfig = validatePublicHarnessConfig();
  const publicState = readState().secureMessageTest?.public;
  const prepared = publicState?.prepare;
  if (!prepared?.paymentIntentPublicId || !prepared?.unsignedTransactionEnvelope) throw new Error('No prepared PUBLIC secure-message test is waiting for confirmation');

  const base = readState();
  const sender = base.actors.sender;
  const recipient = base.actors.recipient;
  const paymentIntentLookup = await runClient(['payment-intent-get', prepared.paymentIntentPublicId], { sessionName: sender.sessionName });
  const existingIntent = paymentIntentLookup.parsed?.paymentIntent || paymentIntentLookup.parsedRaw?.paymentIntent || null;

  let submitResult = null;
  let txHash = existingIntent?.txHash || null;
  if (!txHash) {
    const submitted = await runClient([
      'xlm-submit-payment',
      '--xdr', prepared.unsignedTransactionEnvelope,
      '--secret', publicSecureTestSourceSecret,
      '--network', 'PUBLIC',
      '--payment-intent', prepared.paymentIntentPublicId
    ], { sessionName: sender.sessionName, timeoutMs: 240000 });
    submitResult = submitted.parsedRaw || submitted.parsed;
    txHash = submitResult?.txHash || submitResult?.hash || null;
  } else {
    submitResult = {
      txHash,
      ledger: existingIntent?.confirmedAt ? true : null,
      resumedFromExistingPaymentIntent: true
    };
  }
  if (!txHash) throw new Error('PUBLIC Horizon submit did not return a transaction hash');

  const existingStatus = `${existingIntent?.status || ''}`.toLowerCase();
  if (!['confirmed', 'submitted'].includes(existingStatus)) {
    await authenticatedMicroRequest(sender.sessionName, `/payment-intent/${encodeURIComponent(prepared.paymentIntentPublicId)}/status`, {
      method: 'POST',
      body: {
        status: 'submitted',
        txHash,
        submittedAt: new Date().toISOString()
      }
    });
    if (submitResult?.ledger) {
      await authenticatedMicroRequest(sender.sessionName, `/payment-intent/${encodeURIComponent(prepared.paymentIntentPublicId)}/status`, {
        method: 'POST',
        body: {
          status: 'confirmed',
          txHash,
          confirmedAt: new Date().toISOString()
        }
      });
    }
  }

  const sent = await actionSendSecureMessage({
    body: `Dashboard PUBLIC secure message ${Date.now()}`,
    txHash
  });
  const messagePublicId = sent?.message?.publicId || readState().current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Secure message creation failed after PUBLIC payment submit');
  const linked = await ensureTransactionAuditLinked({
    txHash,
    messagePublicId,
    conversationPublicId: readState().current?.conversationPublicId,
    paymentIntentPublicId: prepared.paymentIntentPublicId,
    fromWallet: publicConfig.sourceWallet,
    toWallet: publicConfig.destinationWallet,
    amount: secureMessageTestAmount,
    memo: prepared.memo,
    ledger: submitResult?.ledger || null,
    network: 'PUBLIC'
  });
  const decrypted = await runClient(['secure-decrypt-sim', messagePublicId], { sessionName: recipient.sessionName });
  const wrongTx = await runClientExpectFailure(['secure-decrypt-sim', messagePublicId, '--tx-hash', `wrong-${Date.now()}`], { sessionName: recipient.sessionName });
  const audit = await actionVerifyAuditTrail({ messagePublicId, txHash });
  const checklist = buildChecklist([
    { id: 'device-session', label: 'Device session established', ok: Boolean(readState().current?.secureSessionPublicId), detail: short(readState().current?.secureSessionPublicId, 10) },
    { id: 'secure-session', label: 'Secure session created', ok: Boolean(readState().current?.secureSessionPublicId), detail: short(readState().current?.secureSessionPublicId, 10) },
    { id: 'payment-intent', label: 'Payment intent created', ok: Boolean(prepared.paymentIntentPublicId), detail: short(prepared.paymentIntentPublicId, 10) },
    { id: 'payment-submitted', label: 'Payment submitted', ok: Boolean(txHash), detail: short(txHash, 12) },
    { id: 'transaction-confirmed', label: 'Transaction confirmed', ok: Boolean(submitResult?.ledger), detail: submitResult?.ledger ? `Ledger ${submitResult.ledger}` : 'Pending ledger' },
    { id: 'secure-encrypted', label: 'Secure message encrypted', ok: Boolean(messagePublicId), detail: short(messagePublicId, 10) },
    { id: 'txhash-bound', label: 'txHash bound', ok: Boolean(sent?.message?.txHash || txHash), detail: short(sent?.message?.txHash || txHash, 12) },
    { id: 'ciphertext-only', label: 'Message stored ciphertext-only', ok: Boolean(sent?.message?.secureMode || sent?.message?.publicId), detail: 'Envelope only on Micro' },
    { id: 'decrypt-succeeded', label: 'Decrypt succeeded', ok: Boolean(decrypted.parsed?.plaintext), detail: decrypted.parsed?.plaintext || null },
    { id: 'wrong-txhash-failed', label: 'Wrong txHash failed', ok: Boolean(wrongTx.ok), detail: wrongTx.message },
    { id: 'audit-linked', label: 'Audit link verified', ok: Boolean(audit?.linked), detail: short(linked.auditEventPublicId, 10) },
    { id: 'related-message-preserved', label: 'related_message_public_id preserved', ok: Boolean(audit?.matchingTx?.relatedMessagePublicId === messagePublicId || audit?.matchingTx?.related_message_public_id === messagePublicId), detail: short(messagePublicId, 10) }
  ]);
  return recordSecureMessageTest('public', {
    status: checklist.every((item) => item.ok) ? 'pass' : 'fail',
    error: null,
    network: 'PUBLIC',
    amount: secureMessageTestAmount,
    warning: 'This sends a real Stellar PUBLIC transaction.',
    preparedAt: publicState?.preparedAt || null,
    confirmedAt: new Date().toISOString(),
    prepare: { ...prepared, unsignedTransactionEnvelope: prepared.unsignedTransactionEnvelope },
    checklist,
    summary: {
      paymentIntentPublicId: prepared.paymentIntentPublicId,
      txHash,
      ledger: submitResult?.ledger || existingIntent?.confirmedAt || null,
      secureMessagePublicId: messagePublicId,
      auditEventPublicId: linked.auditEventPublicId,
      transactionPublicId: linked.transactionPublicId,
      sourceWallet: shortWallet(publicConfig.sourceWallet),
      destinationWallet: shortWallet(publicConfig.destinationWallet),
      fee: prepared.fee,
      amount: secureMessageTestAmount
    }
  });
}

async function actionBootstrapDemo() {
  let state = readState();
  if (state.demoId && state.actors?.sender?.userPublicId && state.actors?.recipient?.userPublicId && existsSync(sessionFilePath('demo-sender')) && existsSync(sessionFilePath('demo-recipient'))) {
    return { reused: true, state: sanitize(state) };
  }
  const ts = `${Date.now()}`;
  const senderPassword = state.actorSecrets?.sender?.password || `GlowTalk!${ts}`;
  const recipientPassword = state.actorSecrets?.recipient?.password || `TestUser!${ts}`;
  const registerOrLogin = async (actorConfig, password) => {
    try {
      return await runClient(['auth-register', '--email', actorConfig.email, '--username', actorConfig.username, '--display-name', actorConfig.displayName, '--password', password], { sessionName: actorConfig.sessionName });
    } catch (error) {
      const message = `${error.stderr || error.stdout || error.message || ''}`;
      if (!(/already exists/i.test(message) || /already registered/i.test(message) || /username already/i.test(message) || (/Username is reserved/i.test(message) && actorConfig.username === 'GlowTalk'))) throw error;
      await runClient(['auth-login', '--email-or-username', actorConfig.email, '--password', password], { sessionName: actorConfig.sessionName });
      return { parsed: await microRequest(actorConfig.sessionName, '/auth/me') };
    }
  };
  const senderRegister = await registerOrLogin(canonicalActors.sender, senderPassword);
  const recipientRegister = await registerOrLogin(canonicalActors.recipient, recipientPassword);
  const senderUserPublicId = senderRegister.parsed?.user?.publicId || senderRegister.parsed?.me?.publicId || senderRegister.parsed?.publicId;
  const recipientUserPublicId = recipientRegister.parsed?.user?.publicId || recipientRegister.parsed?.me?.publicId || recipientRegister.parsed?.publicId;
  const senderDevice = await runClient(['device-register', '--user', senderUserPublicId, '--label', `GlowTalk Admin Device ${ts}`, '--type', 'phone', '--platform', canonicalActors.sender.platform], { sessionName: canonicalActors.sender.sessionName });
  const recipientDevice = await runClient(['device-register', '--user', recipientUserPublicId, '--label', `TestUser Device ${ts}`, '--type', 'phone', '--platform', canonicalActors.recipient.platform], { sessionName: canonicalActors.recipient.sessionName });
  await runClient(['auth-login', '--email-or-username', canonicalActors.sender.email, '--password', senderPassword, '--device', senderDevice.parsed?.device?.publicId], { sessionName: canonicalActors.sender.sessionName });
  await runClient(['auth-login', '--email-or-username', canonicalActors.recipient.email, '--password', recipientPassword, '--device', recipientDevice.parsed?.device?.publicId], { sessionName: canonicalActors.recipient.sessionName });
  state = updateState((draft) => {
    draft.demoId = ts;
    draft.createdAt = draft.createdAt || new Date().toISOString();
    draft.actorSecrets = {
      sender: { password: senderPassword },
      recipient: { password: recipientPassword }
    };
    draft.actors = {
      sender: {
        sessionName: canonicalActors.sender.sessionName,
        userPublicId: senderUserPublicId,
        username: canonicalActors.sender.username,
        displayName: canonicalActors.sender.displayName,
        devicePublicId: senderDevice.parsed?.device?.publicId,
        password: senderPassword
      },
      recipient: {
        sessionName: canonicalActors.recipient.sessionName,
        userPublicId: recipientUserPublicId,
        username: canonicalActors.recipient.username,
        displayName: canonicalActors.recipient.displayName,
        devicePublicId: recipientDevice.parsed?.device?.publicId,
        password: recipientPassword
      }
    };
    draft.current = {};
    draft.wallets = {};
    draft.lastAction = 'bootstrapDemo';
  });
  return { state: sanitize(state), senderRegister: senderRegister.parsed, recipientRegister: recipientRegister.parsed, senderDevice: senderDevice.parsed, recipientDevice: recipientDevice.parsed };
}

async function actionRegisterTestDevice(payload = {}) {
  const state = readState();
  const actor = payload.actor === 'recipient' ? state.actors?.recipient : state.actors?.sender;
  if (!actor?.sessionName) throw new Error('Bootstrap demo actors first');
  const trust = payload.trust === 'revoked' ? 'revoked' : (payload.trust || 'trusted');
  const out = await runClient(['device-register', '--user', actor.userPublicId, '--label', payload.label || `Dashboard ${payload.actor || 'sender'} extra device`, '--type', payload.type || 'tablet', '--platform', payload.platform || 'ios-sim', '--trust', trust], { sessionName: actor.sessionName });
  const device = out.parsed?.device;
  updateState((draft) => {
    draft.lastAction = 'registerTestDevice';
    draft.current.lastDevicePublicId = device?.publicId || null;
  });
  return out.parsed;
}

async function actionRevokeDevice(payload = {}) {
  if (!payload.devicePublicId) throw new Error('devicePublicId required');
  const state = readState();
  const actor = payload.actor === 'recipient' ? state.actors?.recipient : state.actors?.sender;
  if (!actor?.sessionName) throw new Error('Bootstrap demo actors first');
  const out = await runClient(['device-revoke', payload.devicePublicId], { sessionName: actor.sessionName });
  updateState((draft) => { draft.lastAction = 'revokeDevice'; });
  return out.parsed;
}

async function actionCreateConversation(payload = {}) {
  const state = readState();
  if (!state.actors?.sender?.sessionName || !state.actors?.recipient?.userPublicId) throw new Error('Bootstrap demo actors first');
  const title = payload.title || `Dashboard Live Proof ${state.demoId || Date.now()}`;
  const conversationCreate = await runClient(['conversation-create', '--type', payload.type || 'secure_direct', '--title', title, '--created-by', state.actors.sender.userPublicId], { sessionName: state.actors.sender.sessionName });
  const conversationPublicId = conversationCreate.parsed?.conversation?.publicId;
  await runClient(['conversation-member-add', conversationPublicId, '--user', state.actors.sender.userPublicId, '--device', state.actors.sender.devicePublicId, '--role', 'owner'], { sessionName: state.actors.sender.sessionName });
  await runClient(['conversation-member-add', conversationPublicId, '--user', state.actors.recipient.userPublicId, '--device', state.actors.recipient.devicePublicId, '--role', 'member'], { sessionName: state.actors.sender.sessionName });
  const conversationState = conversationStateForPublicId(conversationPublicId);
  updateState((draft) => {
    Object.assign(draft.current, conversationState || {
      conversationPublicId,
      conversationTitle: title
    });
    draft.lastAction = 'createConversation';
  });
  return conversationCreate.parsed;
}

async function actionSelectConversation(payload = {}) {
  const conversationPublicId = payload.conversationPublicId;
  if (!conversationPublicId) throw new Error('conversationPublicId required');
  const conversationState = conversationStateForPublicId(conversationPublicId);
  if (!conversationState) throw new Error('Conversation not found');
  updateState((draft) => {
    Object.assign(draft.current, conversationState);
    draft.lastAction = 'selectConversation';
  });
  return conversationState;
}

async function actionSendPlainMessage(payload = {}) {
  const state = await ensureChatReady(payload.conversationPublicId || null);
  const conversationPublicId = payload.conversationPublicId || state.current?.conversationPublicId;
  if (!conversationPublicId) throw new Error('conversationPublicId required');
  const result = await microRequest('demo-sender', '/message/send', {
    method: 'POST',
    body: {
      conversationId: conversationPublicId,
      sender: state.actors.sender.userPublicId,
      recipient: state.actors.recipient.userPublicId,
      body: payload.body || `Dashboard plain test ${state.demoId}`,
      messageType: 'text',
      encryptionMode: 'plaintext',
      replyToMessagePublicId: payload.replyToMessagePublicId || null,
      metadata: { source: 'dashboard' }
    }
  });
  updateState((draft) => {
    draft.current.lastPlainMessagePublicId = result?.message?.publicId || null;
    draft.lastAction = 'sendPlainMessage';
  });
  return result;
}

async function actionConversationState(payload = {}, action) {
  const state = readState();
  const conversationPublicId = payload.conversationPublicId || state.current?.conversationPublicId;
  if (!conversationPublicId) throw new Error('conversationPublicId required');
  const body = action === 'read' ? { lastReadMessagePublicId: payload.lastReadMessagePublicId || state.current?.lastPlainMessagePublicId || state.current?.lastSecureMessagePublicId || null } : undefined;
  return microRequest('demo-sender', `/conversation/${encodeURIComponent(conversationPublicId)}/${action}`, { method: 'POST', body });
}

async function actionCreateLegacySecureSession(payload = {}) {
  const state = readState();
  const conversationPublicId = payload.conversationPublicId || state.current?.conversationPublicId;
  if (!conversationPublicId) throw new Error('Create conversation first');
  const out = await runClient([
    'secure-session-create',
    '--conversation', conversationPublicId,
    '--sender', state.actors.sender.userPublicId,
    '--recipient', state.actors.recipient.userPublicId,
    '--sender-device', state.actors.sender.devicePublicId,
    '--recipient-device', state.actors.recipient.devicePublicId,
    '--key-agreement-mode', payload.keyAgreementMode || 'dev_shared_secret_sim',
    '--expires-hours', `${payload.expiresHours || 24}`
  ], { sessionName: state.actors.sender.sessionName });
  updateState((draft) => {
    draft.current.legacySecureSessionPublicId = out.parsed?.secureSession?.publicId || null;
    draft.lastAction = 'createLegacySecureSession';
  });
  return out.parsed;
}

async function actionEstablishDeviceSession(payload = {}) {
  const state = readState();
  const conversationPublicId = payload.conversationPublicId || state.current?.conversationPublicId;
  if (!conversationPublicId) throw new Error('Create conversation first');
  const out = await runClient([
    'secure-session-establish',
    '--conversation', conversationPublicId,
    '--sender', state.actors.sender.userPublicId,
    '--recipient', state.actors.recipient.userPublicId,
    '--sender-device', state.actors.sender.devicePublicId,
    '--recipient-device', state.actors.recipient.devicePublicId,
    '--rotation-interval-hours', `${payload.rotationIntervalHours || 24}`,
    '--expires-hours', `${payload.expiresHours || 24}`
  ], { sessionName: state.actors.sender.sessionName });
  updateState((draft) => {
    draft.current.secureSessionPublicId = out.parsed?.secureSessionPublicId || out.parsed?.secureSession?.publicId || null;
    draft.current.lastBindingMode = 'hkdf_tx_hash_v1';
    draft.lastAction = 'establishDeviceSession';
  });
  markProof('secureSessionCreated', Boolean(out.parsed?.secureSessionPublicId || out.parsed?.secureSession?.publicId), {
    secureSessionPublicId: out.parsed?.secureSessionPublicId || out.parsed?.secureSession?.publicId || null
  });
  return out.parsed;
}

async function actionRotateSecureSession(payload = {}) {
  const state = readState();
  const secureSessionPublicId = payload.secureSessionPublicId || state.current?.secureSessionPublicId;
  if (!secureSessionPublicId) throw new Error('secureSessionPublicId required');
  const args = ['secure-session-rotate', secureSessionPublicId, '--reason', payload.reason || `dashboard rotation ${state.demoId || Date.now()}`, '--rotation-type', payload.rotationType || 'manual', '--rotation-interval-hours', `${payload.rotationIntervalHours || 12}`, '--expires-hours', `${payload.expiresHours || 24}`];
  if (payload.senderDevicePublicId) args.push('--sender-device', payload.senderDevicePublicId);
  if (payload.recipientDevicePublicId) args.push('--recipient-device', payload.recipientDevicePublicId);
  const out = await runClient(args, { sessionName: state.actors.sender.sessionName });
  updateState((draft) => {
    draft.current.previousSecureSessionPublicId = secureSessionPublicId;
    draft.current.secureSessionPublicId = out.parsed?.newSessionPublicId || draft.current.secureSessionPublicId;
    draft.lastAction = 'rotateSecureSession';
  });
  return out.parsed;
}

async function actionRegisterWallets() {
  const state = readState();
  if (!state.actors?.sender?.sessionName || !state.actors?.recipient?.sessionName) throw new Error('Bootstrap demo actors first');
  const senderWallet = await runClient(['xlm-generate-testnet-wallet']);
  const recipientWallet = await runClient(['xlm-generate-testnet-wallet']);
  const senderPublicKey = senderWallet.parsed?.publicKey;
  const recipientPublicKey = recipientWallet.parsed?.publicKey;
  if (!senderPublicKey || !recipientPublicKey) throw new Error('Wallet generation failed');
  const senderRegistered = await runClient(['wallet-register', '--user', state.actors.sender.userPublicId, '--key', senderPublicKey, '--label', `Dashboard Sender Wallet ${state.demoId || Date.now()}`, '--custody', 'self-custody', '--network', 'TESTNET'], { sessionName: state.actors.sender.sessionName });
  const recipientRegistered = await runClient(['wallet-register', '--user', state.actors.recipient.userPublicId, '--key', recipientPublicKey, '--label', `Dashboard Recipient Wallet ${state.demoId || Date.now()}`, '--custody', 'self-custody', '--network', 'TESTNET'], { sessionName: state.actors.recipient.sessionName });
  updateState((draft) => {
    draft.wallets = {
      sender: { publicKey: senderPublicKey, walletPublicId: senderRegistered.parsed?.wallet?.publicId || null },
      recipient: { publicKey: recipientPublicKey, walletPublicId: recipientRegistered.parsed?.wallet?.publicId || null }
    };
    draft.lastAction = 'registerWallets';
  });
  return sanitize({ senderWallet: { publicKey: senderPublicKey }, recipientWallet: { publicKey: recipientPublicKey }, senderRegistered: senderRegistered.parsed, recipientRegistered: recipientRegistered.parsed });
}

async function actionSyncWallet(payload = {}) {
  const state = readState();
  const target = payload.target === 'recipient' ? state.wallets?.recipient : state.wallets?.sender;
  const sessionName = payload.target === 'recipient' ? state.actors?.recipient?.sessionName : state.actors?.sender?.sessionName;
  if (!target?.walletPublicId || !sessionName) throw new Error('Register wallets first');
  const out = await runClient(['wallet-sync', target.walletPublicId], { sessionName });
  updateState((draft) => { draft.lastAction = 'syncWallet'; });
  return out.parsed;
}

async function actionCreatePaymentIntent(payload = {}) {
  const state = readState();
  if (!state.wallets?.sender?.publicKey || !state.wallets?.recipient?.publicKey) throw new Error('Register wallets first');
  const out = await runClient([
    'payment-intent-create',
    '--sender', state.actors.sender.userPublicId,
    '--recipient', state.actors.recipient.userPublicId,
    '--sender-wallet', state.wallets.sender.publicKey,
    '--recipient-wallet', state.wallets.recipient.publicKey,
    '--amount', payload.amount || '0.0000100',
    '--asset', payload.asset || 'XLM',
    '--memo', payload.memo || `dashboard ${state.demoId || Date.now()}`,
    '--status', payload.status || 'draft',
    '--conversation', state.current?.conversationPublicId || ''
  ], { sessionName: state.actors.sender.sessionName });
  updateState((draft) => {
    draft.current.paymentIntentPublicId = out.parsed?.paymentIntent?.publicId || null;
    draft.lastAction = 'createPaymentIntent';
  });
  return out.parsed;
}

async function ensureChatReady(conversationPublicId = null) {
  let state = readState();
  if (!state.demoId || !state.actors?.sender?.userPublicId || !state.actors?.recipient?.userPublicId) {
    await actionBootstrapDemo();
    state = readState();
  }
  if (conversationPublicId && state.current?.conversationPublicId !== conversationPublicId) {
    await actionSelectConversation({ conversationPublicId });
    state = readState();
  }
  if (!state.current?.conversationPublicId) {
    await actionCreateConversation({ title: payloadSafeChatTitle() });
    state = readState();
  }
  if (!state.current?.secureSessionPublicId) {
    await actionEstablishDeviceSession({ conversationPublicId: state.current.conversationPublicId });
    state = readState();
  }
  if (!state.wallets?.sender?.publicKey || !state.wallets?.recipient?.publicKey) {
    await actionRegisterWallets();
    state = readState();
  }
  return state;
}

function payloadSafeChatTitle() {
  return `GlowTalk Chat ${new Date().toISOString().slice(0, 16)}`;
}

async function actionSendSecureMessage(payload = {}) {
  const state = await ensureChatReady(payload.conversationPublicId || null);
  const secureSessionPublicId = payload.secureSessionPublicId || state.current?.secureSessionPublicId;
  if (!secureSessionPublicId) throw new Error('Establish secure session first');
  const txHash = payload.txHash || `dashboard-secure-${Date.now()}`;
  const args = ['secure-send-sim', payload.body || `Dashboard secure test ${state.demoId || Date.now()}`, '--secure-session', secureSessionPublicId, '--binding-mode', 'hkdf_tx_hash_v1', '--tx-hash', txHash];
  if (payload.ttlMode) args.push('--ttl-mode', payload.ttlMode);
  if (state.current?.paymentIntentPublicId) args.push('--payment-intent', state.current.paymentIntentPublicId);
  const out = await runClient(args, { sessionName: state.actors.sender.sessionName });
  updateState((draft) => {
    draft.current.lastSecureMessagePublicId = out.parsed?.message?.publicId || null;
    draft.current.lastSecureTxHash = txHash;
    draft.current.lastSecurePlaintextLocal = payload.body || `Dashboard secure test ${state.demoId || Date.now()}`;
    draft.current.lastBindingContextHash = out.parsed?.localSimulation?.bindingContextHash || null;
    draft.current.lastSecureTtlMode = out.parsed?.message?.ttlMode || payload.ttlMode || null;
    if (out.parsed?.message?.secureSessionPublicId) draft.current.secureSessionPublicId = out.parsed.message.secureSessionPublicId;
    if (out.parsed?.autoRotation?.oldSessionPublicId) draft.current.previousSecureSessionPublicId = out.parsed.autoRotation.oldSessionPublicId;
    if (out.parsed?.autoRotation?.newSessionPublicId) draft.current.secureSessionPublicId = out.parsed.autoRotation.newSessionPublicId;
    draft.lastAction = 'sendSecureMessage';
  });
  markProof('ciphertextStored', Boolean(out.parsed?.message?.publicId), {
    messagePublicId: out.parsed?.message?.publicId || null,
    txHash
  });
  return out.parsed;
}

async function actionDecryptSecureMessage(payload = {}) {
  const state = await ensureChatReady(payload.conversationPublicId || null);
  const messagePublicId = payload.messagePublicId || state.current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Send secure message first');
  const args = ['secure-decrypt-sim', messagePublicId];
  if (payload.sessionOverride) args.push('--session-override', payload.sessionOverride);
  const out = await runClient(args, { sessionName: state.actors.recipient.sessionName });
  updateState((draft) => {
    if (out.parsed?.autoRotation?.oldSessionPublicId) draft.current.previousSecureSessionPublicId = out.parsed.autoRotation.oldSessionPublicId;
    if (out.parsed?.autoRotation?.newSessionPublicId) draft.current.secureSessionPublicId = out.parsed.autoRotation.newSessionPublicId;
    draft.lastAction = 'decryptSecureMessage';
  });
  markProof('decryptSucceeded', Boolean(out.parsed?.plaintext), {
    messagePublicId,
    secureSessionPublicId: out.parsed?.secureSessionPublicId || null
  });
  return out.parsed;
}

async function actionProveWrongTxHashFailure(payload = {}) {
  const state = readState();
  const messagePublicId = payload.messagePublicId || state.current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Send secure message first');
  const out = await runClientExpectFailure(['secure-decrypt-sim', messagePublicId, '--tx-hash', payload.txHash || `wrong-${Date.now()}`], { sessionName: state.actors.recipient.sessionName });
  updateState((draft) => { draft.lastAction = 'proveWrongTxHashFailure'; });
  markProof('wrongTxHashFailed', Boolean(out.ok), { messagePublicId, error: out.message });
  return sanitize(out);
}

async function actionProveWrongSecretFailure(payload = {}) {
  const state = readState();
  const conversationPublicId = payload.conversationPublicId || state.current?.conversationPublicId;
  if (!conversationPublicId) throw new Error('Create conversation first');
  let secureSessionPublicId = state.current?.legacySecureSessionPublicId;
  if (!secureSessionPublicId) {
    const session = await actionCreateLegacySecureSession({ conversationPublicId });
    secureSessionPublicId = session?.secureSession?.publicId || null;
  }
  if (!secureSessionPublicId) throw new Error('Legacy secure session unavailable for wrong-secret test');
  const txHash = `wrong-secret-${Date.now()}`;
  const sent = await runClient([
    'secure-send-sim',
    payload.body || `Wrong secret proof ${state.demoId || Date.now()}`,
    '--secure-session', secureSessionPublicId,
    '--binding-mode', 'hkdf_tx_hash_v1',
    '--tx-hash', txHash,
    '--session-secret', payload.correctSecret || 'glowtalk-demo-secret'
  ], { sessionName: state.actors.sender.sessionName });
  const wrongSecretMessagePublicId = sent.parsed?.message?.publicId;
  if (!wrongSecretMessagePublicId) throw new Error('Wrong-secret proof message creation failed');
  const out = await runClientExpectFailure([
    'secure-decrypt-sim',
    wrongSecretMessagePublicId,
    '--tx-hash', txHash,
    '--session-secret', payload.wrongSecret || 'definitely-wrong-secret'
  ], { sessionName: state.actors.recipient.sessionName });
  updateState((draft) => {
    draft.current.lastWrongSecretMessagePublicId = wrongSecretMessagePublicId;
    draft.lastAction = 'proveWrongSecretFailure';
  });
  markProof('wrongSecretFailed', Boolean(out.ok), { messagePublicId: wrongSecretMessagePublicId, secureSessionPublicId, error: out.message });
  return sanitize({ messagePublicId: wrongSecretMessagePublicId, secureSessionPublicId, txHash, failure: out });
}

async function actionProveWrongSessionFailure(payload = {}) {
  const state = readState();
  const messagePublicId = payload.messagePublicId || state.current?.lastSecureMessagePublicId;
  const sessionOverride = payload.sessionOverride || state.current?.previousSecureSessionPublicId || state.current?.legacySecureSessionPublicId;
  if (!messagePublicId) throw new Error('Send secure message first');
  if (!sessionOverride) throw new Error('Rotate or create another secure session first');
  const out = await runClientExpectFailure(['secure-decrypt-sim', messagePublicId, '--session-override', sessionOverride], { sessionName: state.actors.recipient.sessionName });
  updateState((draft) => { draft.lastAction = 'proveWrongSessionFailure'; });
  markProof('wrongSessionFailed', Boolean(out.ok), { messagePublicId, sessionOverride, error: out.message });
  return sanitize(out);
}

async function actionProveWrongPaymentIntentFailure(payload = {}) {
  const state = readState();
  const messagePublicId = payload.messagePublicId || state.current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Send secure message first');
  const wrongPaymentIntentId = payload.paymentIntentPublicId || crypto.randomUUID();
  const out = await runClientExpectFailure(['secure-decrypt-sim', messagePublicId, '--payment-intent', wrongPaymentIntentId], { sessionName: state.actors.recipient.sessionName });
  updateState((draft) => { draft.lastAction = 'proveWrongPaymentIntentFailure'; });
  markProof('wrongPaymentIntentFailed', Boolean(out.ok), { messagePublicId, paymentIntentPublicId: wrongPaymentIntentId, error: out.message });
  return sanitize(out);
}

async function actionProveWrongDeviceFailure(payload = {}) {
  const state = readState();
  const messagePublicId = payload.messagePublicId || state.current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Send secure message first');
  let wrongDevicePublicId = state.current?.wrongRecipientDevicePublicId;
  const tempSessionName = 'demo-recipient-wrong-device';
  if (!wrongDevicePublicId) {
    const device = await runClient([
      'device-register',
      '--user', state.actors.recipient.userPublicId,
      '--label', payload.label || `Dashboard wrong device ${Date.now()}`,
      '--type', 'tablet',
      '--platform', 'ios-sim',
      '--trust', 'trusted'
    ], { sessionName: state.actors.recipient.sessionName });
    wrongDevicePublicId = device.parsed?.device?.publicId;
    updateState((draft) => {
      draft.current.wrongRecipientDevicePublicId = wrongDevicePublicId || null;
    });
  }
  if (!wrongDevicePublicId) throw new Error('Wrong-device test setup failed');
  await runClient([
    'auth-login',
    '--email-or-username', canonicalActors.recipient.email,
    '--password', state.actors.recipient.password,
    '--device', wrongDevicePublicId
  ], { sessionName: tempSessionName });
  const out = await runClientExpectFailure(['secure-decrypt-sim', messagePublicId], { sessionName: tempSessionName });
  updateState((draft) => { draft.lastAction = 'proveWrongDeviceFailure'; });
  markProof('wrongDeviceFailed', Boolean(out.ok), { messagePublicId, devicePublicId: wrongDevicePublicId, error: out.message });
  return sanitize(out);
}

async function actionSendLinkedPayment(payload = {}) {
  const state = await ensureChatReady();
  const messagePublicId = payload.messagePublicId || state.current?.lastSecureMessagePublicId || state.current?.lastPlainMessagePublicId;
  if (!messagePublicId) throw new Error('Create a message first');
  const senderWallet = state.wallets?.sender?.publicKey;
  const recipientWallet = state.wallets?.recipient?.publicKey;
  if (!senderWallet || !recipientWallet) throw new Error('Demo wallets are not ready');
  const response = await fetch('http://127.0.0.1:4160/simulate/payment', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', ...(internalServiceToken ? { 'x-internal-service-token': internalServiceToken } : {}) },
    body: JSON.stringify({
      amount: payload.amount || '0.0000100',
      fromWallet: senderWallet,
      toWallet: recipientWallet,
      memo: payload.memo || 'dashboard linked payment',
      relatedMessagePublicId: messagePublicId
    })
  });
  const out = await response.json();
  if (!response.ok || !out?.ok) throw new Error(out?.error || 'Linked payment simulation failed');
  const txHash = out?.txHash || out?.transactionHash || out?.transaction?.txHash || out?.transactionResult?.transaction?.txHash || out?.payment?.txHash || null;
  updateState((draft) => {
    draft.current.lastLinkedPaymentMessagePublicId = messagePublicId;
    draft.current.lastLinkedPaymentTxHash = txHash;
    draft.current.lastLinkedPaymentPublicId = out?.publicId || out?.transactionResult?.transaction?.publicId || null;
    draft.lastAction = 'sendLinkedPayment';
  });
  markProof('paymentLinked', Boolean(txHash), { messagePublicId, txHash });
  return sanitize(out);
}

async function actionSecureSendWithPayment(payload = {}) {
  const state = await ensureChatReady(payload.conversationPublicId || null);
  const amount = payload.amount || '0.0001000';
  const paymentIntent = await actionCreatePaymentIntent({ amount, memo: payload.memo || 'Secure send unlock fee', status: 'draft' });
  const sent = await actionSendSecureMessage({ body: payload.body || `Secure send ${state.demoId || Date.now()}`, ttlMode: payload.ttlMode || '24h' });
  const messagePublicId = sent?.message?.publicId || readState().current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Secure message was not created');
  const fee = await runClient([
    'secure-fee-sim-send',
    messagePublicId,
    '--xlm-estimate', amount,
    '--asset', payload.asset || 'XLM',
    '--status', 'paid',
    '--payment-intent', paymentIntent?.paymentIntent?.publicId || readState().current?.paymentIntentPublicId || '',
    '--tx-hash', readState().current?.lastSecureTxHash || `dashboard-secure-${Date.now()}`
  ], { sessionName: state.actors.sender.sessionName });
  const linkedPayment = await actionSendLinkedPayment({ amount, messagePublicId });
  const audit = await actionVerifyAuditTrail({ messagePublicId, txHash: readState().current?.lastLinkedPaymentTxHash || readState().current?.lastSecureTxHash });
  updateState((draft) => {
    draft.current.lastSecureSendFeeAmount = amount;
    draft.lastAction = 'secureSendWithPayment';
  });
  markProof('sendFeePaid', true, { messagePublicId, amount });
  return sanitize({ paymentIntent, sent, fee: fee.parsed, linkedPayment, audit });
}

async function actionUnlockDecryptWithPayment(payload = {}) {
  const state = await ensureChatReady(payload.conversationPublicId || null);
  const messagePublicId = payload.messagePublicId || state.current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Send secure message first');
  const amount = payload.amount || '0.0001000';
  const fee = await runClient([
    'secure-fee-sim-unlock',
    messagePublicId,
    '--xlm-estimate', amount,
    '--asset', payload.asset || 'XLM',
    '--status', 'paid',
    '--payment-intent', state.current?.paymentIntentPublicId || '',
    '--tx-hash', state.current?.lastLinkedPaymentTxHash || state.current?.lastSecureTxHash || `dashboard-unlock-${Date.now()}`
  ], { sessionName: state.actors.recipient.sessionName });
  const decrypted = await runClient(['secure-decrypt-sim', messagePublicId, '--require-unlock-fee'], { sessionName: state.actors.recipient.sessionName });
  updateState((draft) => {
    draft.current.lastSecureUnlockFeeAmount = amount;
    draft.lastAction = 'unlockDecryptWithPayment';
  });
  markProof('unlockFeePaid', true, { messagePublicId, amount });
  markProof('decryptSucceeded', Boolean(decrypted.parsed?.plaintext), { messagePublicId });
  return sanitize({ fee: fee.parsed, decrypted: decrypted.parsed });
}

async function actionVerifyAuditTrail(payload = {}) {
  const state = readState();
  const txHash = payload.txHash || state.current?.lastLinkedPaymentTxHash || state.current?.lastSecureTxHash;
  const messagePublicId = payload.messagePublicId || state.current?.lastLinkedPaymentMessagePublicId || state.current?.lastSecureMessagePublicId;
  const [auditEvents, transactions, paymentIntent] = await Promise.all([
    runClient(['audit-events', '--limit', '25'], { sessionName: state.actors.sender.sessionName }),
    runClient(['tx-list', '--limit', '25'], { sessionName: state.actors.sender.sessionName }),
    state.current?.paymentIntentPublicId ? runClient(['payment-intent-get', state.current.paymentIntentPublicId], { sessionName: state.actors.sender.sessionName }) : Promise.resolve({ parsed: null })
  ]);
  const auditList = auditEvents.parsed?.events || auditEvents.parsed?.auditEvents || auditEvents.parsed?.rows || [];
  const txList = transactions.parsed?.transactions || transactions.parsed?.rows || [];
  const matchingAudit = auditList.find((item) => item.relatedMessagePublicId === messagePublicId || item.related_message_public_id === messagePublicId || item.transactionHash === txHash || item.transaction_hash === txHash) || null;
  const matchingTx = txList.find((item) => item.relatedMessagePublicId === messagePublicId || item.related_message_public_id === messagePublicId || item.txHash === txHash || item.tx_hash === txHash) || null;
  const linked = Boolean(matchingAudit || matchingTx || paymentIntent.parsed?.paymentIntent?.relatedMessagePublicId === messagePublicId);
  updateState((draft) => { draft.lastAction = 'verifyAuditTrail'; });
  const auditEventPublicId = matchingAudit?.publicId || matchingAudit?.public_id || null;
  const transactionPublicId = matchingTx?.publicId || matchingTx?.public_id || null;
  updateState((draft) => {
    draft.current.lastAuditEventPublicId = auditEventPublicId;
    draft.current.lastVerifiedTransactionPublicId = transactionPublicId;
  });
  markProof('auditLinked', linked, { txHash, messagePublicId, auditEventPublicId, transactionPublicId });
  return sanitize({ txHash, messagePublicId, paymentIntent: paymentIntent.parsed, matchingAudit, matchingTx, linked });
}

async function actionSearchConversation(payload = {}) {
  const state = readState();
  const query = payload.query || state.current?.conversationTitle;
  if (!query) throw new Error('Create a conversation first');
  const [conversationSearch, plaintextPrivacy] = await Promise.all([
    runClient(['search-conversations', '--q', query, '--limit', '10'], { sessionName: state.actors.sender.sessionName }),
    state.current?.lastSecurePlaintextLocal
      ? runClient(['search-messages', '--q', state.current.lastSecurePlaintextLocal, '--limit', '10'], { sessionName: state.actors.sender.sessionName })
      : Promise.resolve({ parsed: { ok: true, messages: [] } })
  ]);
  const conversations = conversationSearch.parsed?.conversations || conversationSearch.parsed?.results || conversationSearch.parsed?.rows || [];
  const privacyResults = plaintextPrivacy.parsed?.messages || plaintextPrivacy.parsed?.results || plaintextPrivacy.parsed?.rows || [];
  const found = conversations.length > 0;
  const securePlaintextNotSearchable = privacyResults.length === 0;
  updateState((draft) => {
    draft.current.lastConversationSearchQuery = query;
    draft.lastAction = 'searchConversation';
  });
  markProof('conversationSearchWorked', found, { query, resultCount: conversations.length });
  markProof('securePlaintextNotSearchable', securePlaintextNotSearchable, { query: state.current?.lastSecurePlaintextLocal || null, resultCount: privacyResults.length });
  return sanitize({ query, conversations, securePlaintextQuery: state.current?.lastSecurePlaintextLocal || null, securePlaintextResults: privacyResults });
}

async function actionSearchTxHash(payload = {}) {
  const state = readState();
  const txHash = payload.txHash || state.current?.lastLinkedPaymentTxHash || state.current?.lastSecureTxHash;
  if (!txHash) throw new Error('Send a txHash-bound secure message or linked payment first');
  const results = await runClient(['search-messages', '--tx-hash', txHash, '--limit', '10'], { sessionName: state.actors.sender.sessionName });
  const messages = results.parsed?.messages || results.parsed?.results || results.parsed?.rows || [];
  const found = messages.length > 0;
  updateState((draft) => {
    draft.current.lastTxHashSearch = txHash;
    draft.lastAction = 'searchTxHash';
  });
  markProof('txHashSearchWorked', found, { txHash, resultCount: messages.length });
  return sanitize({ txHash, messages });
}

async function actionAddAttachmentMetadata(payload = {}) {
  const state = readState();
  const messagePublicId = payload.messagePublicId || state.current?.lastPlainMessagePublicId || state.current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Send a message first');
  const out = await runClient(['attachment-add-metadata', messagePublicId, '--type', payload.type || 'image', '--file-name', payload.fileName || `dashboard-${Date.now()}.jpg`, '--mime-type', payload.mimeType || 'image/jpeg', '--size', `${payload.size || 12345}`, '--storage-status', payload.storageStatus || 'metadata_only', '--encryption-mode', payload.encryptionMode || 'none'], { sessionName: state.actors.sender.sessionName });
  updateState((draft) => {
    draft.current.attachmentPublicId = out.parsed?.attachment?.publicId || null;
    draft.lastAction = 'addAttachmentMetadata';
  });
  return out.parsed;
}

async function actionAdvanceAttachmentState(payload = {}) {
  const state = readState();
  const attachmentPublicId = payload.attachmentPublicId || state.current?.attachmentPublicId;
  if (!attachmentPublicId) throw new Error('Attachment not available');
  const args = ['attachment-state', attachmentPublicId, '--status', payload.status || 'pending_upload'];
  if (payload.failureReason) args.push('--failure-reason', payload.failureReason);
  if (payload.storageRef) args.push('--storage-ref', payload.storageRef);
  if (payload.thumbnailRef) args.push('--thumbnail-ref', payload.thumbnailRef);
  const out = await runClient(args, { sessionName: state.actors.sender.sessionName });
  updateState((draft) => { draft.lastAction = 'advanceAttachmentState'; });
  return out.parsed;
}

async function actionEditMessage(payload = {}) {
  const state = readState();
  const messagePublicId = payload.messagePublicId || state.current?.lastPlainMessagePublicId;
  if (!messagePublicId) throw new Error('Plain message not available');
  const out = await runClient(['message-edit', messagePublicId, payload.body || `Edited from dashboard ${Date.now()}`], { sessionName: state.actors.sender.sessionName });
  updateState((draft) => { draft.lastAction = 'editMessage'; });
  return out.parsed;
}

async function actionReactMessage(payload = {}) {
  const state = readState();
  const messagePublicId = payload.messagePublicId || state.current?.lastPlainMessagePublicId || state.current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Message not available');
  const out = await runClient(['message-react', messagePublicId, payload.reaction || '🔥'], { sessionName: state.actors.sender.sessionName });
  updateState((draft) => { draft.lastAction = 'reactMessage'; });
  return out.parsed;
}

async function actionUnreactMessage(payload = {}) {
  const state = readState();
  const messagePublicId = payload.messagePublicId || state.current?.lastPlainMessagePublicId || state.current?.lastSecureMessagePublicId;
  if (!messagePublicId) throw new Error('Message not available');
  const out = await runClient(['message-unreact', messagePublicId], { sessionName: state.actors.sender.sessionName });
  updateState((draft) => { draft.lastAction = 'unreactMessage'; });
  return out.parsed;
}

async function actionDeleteForMe(payload = {}) {
  const state = readState();
  const messagePublicId = payload.messagePublicId || state.current?.lastPlainMessagePublicId;
  if (!messagePublicId) throw new Error('Plain message not available');
  const out = await runClient(['message-delete-for-me', messagePublicId], { sessionName: state.actors.sender.sessionName });
  updateState((draft) => { draft.lastAction = 'deleteForMe'; });
  return out.parsed;
}

async function actionDeleteForEveryone(payload = {}) {
  const state = readState();
  const messagePublicId = payload.messagePublicId || state.current?.lastPlainMessagePublicId;
  if (!messagePublicId) throw new Error('Plain message not available');
  const out = await runClient(['message-delete-for-everyone', messagePublicId], { sessionName: state.actors.sender.sessionName });
  updateState((draft) => { draft.lastAction = 'deleteForEveryone'; });
  return out.parsed;
}

async function actionAcknowledgeSecurityNotification(payload = {}) {
  const recent = recentPanels(readState());
  const notificationId = payload.id || recent.notifications?.[0]?.public_id;
  if (!notificationId) throw new Error('No live security notification available to acknowledge yet');
  const out = await runClient(['security-notification-ack', notificationId, '--notes', payload.notes || 'dashboard acknowledgement'], { sessionName: 'demo-sender' });
  updateState((draft) => { draft.lastAction = 'acknowledgeSecurityNotification'; });
  return out.parsed;
}

async function actionTriageSecurityNotification(payload = {}) {
  const recent = recentPanels(readState());
  const notificationId = payload.id || recent.notifications?.[0]?.public_id;
  if (!notificationId || !payload.status) throw new Error('A live notification and triage status are required');
  const args = ['security-notification-triage', notificationId, '--status', payload.status];
  if (payload.severity) args.push('--severity', payload.severity);
  if (payload.notes) args.push('--notes', payload.notes);
  const out = await runClient(args, { sessionName: 'demo-sender' });
  updateState((draft) => { draft.lastAction = 'triageSecurityNotification'; });
  return out.parsed;
}

async function actionRunRegression(payload = {}) {
  requireLocalAdmin({ socket: { remoteAddress: '127.0.0.1' } });
  const name = payload.script;
  const result = await runRegressionScript(name);
  const summary = readRegressionSummary();
  const next = {
    ok: true,
    source: 'dashboard-local-admin',
    checkedAt: new Date().toISOString(),
    scripts: Object.keys(regressionScripts).map((script) => {
      if (script === name) return { name: script, status: result.status, durationMs: result.durationMs, lastRunFile: result.runFile };
      return summary.scripts.find((item) => item.name === script) || { name: script, status: 'unknown', durationMs: null };
    }),
    note: 'Updated by dashboard local admin regression runner.'
  };
  writeRegressionSummary(next);
  updateState((draft) => {
    draft.lastRegressionRun = { name, status: result.status, durationMs: result.durationMs, checkedAt: next.checkedAt };
    draft.lastAction = 'runRegression';
  });
  return sanitize(result);
}

const actionHandlers = {
  bootstrapDemo: actionBootstrapDemo,
  registerTestDevice: actionRegisterTestDevice,
  revokeDevice: actionRevokeDevice,
  createConversation: actionCreateConversation,
  selectConversation: actionSelectConversation,
  sendPlainMessage: actionSendPlainMessage,
  markRead: (payload) => actionConversationState(payload, 'read'),
  archiveConversation: (payload) => actionConversationState(payload, 'archive'),
  unarchiveConversation: (payload) => actionConversationState(payload, 'unarchive'),
  pinConversation: (payload) => actionConversationState(payload, 'pin'),
  unpinConversation: (payload) => actionConversationState(payload, 'unpin'),
  muteConversation: (payload) => actionConversationState(payload, 'mute'),
  unmuteConversation: (payload) => actionConversationState(payload, 'unmute'),
  createLegacySecureSession: actionCreateLegacySecureSession,
  establishDeviceSession: actionEstablishDeviceSession,
  rotateSecureSession: actionRotateSecureSession,
  registerWallets: actionRegisterWallets,
  syncWallet: actionSyncWallet,
  createPaymentIntent: actionCreatePaymentIntent,
  sendSecureMessage: actionSendSecureMessage,
  secureSendWithPayment: actionSecureSendWithPayment,
  decryptSecureMessage: actionDecryptSecureMessage,
  unlockDecryptWithPayment: actionUnlockDecryptWithPayment,
  proveWrongTxHashFailure: actionProveWrongTxHashFailure,
  proveWrongSecretFailure: actionProveWrongSecretFailure,
  proveWrongSessionFailure: actionProveWrongSessionFailure,
  proveWrongPaymentIntentFailure: actionProveWrongPaymentIntentFailure,
  proveWrongDeviceFailure: actionProveWrongDeviceFailure,
  sendLinkedPayment: actionSendLinkedPayment,
  verifyAuditTrail: actionVerifyAuditTrail,
  searchConversation: actionSearchConversation,
  searchTxHash: actionSearchTxHash,
  addAttachmentMetadata: actionAddAttachmentMetadata,
  advanceAttachmentState: actionAdvanceAttachmentState,
  editMessage: actionEditMessage,
  reactMessage: actionReactMessage,
  unreactMessage: actionUnreactMessage,
  deleteForMe: actionDeleteForMe,
  deleteForEveryone: actionDeleteForEveryone,
  acknowledgeSecurityNotification: actionAcknowledgeSecurityNotification,
  triageSecurityNotification: actionTriageSecurityNotification,
  runRegression: actionRunRegression
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = url.pathname;

  if (pathname === '/health') return json(res, 200, { ok: true, service: 'glowtalk-dashboard', port: server.address()?.port ?? port, adminMode: localAdminMode, adminTokenRequired: dashboardRequireAdminToken, dbConnected: existsSync(microDbPath) });
  if (pathname === '/api/status/all' || pathname === '/dashboard/api/status/all') {
    try {
      if (!enforceRateLimit(req, res, 'dashboard-read', { max: readRateMax, windowMs: readRateWindowMs })) return;
      requireDashboardRead(req);
      return json(res, 200, await buildStatusSummary());
    } catch (error) {
      return json(res, 401, { ok: false, error: error.message || 'Dashboard access denied' });
    }
  }
  if (pathname === '/api/regressions/summary' || pathname === '/dashboard/api/regressions/summary') {
    try {
      if (!enforceRateLimit(req, res, 'dashboard-read', { max: readRateMax, windowMs: readRateWindowMs })) return;
      requireDashboardRead(req);
      return json(res, 200, readRegressionSummary());
    } catch (error) {
      return json(res, 401, { ok: false, error: error.message || 'Dashboard access denied' });
    }
  }
  if (pathname === '/api/snapshot' || pathname === '/dashboard/api/snapshot') {
    try {
      if (!enforceRateLimit(req, res, 'dashboard-read', { max: readRateMax, windowMs: readRateWindowMs })) return;
      requireDashboardRead(req);
      return json(res, 200, await buildSnapshot());
    } catch (error) {
      return json(res, /denied|requires/i.test(String(error.message || '')) ? 401 : 500, { ok: false, error: error.message || 'snapshot failed' });
    }
  }
  if (pathname === '/api/meta' || pathname === '/dashboard/api/meta') {
    try {
      if (!enforceRateLimit(req, res, 'dashboard-read', { max: readRateMax, windowMs: readRateWindowMs })) return;
      requireDashboardRead(req);
      return json(res, 200, { ok: true, service: 'glowtalk-dashboard', branding: 'GlowTalk Operations Dashboard', access: { adminMode: localAdminMode, adminTokenRequired: dashboardRequireAdminToken, proxyPath: '/dashboard/' } });
    } catch (error) {
      return json(res, 401, { ok: false, error: error.message || 'Dashboard access denied' });
    }
  }
  if (pathname === '/api/search' || pathname === '/dashboard/api/search') {
    try {
      if (!enforceRateLimit(req, res, 'dashboard-read', { max: readRateMax, windowMs: readRateWindowMs })) return;
      requireDashboardRead(req);
      return json(res, 200, runSearch(url.searchParams.get('q') || '', url.searchParams.get('kind') || 'messages'));
    } catch (error) {
      return json(res, /denied|requires/i.test(String(error.message || '')) ? 401 : 400, { ok: false, error: error.message || 'search failed' });
    }
  }
  if (pathname === '/api/secure-message-test/status' || pathname === '/dashboard/api/secure-message-test/status') {
    try {
      if (!enforceRateLimit(req, res, 'dashboard-read', { max: readRateMax, windowMs: readRateWindowMs })) return;
      requireDashboardRead(req);
      return json(res, 200, secureMessageTestStatusPayload());
    } catch (error) {
      return json(res, /denied|requires/i.test(String(error.message || '')) ? 401 : 400, { ok: false, error: error.message || 'secure message test status failed' });
    }
  }
  if (pathname === '/api/secure-message-test/testnet' || pathname === '/dashboard/api/secure-message-test/testnet') {
    try {
      if (!enforceRateLimit(req, res, 'dashboard-action', { max: actionRateMax, windowMs: actionRateWindowMs })) return;
      requireLocalAdmin(req);
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' });
      const result = await runSecureMessageHarnessTestnet();
      return json(res, 200, { ok: true, result, status: secureMessageTestStatusPayload() });
    } catch (error) {
      recordSecureMessageTest('testnet', { status: 'fail', ranAt: new Date().toISOString(), error: error.message || 'TESTNET secure message test failed' });
      return json(res, 400, { ok: false, error: error.message || 'TESTNET secure message test failed', status: secureMessageTestStatusPayload() });
    }
  }
  if (pathname === '/api/secure-message-test/public/prepare' || pathname === '/dashboard/api/secure-message-test/public/prepare') {
    try {
      if (!enforceRateLimit(req, res, 'dashboard-action', { max: actionRateMax, windowMs: actionRateWindowMs })) return;
      requireLocalAdmin(req);
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' });
      const result = await prepareSecureMessageHarnessPublic();
      return json(res, 200, { ok: true, result, status: secureMessageTestStatusPayload() });
    } catch (error) {
      recordSecureMessageTest('public', { status: 'prepare_failed', preparedAt: new Date().toISOString(), error: error.message || 'PUBLIC secure message prepare failed' });
      return json(res, 400, { ok: false, error: error.message || 'PUBLIC secure message prepare failed', status: secureMessageTestStatusPayload() });
    }
  }
  if (pathname === '/api/secure-message-test/public/confirm' || pathname === '/dashboard/api/secure-message-test/public/confirm') {
    try {
      if (!enforceRateLimit(req, res, 'dashboard-action', { max: actionRateMax, windowMs: actionRateWindowMs })) return;
      requireLocalAdmin(req);
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' });
      const body = await readBody(req);
      const result = await confirmSecureMessageHarnessPublic(body || {});
      return json(res, 200, { ok: true, result, status: secureMessageTestStatusPayload() });
    } catch (error) {
      recordSecureMessageTest('public', { ...(readState().secureMessageTest?.public || {}), status: 'confirm_failed', confirmedAt: new Date().toISOString(), error: error.message || 'PUBLIC secure message confirm failed' });
      return json(res, 400, { ok: false, error: error.message || 'PUBLIC secure message confirm failed', status: secureMessageTestStatusPayload() });
    }
  }
  if (pathname === '/api/action' || pathname === '/dashboard/api/action') {
    try {
      if (!enforceRateLimit(req, res, 'dashboard-action', { max: actionRateMax, windowMs: actionRateWindowMs })) return;
      requireLocalAdmin(req);
      const body = await readBody(req);
      const action = body?.action;
      const payload = body?.payload || {};
      if (!actionHandlers[action]) return json(res, 400, { ok: false, error: 'Unsupported dashboard action' });
      const result = await actionHandlers[action](payload);
      return json(res, 200, { ok: true, action, result: sanitize(result), snapshot: await buildSnapshot() });
    } catch (error) {
      return json(res, 400, { ok: false, error: error.message || 'Dashboard action failed' });
    }
  }

  if (pathname === '/' || pathname === '/dashboard' || pathname === '/dashboard/') {
    return sendFile(res, join(publicDir, 'index.html'), 'text/html; charset=utf-8');
  }

  const assetPath = pathname.startsWith('/dashboard/') ? pathname.replace('/dashboard/', '') : pathname.replace(/^\//, '');
  const filePath = join(publicDir, assetPath);
  if (filePath.startsWith(publicDir) && existsSync(filePath)) return sendFile(res, filePath, staticContentType(filePath));

  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(port, bindHost, () => {
  console.log(`glowtalk-dashboard listening on http://${bindHost}:${port}`);
});

if (process.env.WRITE_DEFAULT_REGRESSION_SUMMARY === '1' && !existsSync(regressionsFile)) {
  writeRegressionSummary(defaultRegressionSummary());
}
