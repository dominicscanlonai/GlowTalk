require('dotenv').config();

const express = require('express');
const path = require('node:path');
const crypto = require('node:crypto');
const compression = require('compression');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const pino = require('pino');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { v4: uuidv4 } = require('uuid');
const { createDatabase } = require('./db');

const app = express();
const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      '*.password', '*.passwordHash', '*.refreshToken', '*.refreshTokenHash', '*.accessToken', '*.authorization',
      '*.secret', '*.secretKey', '*.seed', '*.sessionSecret', '*.negotiatedSessionSecret', '*.unsignedXdr', '*.xdr',
      '*.ciphertext', '*.nonce', '*.authTag', '*.messageSalt', '*.plaintext', '*.body', '*.metadata.sessionSecretFingerprint'
    ],
    censor: '[redacted]'
  },
  transport: process.env.NODE_ENV !== 'production'
    ? { target: 'pino-pretty', options: { colorize: false } }
    : undefined
});

const DEVICE_TRUST_STATUSES = ['trusted', 'untrusted', 'revoked'];
const CONVERSATION_TYPES = ['direct', 'group', 'secure_direct', 'secure_group'];
const MEMBER_ROLES = ['owner', 'admin', 'member'];
const MEMBER_STATUSES = ['active', 'left', 'removed'];
const SESSION_MODES = ['standard', 'glowtalk_secure', 'premium_hybrid_simulated'];
const MESSAGE_SESSION_MODES = ['standard-session-simulated', 'premium-hybrid-simulated'];
const ALGORITHM_SUITES = ['AES-256-GCM-HKDF-SHA256', 'FUTURE_X25519_MLKEM768_AES256GCM'];
const KEY_AGREEMENT_MODES = ['dev_shared_secret_sim', 'device_x25519_hkdf_v1', 'x25519_future', 'hybrid_x25519_mlkem768_future'];
const SESSION_STATUSES = ['active', 'expired', 'revoked', 'rotated'];
const SESSION_HEALTH_STATES = ['healthy', 'aging', 'rotation_due', 'rotated', 'expired', 'compromised'];
const SESSION_ROTATION_TYPES = ['manual', 'device_change', 'security_event', 'message_count', 'time_based'];
const SECURE_GROUP_SESSION_STATUSES = ['active', 'rotated', 'revoked'];
const SECURE_GROUP_ALGORITHM_SUITES = ['AES-256-GCM-HKDF-SHA256-SIM', 'FUTURE_X25519_MLKEM768_AES256GCM'];
const SECURE_GROUP_KEY_AGREEMENT_MODES = ['dev_shared_secret_group_sim', 'future_per_device_fanout', 'future_hybrid_pqc'];
const SECURE_GROUP_SESSION_MEMBER_STATUSES = ['active', 'removed', 'left'];
const SECURE_GROUP_ENVELOPE_STATUSES = ['pending', 'generated', 'revoked'];
const SECURE_GROUP_ENVELOPE_TYPES = ['group_session_key_sim', 'future_device_key_wrap'];
const SECURITY_NOTIFICATION_EVENT_TYPES = ['member_added_after_session', 'member_removed_after_session', 'member_left_after_session', 'device_changed_after_session'];
const SECURITY_NOTIFICATION_SEVERITIES = ['low', 'medium', 'high'];
const SECURITY_NOTIFICATION_TRIAGE_STATUSES = ['new', 'acknowledged', 'investigating', 'resolved'];
const SECURITY_NOTIFICATION_AUDIT_ACTIONS = ['created', 'acknowledged', 'triage_updated'];
const USER_STATUSES = ['active', 'disabled', 'pending'];
const AUTH_SESSION_STATUSES = ['active', 'revoked', 'expired'];
const PROFILE_DISCOVERABILITY = ['public', 'contacts_only', 'private', 'nobody'];
const PROFILE_WALLET_VISIBILITY = ['hidden', 'payment_only', 'contacts', 'public'];
const PROFILE_LAST_SEEN_VISIBILITY = ['everyone', 'contacts', 'nobody'];
const CONTACT_REQUEST_STATUSES = ['pending', 'accepted', 'rejected', 'cancelled'];
const CONTACT_STATUSES = ['active', 'removed', 'blocked'];
const GROUP_TYPES = ['standard'];
const GROUP_PRIVACY = ['invite_only'];
const GROUP_MEMBER_ROLES = ['owner', 'admin', 'moderator', 'member'];
const GROUP_MEMBER_MUTABLE_ROLES = ['admin', 'moderator', 'member'];
const GROUP_MEMBER_STATUSES = ['active', 'left', 'removed'];
const GROUP_INVITE_STATUSES = ['pending', 'accepted', 'rejected', 'cancelled'];
const PAYMENT_INTENT_STATUSES = ['draft', 'pending_signature', 'submitted', 'confirmed', 'failed', 'cancelled'];
const SECURE_FEE_PAYER_ROLES = ['sender', 'receiver'];
const SECURE_FEE_TYPES = ['secure_send_fee', 'secure_unlock_fee', 'subscription_intro', 'subscription_standard', 'enterprise_plan'];
const SECURE_FEE_EVENT_STATUSES = ['simulated', 'pending', 'paid', 'waived', 'failed'];
const SECURE_SUBSCRIPTION_PLAN_CODES = ['glowtalk_secure_unlimited', 'glowtalk_secure_enterprise'];
const SECURE_SUBSCRIPTION_STATUSES = ['simulated_active', 'simulated_cancelled', 'expired'];
const ATTACHMENT_TYPES = ['image', 'video', 'audio', 'document', 'file'];
const ATTACHMENT_STORAGE_STATUSES = ['metadata_only', 'pending_upload', 'uploaded', 'failed', 'deleted'];
const ATTACHMENT_ENCRYPTION_MODES = ['none', 'secure_envelope_future'];
const SECURE_MESSAGE_TTL_MODES = ['24h', '3h', '1h', '10m', 'after_decrypt'];
const SECURE_BINDING_MODES = ['hkdf_tx_hash_v1'];
const SECURE_BINDING_VERSION = 1;
const MESSAGE_DELETED_PREVIEW = '[deleted message]';
const RESERVED_PROFILE_USERNAMES = new Set(['admin', 'root', 'support', 'system', 'glowtalk', 'celestialnode', 'wallet', 'payments', 'secure', 'null', 'undefined']);
const STELLAR_NETWORKS = ['TESTNET', 'PUBLIC'];
const STELLAR_PUBLIC_KEY_REGEX = /^G[A-Z0-9]{20,120}$/;
const TX_HASH_REGEX = /^[A-Za-z0-9][A-Za-z0-9._:-]{5,199}$/;
const AMOUNT_REGEX = /^(0|[1-9]\d*)(\.\d{1,7})?$/;

const host = process.env.SERVICE_BIND_HOST || process.env.MICRO_HOST || '127.0.0.1';
const port = Number(process.env.MICRO_PORT || 3100);
const dbPath = path.resolve(process.cwd(), process.env.MICRO_DB_PATH || './data/micro.db');
const db = createDatabase(dbPath);
const contactsTableExists = Boolean(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get('contacts'));
const accessTokenExpiry = process.env.JWT_EXPIRES_IN || '15m';
const refreshTokenExpiresDays = Number(process.env.REFRESH_TOKEN_EXPIRES_DAYS || 30);
const defaultJwtSecret = 'dev-only-change-me';
const isProduction = process.env.NODE_ENV === 'production';
const internalServiceToken = process.env.INTERNAL_SERVICE_TOKEN || (!isProduction ? 'dev-internal-token-change-me' : null);
const legacyConversationInternalAccess = Boolean(process.env.INTERNAL_SERVICE_TOKEN);
const configuredJwtSecret = process.env.JWT_SECRET || (!isProduction ? defaultJwtSecret : null);
const platformTreasuryWallet = process.env.PLATFORM_TREASURY_WALLET || null;
const secureMessageSenderFeeUsd = process.env.SECURE_MESSAGE_SENDER_FEE_USD || '0.05';
const secureMessageReceiverUnlockFeeUsd = process.env.SECURE_MESSAGE_RECEIVER_UNLOCK_FEE_USD || '0.05';
const secureSubIntroPriceUsd = process.env.SECURE_SUB_INTRO_PRICE_USD || '8.99';
const secureSubIntroMonths = Number(process.env.SECURE_SUB_INTRO_MONTHS || 3);
const secureSubStandardPriceUsd = process.env.SECURE_SUB_STANDARD_PRICE_USD || '16.99';
const defaultSecureSessionRotationMessageLimit = Number(process.env.SECURE_SESSION_ROTATION_MESSAGE_LIMIT || 100);

if (!configuredJwtSecret) {
  throw new Error('JWT_SECRET is required in production. Refusing to start Micro without it.');
}

app.set('trust proxy', false);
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

const authLoginLimiter = createRouteLimiter({
  windowMs: envNumber('AUTH_LOGIN_RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000),
  max: envNumber('AUTH_LOGIN_RATE_LIMIT_MAX', 10),
  error: 'Too many login attempts'
});
const messageSendLimiter = createRouteLimiter({
  windowMs: envNumber('MESSAGE_SEND_RATE_LIMIT_WINDOW_MS', 60 * 1000),
  max: envNumber('MESSAGE_SEND_RATE_LIMIT_MAX', 60),
  error: 'Too many message send attempts'
});
const secureSendLimiter = createRouteLimiter({
  windowMs: envNumber('SECURE_SEND_RATE_LIMIT_WINDOW_MS', 60 * 1000),
  max: envNumber('SECURE_SEND_RATE_LIMIT_MAX', 45),
  error: 'Too many secure send attempts'
});
const secureDecryptLimiter = createRouteLimiter({
  windowMs: envNumber('SECURE_DECRYPT_RATE_LIMIT_WINDOW_MS', 60 * 1000),
  max: envNumber('SECURE_DECRYPT_RATE_LIMIT_MAX', 60),
  error: 'Too many secure decrypt attempts'
});
const paymentIntentLimiter = createRouteLimiter({
  windowMs: envNumber('PAYMENT_INTENT_RATE_LIMIT_WINDOW_MS', 60 * 1000),
  max: envNumber('PAYMENT_INTENT_RATE_LIMIT_MAX', 30),
  error: 'Too many payment intent attempts'
});

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function txHashLooksValid(value) {
  return typeof value === 'string' && TX_HASH_REGEX.test(value);
}

function amountLooksValid(value) {
  return typeof value === 'string' && AMOUNT_REGEX.test(value) && Number(value) > 0;
}

function stellarPublicKeyLooksValid(value) {
  return typeof value === 'string' && STELLAR_PUBLIC_KEY_REGEX.test(value);
}

function inferNetworkFromValue(value) {
  const text = String(value || '').toLowerCase();
  if (text.includes('testnet')) return 'TESTNET';
  if (text.includes('public')) return 'PUBLIC';
  return 'unknown';
}

function dbHealth() {
  try {
    const row = db.prepare(`SELECT COUNT(*) AS c FROM sqlite_master WHERE type = 'table'`).get();
    return { connected: true, file: path.basename(dbPath), tableCount: Number(row?.c || 0) };
  } catch (error) {
    return { connected: false, file: path.basename(dbPath), error: error.message };
  }
}

function validateSecureBindingMetadata(metadata = {}) {
  const bindingMode = metadata.binding_mode || metadata.bindingMode || null;
  const bindingVersion = metadata.secure_binding_version || metadata.secureBindingVersion || null;
  const bindingContextHash = metadata.binding_context_hash || metadata.bindingContextHash || null;
  if (bindingMode && !SECURE_BINDING_MODES.includes(bindingMode)) {
    return `Invalid secure binding mode ${bindingMode}`;
  }
  if (bindingVersion != null && Number(bindingVersion) !== SECURE_BINDING_VERSION) {
    return `Unsupported secure binding version ${bindingVersion}`;
  }
  if (bindingMode && !bindingContextHash) {
    return 'binding_context_hash is required when secure binding mode is set';
  }
  if (bindingContextHash && !txHashLooksValid(bindingContextHash)) {
    return 'binding_context_hash format is invalid';
  }
  return null;
}

function buildStatusPayload() {
  return {
    ok: true,
    service: 'glowtalk-micro',
    node: 'micro',
    host,
    port,
    uptimeSeconds: process.uptime(),
    db: dbHealth(),
    security: {
      jwtConfigured: Boolean(process.env.JWT_SECRET || (!isProduction && configuredJwtSecret)),
      internalServiceTokenConfigured: Boolean(internalServiceToken),
      devAuthFallbackEnabled: !isProduction
    },
    paymentNetworkAlignment: {
      platformTreasuryWalletConfigured: Boolean(platformTreasuryWallet),
      networkHint: inferNetworkFromValue(platformTreasuryWallet)
    }
  };
}

function mapSessionModeToMessageMode(sessionMode) {
  if (sessionMode === 'premium_hybrid_simulated') return 'premium-hybrid-simulated';
  return 'standard-session-simulated';
}

function defaultAlgorithmSuiteForSessionMode() {
  return 'AES-256-GCM-HKDF-SHA256';
}

function defaultKeyAgreementModeForSessionMode() {
  return 'dev_shared_secret_sim';
}

function isX25519PublicKey(value) {
  return typeof value === 'string' && value.startsWith('x25519-spki-base64:') && value.length > 'x25519-spki-base64:'.length;
}

function refreshExpiresAtIso() {
  return new Date(Date.now() + refreshTokenExpiresDays * 24 * 60 * 60 * 1000).toISOString();
}

function isExpiredIso(value) {
  return value ? new Date(value).getTime() <= Date.now() : false;
}

function secureMessageTtlConfig(mode = '24h') {
  switch (mode) {
    case '24h': return { ttlMode: '24h', ttlSeconds: 24 * 60 * 60, deleteAfterDecrypt: false };
    case '3h': return { ttlMode: '3h', ttlSeconds: 3 * 60 * 60, deleteAfterDecrypt: false };
    case '1h': return { ttlMode: '1h', ttlSeconds: 60 * 60, deleteAfterDecrypt: false };
    case '10m': return { ttlMode: '10m', ttlSeconds: 10 * 60, deleteAfterDecrypt: false };
    case 'after_decrypt': return { ttlMode: 'after_decrypt', ttlSeconds: null, deleteAfterDecrypt: true };
    default: return secureMessageTtlConfig('24h');
  }
}

function computeSecureMessageExpiresAt(ttlMode, createdAt = Date.now()) {
  const ttl = secureMessageTtlConfig(ttlMode);
  if (!ttl.ttlSeconds || ttl.deleteAfterDecrypt) return null;
  return new Date(createdAt + ttl.ttlSeconds * 1000).toISOString();
}

function addHoursIso(hours, from = Date.now()) {
  if (!Number.isFinite(Number(hours)) || Number(hours) <= 0) return null;
  return new Date(Number(from) + Number(hours) * 60 * 60 * 1000).toISOString();
}

function normalizeRotationMessageLimit(value) {
  if (value == null || value === '') return defaultSecureSessionRotationMessageLimit;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.max(1, Math.trunc(parsed)) : defaultSecureSessionRotationMessageLimit;
}

function inferSessionCompromised(row) {
  const text = [row?.health_state, row?.revoked_reason, row?.rotation_reason].filter(Boolean).join(' ').toLowerCase();
  return text.includes('compromis');
}

function deriveSecureSessionHealthState(row) {
  if (!row) return null;
  if (inferSessionCompromised(row)) return 'compromised';
  if (row.status === 'rotated') return 'rotated';
  if (row.status === 'expired' || isExpiredIso(row.expires_at)) return 'expired';
  if (row.status !== 'active') return row.health_state || 'compromised';
  const now = Date.now();
  const rotationDueAtMs = row.rotation_due_at ? Date.parse(row.rotation_due_at) : Number.NaN;
  if (!Number.isNaN(rotationDueAtMs) && rotationDueAtMs <= now) return 'rotation_due';
  const messageCount = Number(row.message_count || 0);
  const rotationMessageLimit = Number(row.rotation_message_limit || defaultSecureSessionRotationMessageLimit || 0);
  if (rotationMessageLimit > 0 && messageCount >= rotationMessageLimit) return 'rotation_due';
  const dueSoon = !Number.isNaN(rotationDueAtMs) && (rotationDueAtMs - now) <= Math.max(60 * 60 * 1000, Number(row.rotation_interval_hours || 0) * 60 * 60 * 1000 * 0.25);
  const messageNearLimit = rotationMessageLimit > 0 && messageCount >= Math.max(1, Math.floor(rotationMessageLimit * 0.8));
  return (dueSoon || messageNearLimit) ? 'aging' : 'healthy';
}

function secureMessagePlaceholder(reason) {
  if (reason === 'expired') return '[expired secure message]';
  return MESSAGE_DELETED_PREVIEW;
}

function issueAccessToken(user) {
  return jwt.sign({ sub: user.publicId, username: user.username, status: user.status }, configuredJwtSecret, { expiresIn: accessTokenExpiry });
}

function issueRefreshToken() {
  return crypto.randomBytes(48).toString('hex');
}

function normalizeUserRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    displayName: row.display_name,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    disabledAt: row.disabled_at
  };
}

function normalizeProfileRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    userPublicId: row.user_public_id,
    canonicalUsername: row.canonical_username,
    displayName: row.display_name,
    profilePhotoUrl: row.profile_photo_url,
    statusText: row.status_text,
    walletVisibility: row.wallet_visibility,
    lastSeenVisibility: row.last_seen_visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function normalizeContactRequestRow(row) {
  if (!row) return null;
  return {
    ...row,
    senderUserPublicId: row.sender_user_public_id,
    recipientUserPublicId: row.recipient_user_public_id,
    createdAt: row.created_at,
    respondedAt: row.responded_at
  };
}

function normalizeContactRow(row) {
  if (!row) return null;
  return {
    ...row,
    ownerUserPublicId: row.owner_user_public_id,
    contactUserPublicId: row.contact_user_public_id,
    favourite: Boolean(row.favourite),
    muted: Boolean(row.muted),
    blocked: Boolean(row.blocked),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function normalizeBlockedUserRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    blockerUserPublicId: row.blocker_user_public_id,
    blockedUserPublicId: row.blocked_user_public_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function normalizeGroupMemberRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    groupPublicId: row.group_public_id,
    userPublicId: row.user_public_id,
    joinedAt: row.joined_at,
    leftAt: row.left_at
  };
}

function normalizeGroupInviteRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    groupPublicId: row.group_public_id,
    inviterUserPublicId: row.inviter_user_public_id,
    inviteeUserPublicId: row.invitee_user_public_id,
    createdAt: row.created_at,
    respondedAt: row.responded_at
  };
}

function normalizeGroupRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    conversationPublicId: row.conversation_public_id,
    description: row.description || null,
    avatarUrl: row.avatar_url || null,
    groupType: row.group_type,
    createdByUserPublicId: row.created_by_user_public_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function canonicalizeUsername(username) {
  return String(username || '').trim().toLowerCase();
}

function validateProfileUsername(username) {
  const trimmed = String(username || '').trim();
  const canonical = canonicalizeUsername(trimmed);
  if (trimmed.length < 3 || trimmed.length > 32) return { ok: false, error: 'Username must be 3-32 characters long' };
  if (!/^[A-Za-z0-9_]+$/.test(trimmed)) return { ok: false, error: 'Username may contain only letters, numbers, and underscores' };
  if (trimmed.startsWith('_') || trimmed.endsWith('_')) return { ok: false, error: 'Username cannot start or end with underscore' };
  if (RESERVED_PROFILE_USERNAMES.has(canonical)) return { ok: false, error: 'Username is reserved' };
  return { ok: true, username: trimmed, canonicalUsername: canonical };
}

function toPublicProfile(profile) {
  if (!profile) return null;
  return {
    username: profile.username,
    displayName: profile.displayName,
    profilePhotoUrl: profile.profilePhotoUrl,
    bio: profile.bio,
    statusText: profile.statusText,
    discoverability: profile.discoverability
  };
}

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, password_hash, ...rest } = user;
  return rest;
}

function normalizeAuthSessionRow(row) {
  if (!row) return null;
  const publicFields = { ...row };
  delete publicFields.refresh_token_hash;
  return {
    ...publicFields,
    publicId: row.public_id,
    userPublicId: row.user_public_id,
    devicePublicId: row.device_public_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at
  };
}

function normalizeDeviceRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    userId: row.user_id,
    deviceLabel: row.device_label,
    deviceType: row.device_type,
    publicIdentityKey: row.public_identity_key,
    publicSigningKey: row.public_signing_key,
    publicEncryptionKey: row.public_encryption_key,
    keyVersion: row.key_version,
    trustStatus: row.trust_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    revokedAt: row.revoked_at
  };
}

function normalizeConversationMemberRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    conversationPublicId: row.conversation_public_id,
    userId: row.user_id,
    devicePublicId: row.device_public_id,
    joinedAt: row.joined_at,
    leftAt: row.left_at
  };
}

function normalizeConversationUserStateRow(row) {
  if (!row) return null;
  return {
    ...row,
    conversationPublicId: row.conversation_public_id,
    userPublicId: row.user_public_id,
    isPinned: Boolean(row.is_pinned),
    isMuted: Boolean(row.is_muted),
    isArchived: Boolean(row.is_archived),
    lastReadMessagePublicId: row.last_read_message_public_id || null,
    lastReadAt: row.last_read_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function normalizeConversationRow(row) {
  if (!row) return null;
  const members = listConversationMembers.all(row.public_id).map(normalizeConversationMemberRow);
  return {
    ...row,
    publicId: row.public_id,
    createdByUserId: row.created_by_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    members
  };
}

function normalizeSecureSessionRow(row) {
  if (!row) return null;
  const senderDevice = row.sender_device_public_id ? normalizeDeviceRow(findDeviceByPublicId.get(row.sender_device_public_id)) : null;
  const recipientDevice = row.recipient_device_public_id ? normalizeDeviceRow(findDeviceByPublicId.get(row.recipient_device_public_id)) : null;
  const expiredByTime = row.status === 'active' && isExpiredIso(row.expires_at);
  const hasRevokedOrUntrustedDevice = [senderDevice, recipientDevice].some((device) => device && (device.trustStatus !== 'trusted' || device.revokedAt));
  const effectiveStatus = expiredByTime ? 'expired' : row.status;
  const healthState = deriveSecureSessionHealthState({ ...row, status: effectiveStatus });
  const recoveryState = effectiveStatus === 'active'
    ? (hasRevokedOrUntrustedDevice ? 'revoked_device' : 'valid')
    : (effectiveStatus === 'expired' ? 'expired' : (hasRevokedOrUntrustedDevice && effectiveStatus === 'revoked' ? 'revoked_device' : effectiveStatus));
  return {
    ...row,
    publicId: row.public_id,
    conversationId: row.conversation_id,
    conversationPublicId: row.conversation_public_id,
    senderUserId: row.sender_user_id,
    recipientUserId: row.recipient_user_id,
    senderDevicePublicId: row.sender_device_public_id,
    recipientDevicePublicId: row.recipient_device_public_id,
    sessionMode: row.session_mode,
    sessionVersion: row.session_version,
    algorithmSuite: row.algorithm_suite,
    keyAgreementMode: row.key_agreement_mode,
    rotationParentSessionPublicId: row.rotation_parent_session_public_id,
    establishedByDevicePublicId: row.established_by_device_public_id || null,
    establishmentMethod: row.establishment_method || null,
    rotationIntervalHours: row.rotation_interval_hours == null ? null : Number(row.rotation_interval_hours),
    rotationMessageLimit: row.rotation_message_limit == null ? null : Number(row.rotation_message_limit),
    rotationReason: row.rotation_reason || null,
    healthState,
    messageCount: Number(row.message_count || 0),
    sentMessageCount: Number(row.sent_message_count || 0),
    decryptedMessageCount: Number(row.decrypted_message_count || 0),
    lastUsedAt: row.last_used_at || null,
    rotationDueAt: row.rotation_due_at || null,
    rotatedAt: row.rotated_at || null,
    rotatedFromSessionPublicId: row.rotated_from_session_public_id,
    rotatedToSessionPublicId: row.rotated_to_session_public_id,
    revokedReason: row.revoked_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at,
    effectiveStatus,
    recoveryState,
    isUsable: recoveryState === 'valid' && !['rotated', 'expired', 'compromised'].includes(healthState),
    senderDevice,
    recipientDevice
  };
}

function normalizeSecureGroupSessionRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    groupId: row.group_id,
    conversationPublicId: row.conversation_public_id,
    sessionVersion: row.session_version,
    algorithmSuite: row.algorithm_suite,
    keyAgreementMode: row.key_agreement_mode,
    createdByUserPublicId: row.created_by_user_public_id,
    createdAt: row.created_at,
    rotatedAt: row.rotated_at,
    revokedAt: row.revoked_at,
    rotationReason: row.rotation_reason
  };
}

function normalizeSecureGroupSessionMemberRow(row) {
  if (!row) return null;
  return {
    ...row,
    sessionPublicId: row.session_public_id,
    groupId: row.group_id,
    userPublicId: row.user_public_id,
    devicePublicId: row.device_public_id,
    membershipStatus: row.membership_status,
    envelopeStatus: row.envelope_status,
    createdAt: row.created_at,
    revokedAt: row.revoked_at
  };
}

function normalizeSecureGroupEnvelopeRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    sessionPublicId: row.session_public_id,
    messagePublicId: row.message_public_id,
    recipientUserPublicId: row.recipient_user_public_id,
    recipientDevicePublicId: row.recipient_device_public_id,
    envelopeType: row.envelope_type,
    envelopeStatus: row.envelope_status,
    algorithmSuite: row.algorithm_suite,
    createdAt: row.created_at
  };
}

function normalizeSecurityNotificationRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    eventType: row.event_type,
    groupPublicId: row.group_public_id,
    sessionPublicId: row.session_public_id,
    driftReasons: row.drift_reasons_json ? JSON.parse(row.drift_reasons_json) : [],
    recommendedAction: row.recommended_action || null,
    createdAt: row.created_at,
    acknowledgedAt: row.acknowledged_at,
    acknowledgedBy: row.acknowledged_by || null,
    triageStatus: row.triage_status || (row.acknowledged_at ? 'acknowledged' : 'new'),
    triageNotes: row.triage_notes || null,
    severity: row.severity || 'medium'
  };
}

function normalizeSecurityNotificationAuditRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    notificationPublicId: row.notification_public_id,
    actionType: row.action_type,
    actorUserPublicId: row.actor_user_public_id || null,
    fromTriageStatus: row.from_triage_status || null,
    toTriageStatus: row.to_triage_status || null,
    fromSeverity: row.from_severity || null,
    toSeverity: row.to_severity || null,
    notes: row.notes || null,
    createdAt: row.created_at
  };
}

function attachmentPreviewLabel(attachmentType) {
  return ATTACHMENT_TYPES.includes(attachmentType) ? `[${attachmentType}]` : '[file]';
}

const ATTACHMENT_ALLOWED_TRANSITIONS = {
  metadata_only: new Set(['pending_upload', 'deleted']),
  pending_upload: new Set(['uploaded', 'failed', 'deleted']),
  failed: new Set(['pending_upload']),
  uploaded: new Set(['deleted']),
  deleted: new Set([])
};

function canTransitionAttachmentState(fromStatus, toStatus) {
  return Boolean(ATTACHMENT_ALLOWED_TRANSITIONS[fromStatus]?.has(toStatus));
}

function isSafeAttachmentRef(value) {
  return value == null || value === '' || /^simulated(?::[A-Za-z0-9._-]+)?$/.test(value);
}

function isSecureMessageRow(row) {
  return Boolean(row && (row.secure_mode === 'glowtalk_secure' || row.secure_mode === 'glowtalk_secure_group'));
}

function normalizeAttachmentStateEventRow(row) {
  if (!row) return null;
  return {
    ...row,
    attachmentPublicId: row.attachment_public_id,
    fromStatus: row.from_status || null,
    toStatus: row.to_status,
    changedByUserPublicId: row.changed_by_user_public_id,
    failureReason: row.failure_reason || null,
    createdAt: row.created_at
  };
}

function normalizeMessageAttachmentRow(row, { secureSafe = false } = {}) {
  if (!row) return null;
  const normalized = {
    ...row,
    publicId: row.public_id,
    messagePublicId: row.message_public_id,
    conversationPublicId: row.conversation_public_id,
    groupPublicId: row.group_public_id || null,
    uploadedByUserPublicId: row.uploaded_by_user_public_id,
    attachmentType: row.attachment_type,
    fileName: row.file_name,
    mimeType: row.mime_type,
    fileSizeBytes: Number(row.file_size_bytes || 0),
    storageStatus: row.storage_status,
    storageRef: row.storage_ref || null,
    thumbnailRef: row.thumbnail_ref || null,
    encryptionMode: row.encryption_mode,
    createdAt: row.created_at,
    metadataOnly: true,
    previewLabel: attachmentPreviewLabel(row.attachment_type)
  };
  if (!secureSafe) return normalized;
  return {
    publicId: normalized.publicId,
    messagePublicId: normalized.messagePublicId,
    conversationPublicId: normalized.conversationPublicId,
    groupPublicId: normalized.groupPublicId,
    uploadedByUserPublicId: normalized.uploadedByUserPublicId,
    attachmentType: normalized.attachmentType,
    fileName: normalized.fileName,
    mimeType: normalized.mimeType,
    fileSizeBytes: normalized.fileSizeBytes,
    storageStatus: normalized.storageStatus,
    storageRef: null,
    thumbnailRef: null,
    encryptionMode: normalized.encryptionMode,
    createdAt: normalized.createdAt,
    metadataOnly: true,
    previewLabel: normalized.previewLabel
  };
}

function normalizeMessageUserStateRow(row) {
  if (!row) return null;
  return {
    ...row,
    messagePublicId: row.message_public_id,
    userPublicId: row.user_public_id,
    deletedForMe: Boolean(row.deleted_for_me),
    deletedForMeAt: row.deleted_for_me_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function normalizeMessageReactionRow(row) {
  if (!row) return null;
  return {
    ...row,
    messagePublicId: row.message_public_id,
    userPublicId: row.user_public_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function isDeletedForEveryoneRow(row) {
  return Boolean(row?.deleted_for_everyone);
}

function isMessageDeletedForUser(messagePublicId, userPublicId) {
  if (!messagePublicId || !userPublicId) return false;
  return Boolean(normalizeMessageUserStateRow(findMessageUserState.get(messagePublicId, userPublicId))?.deletedForMe);
}

function getMessageReplyPreview(messageRow, viewerUserPublicId) {
  const replyToMessagePublicId = messageRow?.replyToMessagePublicId || messageRow?.reply_to_message_public_id || null;
  if (!replyToMessagePublicId) return { replyToMessagePublicId: null, replyPreview: null, replySenderUserPublicId: null };
  const repliedRow = findMessageByPublicId.get(replyToMessagePublicId);
  if (!repliedRow) {
    return { replyToMessagePublicId, replyPreview: '[missing message]', replySenderUserPublicId: null };
  }
  if (isMessageDeletedForUser(repliedRow.public_id, viewerUserPublicId) || isDeletedForEveryoneRow(repliedRow)) {
    return { replyToMessagePublicId: repliedRow.public_id, replyPreview: MESSAGE_DELETED_PREVIEW, replySenderUserPublicId: repliedRow.sender || null };
  }
  if (repliedRow.secure_mode === 'glowtalk_secure_group') {
    return { replyToMessagePublicId: repliedRow.public_id, replyPreview: '[secure group message]', replySenderUserPublicId: repliedRow.sender || null };
  }
  if (repliedRow.secure_mode === 'glowtalk_secure') {
    return { replyToMessagePublicId: repliedRow.public_id, replyPreview: '[secure message]', replySenderUserPublicId: repliedRow.sender || null };
  }
  const replied = normalizeMessageRow(repliedRow);
  const trimmedBody = typeof replied.body === 'string' ? replied.body.trim() : '';
  const attachmentPreview = replied.attachments?.find((attachment) => attachment && attachment.storageStatus !== 'deleted' && attachment.storageStatus !== 'failed')?.previewLabel
    || (replied.attachments?.find((attachment) => attachment && attachment.storageStatus === 'failed') ? '[file unavailable]' : null);
  return {
    replyToMessagePublicId: replied.publicId,
    replyPreview: trimmedBody || attachmentPreview || null,
    replySenderUserPublicId: replied.sender || null
  };
}

function normalizeMessageRow(row) {
  if (!row) return null;
  const metadata = row.metadata_json ? JSON.parse(row.metadata_json) : {};
  const isSecure = isSecureMessageRow(row);
  const attachments = listMessageAttachmentsByMessagePublicId.all(row.public_id).map((attachmentRow) => normalizeMessageAttachmentRow(attachmentRow, { secureSafe: isSecure }));
  const deletedForEveryone = isDeletedForEveryoneRow(row);
  const deleteAfterDecrypt = Boolean(row.delete_after_decrypt);
  const expiredSecureMessage = isSecure && !row.deleted_at && isExpiredIso(row.expires_at);
  const secureDeletedAt = row.deleted_at || (expiredSecureMessage ? row.expires_at : null);
  const secureDeletionReason = row.deletion_reason || (expiredSecureMessage ? 'expired' : null);
  const secureLifecycleStatus = !isSecure
    ? 'plain'
    : (deletedForEveryone
      ? 'deleted'
      : (secureDeletionReason === 'expired'
        ? 'expired'
        : (secureDeletionReason === 'deleted_after_decrypt'
          ? 'deleted_after_decrypt'
          : (secureDeletedAt ? 'deleted' : 'active'))));
  const reactions = listMessageReactionsByMessagePublicId.all(row.public_id).map(normalizeMessageReactionRow);
  return {
    ...row,
    publicId: row.public_id,
    conversationPublicId: row.conversation_public_id,
    senderDevicePublicId: row.sender_device_public_id,
    recipientDevicePublicId: row.recipient_device_public_id,
    replyToMessagePublicId: row.reply_to_message_public_id || null,
    editedAt: row.edited_at || null,
    editedByUserPublicId: row.edited_by_user_public_id || null,
    editCount: Number(row.edit_count || 0),
    deletedForEveryone,
    deletedForEveryoneAt: row.deleted_for_everyone_at || null,
    deletedByUserPublicId: row.deleted_by_user_public_id || null,
    metadata,
    txHash: row.tx_hash,
    messageSalt: row.message_salt,
    authTag: row.auth_tag,
    secureMode: row.secure_mode,
    secureSessionPublicId: row.secure_session_public_id,
    secureGroupSessionPublicId: row.secure_group_session_public_id,
    sessionMode: row.session_mode,
    sessionVersion: row.session_version,
    algorithmSuite: row.algorithm_suite,
    keyAgreementMode: row.key_agreement_mode,
    anchorType: row.anchor_type,
    expiresAt: row.expires_at || null,
    ttlSeconds: row.ttl_seconds != null ? Number(row.ttl_seconds) : null,
    ttlMode: metadata.ttl_mode || null,
    deleteAfterDecrypt,
    decryptedAt: row.decrypted_at || null,
    deletedAt: secureDeletedAt,
    deletionReason: secureDeletionReason,
    lifecycleStatus: secureLifecycleStatus,
    paymentIntentPublicId: metadata.payment_intent_public_id || metadata.paymentIntentPublicId || null,
    transactionPublicId: metadata.transaction_public_id || metadata.transactionPublicId || null,
    secureBindingVersion: metadata.secure_binding_version || metadata.secureBindingVersion || null,
    bindingMode: metadata.binding_mode || metadata.bindingMode || null,
    bindingContextHash: metadata.binding_context_hash || metadata.bindingContextHash || null,
    attachments,
    encryptedPayload: (deletedForEveryone || secureDeletedAt) ? null : (row.ciphertext || null),
    body: deletedForEveryone
      ? MESSAGE_DELETED_PREVIEW
      : (isSecure
        ? (secureDeletedAt ? secureMessagePlaceholder(secureDeletionReason) : '[glowtalk_secure_envelope]')
        : row.body),
    reactions,
    envelope: (isSecure && !deletedForEveryone && !secureDeletedAt) ? {
      secureSessionPublicId: row.secure_session_public_id,
      conversationPublicId: row.conversation_public_id,
      senderDevicePublicId: row.sender_device_public_id,
      recipientDevicePublicId: row.recipient_device_public_id,
      txHash: row.tx_hash,
      messageSalt: row.message_salt,
      nonce: row.nonce,
      authTag: row.auth_tag,
      algorithm: row.algorithm,
      secureMode: row.secure_mode,
      sessionMode: row.session_mode,
      sessionVersion: row.session_version,
      algorithmSuite: row.algorithm_suite,
      keyAgreementMode: row.key_agreement_mode,
      anchorType: row.anchor_type,
      ciphertext: row.ciphertext
    } : null
  };
}

function normalizeSecureEnvelopeRow(row) {
  if (!isSecureMessageRow(row)) return null;
  const metadata = row.metadata_json ? JSON.parse(row.metadata_json) : {};
  const attachments = listMessageAttachmentsByMessagePublicId.all(row.public_id).map((attachmentRow) => normalizeMessageAttachmentRow(attachmentRow, { secureSafe: true }));
  const deletedForEveryone = isDeletedForEveryoneRow(row);
  const deleteAfterDecrypt = Boolean(row.delete_after_decrypt);
  const expiredSecureMessage = !row.deleted_at && isExpiredIso(row.expires_at);
  const secureDeletedAt = row.deleted_at || (expiredSecureMessage ? row.expires_at : null);
  const secureDeletionReason = row.deletion_reason || (expiredSecureMessage ? 'expired' : null);
  const lifecycleStatus = deletedForEveryone
    ? 'deleted'
    : (secureDeletionReason === 'expired'
      ? 'expired'
      : (secureDeletionReason === 'deleted_after_decrypt'
        ? 'deleted_after_decrypt'
        : (secureDeletedAt ? 'deleted' : 'active')));
  return {
    publicId: row.public_id,
    sender: row.sender,
    senderDevicePublicId: row.sender_device_public_id,
    recipient: row.recipient,
    recipientDevicePublicId: row.recipient_device_public_id,
    conversationPublicId: row.conversation_public_id,
    secureSessionPublicId: row.secure_session_public_id,
    txHash: row.tx_hash,
    messageSalt: row.message_salt,
    nonce: row.nonce,
    authTag: row.auth_tag,
    algorithm: row.algorithm,
    secureMode: row.secure_mode,
    ciphertext: (deletedForEveryone || secureDeletedAt) ? null : row.ciphertext,
    sessionMode: row.session_mode,
    sessionVersion: row.session_version,
    algorithmSuite: row.algorithm_suite,
    keyAgreementMode: row.key_agreement_mode,
    anchorType: row.anchor_type,
    attachments,
    paymentIntentPublicId: metadata.payment_intent_public_id || metadata.paymentIntentPublicId || null,
    transactionPublicId: metadata.transaction_public_id || metadata.transactionPublicId || null,
    secureBindingVersion: metadata.secure_binding_version || metadata.secureBindingVersion || null,
    bindingMode: metadata.binding_mode || metadata.bindingMode || null,
    bindingContextHash: metadata.binding_context_hash || metadata.bindingContextHash || null,
    secureGroupSessionPublicId: row.secure_group_session_public_id || metadata.secureGroupSessionPublicId || null,
    metadata,
    groupPublicId: metadata.groupPublicId || null,
    senderUserPublicId: metadata.senderUserPublicId || row.sender,
    createdAt: row.created_at,
    expiresAt: row.expires_at || null,
    ttlSeconds: row.ttl_seconds != null ? Number(row.ttl_seconds) : null,
    ttlMode: metadata.ttl_mode || null,
    deleteAfterDecrypt,
    decryptedAt: row.decrypted_at || null,
    deletedAt: secureDeletedAt,
    deletionReason: secureDeletionReason,
    lifecycleStatus,
    deletedForEveryone,
    deletedForEveryoneAt: row.deleted_for_everyone_at || null,
    deletedByUserPublicId: row.deleted_by_user_public_id || null,
    body: deletedForEveryone ? MESSAGE_DELETED_PREVIEW : (secureDeletedAt ? secureMessagePlaceholder(secureDeletionReason) : '[glowtalk_secure_envelope]'),
    envelopeSuppressed: deletedForEveryone || Boolean(secureDeletedAt)
  };
}

function normalizeAuditRow(row) {
  return {
    ...row,
    publicId: row.public_id,
    relatedMessagePublicId: row.related_message_public_id,
    relatedTransactionPublicId: row.related_transaction_public_id,
    payload: row.payload_json ? JSON.parse(row.payload_json) : {}
  };
}

function normalizeWalletRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    userId: row.user_id,
    stellarPublicKey: row.stellar_public_key,
    custodyModel: row.custody_model,
    lastKnownBalance: row.last_known_balance,
    lastSyncedAt: row.last_synced_at,
    syncStatus: row.sync_status,
    syncError: row.sync_error,
    createdAt: row.created_at
  };
}

function normalizeTransactionRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    txHash: row.tx_hash,
    stellarOperationId: row.stellar_operation_id,
    fromWallet: row.from_wallet,
    toWallet: row.to_wallet,
    assetCode: row.asset_code,
    relatedMessagePublicId: row.related_message_public_id,
    relatedAuditEventPublicId: row.related_audit_event_public_id,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at
  };
}

function normalizePaymentIntentRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    senderUserId: row.sender_user_id,
    recipientUserId: row.recipient_user_id,
    senderWalletPublicKey: row.sender_wallet_public_key,
    recipientWalletPublicKey: row.recipient_wallet_public_key,
    assetCode: row.asset_code,
    txHash: row.tx_hash,
    relatedConversationPublicId: row.related_conversation_public_id,
    relatedMessagePublicId: row.related_message_public_id,
    createdAt: row.created_at,
    cancelledAt: row.cancelled_at,
    submittedAt: row.submitted_at,
    confirmedAt: row.confirmed_at,
    failureReason: row.failure_reason
  };
}

function normalizeSecureMessageFeeEventRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    messagePublicId: row.message_public_id,
    secureSessionPublicId: row.secure_session_public_id,
    conversationPublicId: row.conversation_public_id,
    payerUserId: row.payer_user_id,
    payerRole: row.payer_role,
    feeType: row.fee_type,
    amountUsd: row.amount_usd,
    assetCode: row.asset_code,
    xlmEquivalentEstimate: row.xlm_equivalent_estimate,
    treasuryWallet: row.treasury_wallet,
    paymentIntentPublicId: row.payment_intent_public_id,
    txHash: row.tx_hash,
    createdAt: row.created_at,
    paidAt: row.paid_at
  };
}

function normalizeSecureSubscriptionRow(row) {
  if (!row) return null;
  return {
    ...row,
    publicId: row.public_id,
    userId: row.user_id,
    planCode: row.plan_code,
    introPriceUsd: row.intro_price_usd,
    introMonths: row.intro_months,
    standardPriceUsd: row.standard_price_usd,
    currentPeriodStart: row.current_period_start,
    currentPeriodEnd: row.current_period_end,
    lastFeeEventPublicId: row.last_fee_event_public_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    cancelledAt: row.cancelled_at
  };
}

const messageSendSchema = z.object({
  conversationId: z.string().min(1),
  sender: z.string().min(1),
  recipient: z.string().min(1),
  body: z.string().max(4000).default(''),
  messageType: z.string().min(1).default('text'),
  encryptionMode: z.string().min(1).default('plaintext'),
  replyToMessagePublicId: z.string().uuid().optional().nullable(),
  metadata: z.record(z.string(), z.any()).optional().default({})
});

const messageActionParamsSchema = z.object({
  messagePublicId: z.string().uuid()
});

const messageEditSchema = z.object({
  body: z.string().max(4000).default('')
});

const messageReactionSchema = z.object({
  reaction: z.string().trim().min(1).max(32)
});

const messageAttachmentMetadataCreateSchema = z.object({
  attachmentType: z.enum(ATTACHMENT_TYPES),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(255),
  fileSizeBytes: z.coerce.number().int().min(0).max(5_000_000_000),
  storageStatus: z.enum(ATTACHMENT_STORAGE_STATUSES).default('metadata_only'),
  encryptionMode: z.enum(ATTACHMENT_ENCRYPTION_MODES).default('none')
});

const messageAttachmentParamsSchema = z.object({
  messagePublicId: z.string().uuid()
});

const conversationAttachmentQuerySchema = z.object({
  type: z.enum(ATTACHMENT_TYPES).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100)
});

const attachmentPublicIdParamsSchema = z.object({
  attachmentPublicId: z.string().uuid()
});

const attachmentStateUpdateSchema = z.object({
  storageStatus: z.enum(ATTACHMENT_STORAGE_STATUSES),
  failureReason: z.string().trim().max(500).optional().nullable(),
  storageRef: z.string().trim().max(120).optional().nullable(),
  thumbnailRef: z.string().trim().max(120).optional().nullable()
}).superRefine((data, ctx) => {
  if (!isSafeAttachmentRef(data.storageRef)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['storageRef'], message: 'storageRef must be null or a safe simulated placeholder in Phase 3D Step 3' });
  }
  if (!isSafeAttachmentRef(data.thumbnailRef)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['thumbnailRef'], message: 'thumbnailRef must be null or a safe simulated placeholder in Phase 3D Step 3' });
  }
  if (data.storageStatus !== 'failed' && data.failureReason) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['failureReason'], message: 'failureReason is only allowed when storageStatus=failed' });
  }
});

const profileUsernameSchema = z.string().min(3).max(32).regex(/^[A-Za-z0-9_]+$/).refine((value) => !value.startsWith('_') && !value.endsWith('_'), {
  message: 'Username cannot start or end with underscore'
}).refine((value) => !RESERVED_PROFILE_USERNAMES.has(value.toLowerCase()), {
  message: 'Username is reserved'
});

const authRegisterSchema = z.object({
  email: z.string().email(),
  username: profileUsernameSchema,
  displayName: z.string().min(1).max(120),
  password: z.string().min(8).max(256)
});
const authLoginSchema = z.object({
  emailOrUsername: z.string().min(1),
  password: z.string().min(1),
  devicePublicId: z.string().optional().nullable()
});
const authRefreshSchema = z.object({ refreshToken: z.string().min(1) });
const authLogoutSchema = z.object({ refreshToken: z.string().optional().nullable() });

const profileUpdateSchema = z.object({
  username: profileUsernameSchema.optional(),
  displayName: z.string().min(1).max(120).optional(),
  profilePhotoUrl: z.string().url().max(2048).optional().nullable(),
  bio: z.string().max(280).optional().nullable(),
  statusText: z.string().max(140).optional().nullable(),
  discoverability: z.enum(PROFILE_DISCOVERABILITY).optional(),
  walletVisibility: z.enum(PROFILE_WALLET_VISIBILITY).optional(),
  lastSeenVisibility: z.enum(PROFILE_LAST_SEEN_VISIBILITY).optional()
}).refine((data) => Object.keys(data).length > 0, { message: 'At least one profile field must be provided' });

const contactRequestCreateSchema = z.object({
  recipientUserPublicId: z.string().min(1).optional(),
  recipientUsername: z.string().min(1).optional()
}).refine((data) => Boolean(data.recipientUserPublicId || data.recipientUsername), {
  message: 'recipientUserPublicId or recipientUsername is required'
});

const contactRequestActionSchema = z.object({
  id: z.coerce.number().int().positive()
});
const contactUserActionSchema = z.object({
  userPublicId: z.string().uuid()
});
const contactNicknameSchema = z.object({
  nickname: z.string().trim().min(1).max(120)
});
const contactBlockActionSchema = z.object({
  targetUserPublicId: z.string().uuid().optional(),
  targetUsername: z.string().min(1).optional(),
  reason: z.string().trim().max(280).optional().nullable()
}).refine((data) => Boolean(data.targetUserPublicId || data.targetUsername), {
  message: 'targetUserPublicId or targetUsername is required'
});
const groupCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  avatarUrl: z.string().url().max(2048).optional().nullable(),
  privacy: z.enum(GROUP_PRIVACY).default('invite_only'),
  groupType: z.enum(GROUP_TYPES).default('standard')
});
const groupIdSchema = z.object({
  groupId: z.string().uuid()
});
const securityNotificationIdSchema = z.object({
  id: z.string().min(1)
});
const securityNotificationAcknowledgeSchema = z.object({
  triageNotes: z.string().trim().max(1000).optional().nullable()
});
const securityNotificationTriageSchema = z.object({
  triageStatus: z.enum(SECURITY_NOTIFICATION_TRIAGE_STATUSES),
  triageNotes: z.string().trim().max(1000).optional().nullable(),
  severity: z.enum(SECURITY_NOTIFICATION_SEVERITIES).optional()
});
const securityNotificationFilterQuerySchema = z.object({
  status: z.enum(SECURITY_NOTIFICATION_TRIAGE_STATUSES).optional(),
  severity: z.enum(SECURITY_NOTIFICATION_SEVERITIES).optional(),
  groupPublicId: z.string().uuid().optional(),
  sessionPublicId: z.string().uuid().optional(),
  eventType: z.enum(SECURITY_NOTIFICATION_EVENT_TYPES).optional(),
  dateFrom: z.string().min(1).optional(),
  dateTo: z.string().min(1).optional()
}).refine((data) => !data.dateFrom || !Number.isNaN(Date.parse(data.dateFrom)), {
  message: 'dateFrom must be a valid date/time',
  path: ['dateFrom']
}).refine((data) => !data.dateTo || !Number.isNaN(Date.parse(data.dateTo)), {
  message: 'dateTo must be a valid date/time',
  path: ['dateTo']
}).refine((data) => {
  if (!data.dateFrom || !data.dateTo) return true;
  return Date.parse(data.dateFrom) <= Date.parse(data.dateTo);
}, {
  message: 'dateFrom must be earlier than or equal to dateTo',
  path: ['dateFrom']
});
const groupInviteCreateSchema = z.object({
  groupId: z.string().uuid(),
  inviteeUserPublicId: z.string().uuid().optional(),
  inviteeUsername: z.string().min(1).optional()
}).refine((data) => Boolean(data.inviteeUserPublicId || data.inviteeUsername), {
  message: 'inviteeUserPublicId or inviteeUsername is required'
});
const groupInviteActionSchema = z.object({
  inviteId: z.coerce.number().int().positive()
});
const groupOwnerTransferSchema = z.object({
  groupId: z.string().uuid(),
  newOwnerUserPublicId: z.string().uuid()
});
const groupMemberRoleUpdateSchema = z.object({
  groupId: z.string().uuid(),
  userPublicId: z.string().uuid(),
  role: z.enum(GROUP_MEMBER_MUTABLE_ROLES)
});
const groupMemberRemoveSchema = z.object({
  groupId: z.string().uuid(),
  userPublicId: z.string().uuid()
});
const groupMessageSendSchema = z.object({
  body: z.string().max(4000).default(''),
  messageType: z.literal('group_plain').default('group_plain'),
  secureMode: z.literal('none').default('none'),
  replyToMessagePublicId: z.string().uuid().optional().nullable(),
  metadata: z.record(z.string(), z.any()).optional().default({})
});
const groupMessagesQuerySchema = z.object({
  sinceId: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(200).default(100)
});
const groupSecureMessageSimSchema = z.object({
  ciphertext: z.string().min(1),
  txHash: z.string().min(1),
  messageSalt: z.string().min(1),
  nonce: z.string().min(1),
  authTag: z.string().min(1),
  algorithm: z.literal('aes-256-gcm').default('aes-256-gcm'),
  secureMode: z.literal('glowtalk_secure_group').default('glowtalk_secure_group'),
  secureSessionPublicId: z.string().optional().nullable(),
  secureGroupSessionPublicId: z.string().uuid().optional().nullable(),
  allowStaleSession: z.boolean().optional().default(false),
  sessionMode: z.enum(MESSAGE_SESSION_MODES).default('standard-session-simulated'),
  sessionVersion: z.number().int().positive().optional(),
  algorithmSuite: z.enum(ALGORITHM_SUITES).optional(),
  keyAgreementMode: z.enum(KEY_AGREEMENT_MODES).optional(),
  anchorType: z.enum(['micro-payment-recipient', 'micro-payment-anchor-wallet', 'fee-sponsored-future', 'memo-hash-future']).default('micro-payment-anchor-wallet'),
  ttlMode: z.enum(SECURE_MESSAGE_TTL_MODES).default('24h'),
  metadata: z.record(z.string(), z.any()).optional().default({})
});
const secureGroupSessionCreateSimSchema = z.object({
  algorithmSuite: z.enum(SECURE_GROUP_ALGORITHM_SUITES).default('AES-256-GCM-HKDF-SHA256-SIM'),
  keyAgreementMode: z.enum(SECURE_GROUP_KEY_AGREEMENT_MODES).default('dev_shared_secret_group_sim')
});
const secureGroupSessionRotateSimSchema = z.object({
  rotationReason: z.string().trim().min(1).max(280).default('manual rotation'),
  algorithmSuite: z.enum(SECURE_GROUP_ALGORITHM_SUITES).optional(),
  keyAgreementMode: z.enum(SECURE_GROUP_KEY_AGREEMENT_MODES).optional()
});
const secureGroupSessionRevokeSchema = z.object({
  rotationReason: z.string().trim().min(1).max(280).default('manual revoke')
});

const deviceRegisterSchema = z.object({
  userId: z.string().min(1).optional(),
  deviceLabel: z.string().min(1),
  deviceType: z.string().min(1),
  platform: z.string().min(1),
  publicIdentityKey: z.string().min(1),
  publicSigningKey: z.string().min(1),
  publicEncryptionKey: z.string().min(1),
  keyVersion: z.number().int().positive().default(1),
  trustStatus: z.enum(DEVICE_TRUST_STATUSES).default('trusted')
});
const deviceRotateSchema = z.object({
  publicIdentityKey: z.string().min(1),
  publicSigningKey: z.string().min(1),
  publicEncryptionKey: z.string().min(1),
  keyVersion: z.number().int().positive().optional(),
  deviceLabel: z.string().min(1).optional(),
  platform: z.string().min(1).optional(),
  deviceType: z.string().min(1).optional()
});

const conversationCreateSchema = z.object({
  type: z.enum(CONVERSATION_TYPES),
  title: z.string().optional().nullable(),
  createdByUserId: z.string().min(1),
  recipientUserPublicId: z.string().uuid().optional()
});
const conversationMemberAddSchema = z.object({
  userId: z.string().min(1),
  devicePublicId: z.string().min(1),
  role: z.enum(MEMBER_ROLES).default('member'),
  status: z.enum(MEMBER_STATUSES).default('active')
});
const conversationMemberRemoveSchema = z.object({
  userId: z.string().min(1),
  devicePublicId: z.string().min(1)
});
const conversationListQuerySchema = z.object({
  includeArchived: z.union([z.boolean(), z.string()]).optional().transform((value) => value === true || value === 'true'),
  type: z.enum(['direct', 'group', 'all']).default('all')
});
const conversationPublicIdSchema = z.object({
  publicId: z.string().uuid()
});
const directMessagePageSchema = z.object({
  sinceId: z.string().regex(/^\d+$/).pipe(z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER)).optional().transform((value) => value ?? 0),
  limit: z.string().regex(/^\d+$/).pipe(z.coerce.number().int().min(1).max(200)).optional().transform((value) => value ?? 50)
});
const conversationReadSchema = z.object({
  lastReadMessagePublicId: z.string().uuid().optional().nullable()
});
const booleanQueryValue = z.union([z.boolean(), z.string()]).optional().transform((value) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return undefined;
});
const searchConversationsQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  participant: z.string().trim().max(200).optional(),
  group: z.string().trim().max(200).optional(),
  type: z.enum(['direct', 'group', 'all']).default('all'),
  archived: booleanQueryValue,
  pinned: booleanQueryValue,
  limit: z.coerce.number().int().min(1).max(200).default(50)
});
const searchMessagesQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  conversationPublicId: z.string().uuid().optional(),
  groupPublicId: z.string().uuid().optional(),
  senderUserPublicId: z.string().uuid().optional(),
  recipientUserPublicId: z.string().uuid().optional(),
  txHash: z.string().trim().min(1).max(200).optional(),
  paymentIntentPublicId: z.string().uuid().optional(),
  secure: booleanQueryValue,
  hasAttachments: booleanQueryValue,
  dateFrom: z.string().trim().min(1).optional(),
  dateTo: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50)
}).refine((data) => !data.dateFrom || !Number.isNaN(Date.parse(data.dateFrom)), { message: 'dateFrom must be a valid date/time', path: ['dateFrom'] })
  .refine((data) => !data.dateTo || !Number.isNaN(Date.parse(data.dateTo)), { message: 'dateTo must be a valid date/time', path: ['dateTo'] })
  .refine((data) => !data.dateFrom || !data.dateTo || Date.parse(data.dateFrom) <= Date.parse(data.dateTo), { message: 'dateFrom must be earlier than or equal to dateTo', path: ['dateFrom'] });
const searchAttachmentsQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  conversationPublicId: z.string().uuid().optional(),
  groupPublicId: z.string().uuid().optional(),
  messagePublicId: z.string().uuid().optional(),
  attachmentType: z.enum(ATTACHMENT_TYPES).optional(),
  mimeType: z.string().trim().max(255).optional(),
  fileName: z.string().trim().max(255).optional(),
  dateFrom: z.string().trim().min(1).optional(),
  dateTo: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50)
}).refine((data) => !data.dateFrom || !Number.isNaN(Date.parse(data.dateFrom)), { message: 'dateFrom must be a valid date/time', path: ['dateFrom'] })
  .refine((data) => !data.dateTo || !Number.isNaN(Date.parse(data.dateTo)), { message: 'dateTo must be a valid date/time', path: ['dateTo'] })
  .refine((data) => !data.dateFrom || !data.dateTo || Date.parse(data.dateFrom) <= Date.parse(data.dateTo), { message: 'dateFrom must be earlier than or equal to dateTo', path: ['dateFrom'] });

const secureSessionCreateSchema = z.object({
  conversationPublicId: z.string().min(1),
  senderUserId: z.string().min(1),
  recipientUserId: z.string().min(1),
  senderDevicePublicId: z.string().min(1),
  recipientDevicePublicId: z.string().min(1),
  sessionMode: z.enum(SESSION_MODES).default('glowtalk_secure'),
  sessionVersion: z.number().int().positive().default(1),
  algorithmSuite: z.enum(ALGORITHM_SUITES).optional(),
  keyAgreementMode: z.enum(KEY_AGREEMENT_MODES).optional(),
  status: z.enum(SESSION_STATUSES).default('active'),
  rotationIntervalHours: z.coerce.number().int().positive().max(24 * 30).optional(),
  rotationMessageLimit: z.coerce.number().int().positive().max(100000).optional(),
  expiresAt: z.string().datetime().optional().nullable()
}).transform((data) => ({
  ...data,
  algorithmSuite: data.algorithmSuite || defaultAlgorithmSuiteForSessionMode(data.sessionMode),
  keyAgreementMode: data.keyAgreementMode || defaultKeyAgreementModeForSessionMode(data.sessionMode),
  rotationMessageLimit: normalizeRotationMessageLimit(data.rotationMessageLimit)
}));
const secureSessionEstablishSchema = z.object({
  conversationPublicId: z.string().min(1),
  senderUserId: z.string().min(1),
  recipientUserId: z.string().min(1),
  senderDevicePublicId: z.string().min(1),
  recipientDevicePublicId: z.string().min(1),
  sessionMode: z.enum(SESSION_MODES).default('glowtalk_secure'),
  sessionVersion: z.number().int().positive().default(1),
  algorithmSuite: z.enum(ALGORITHM_SUITES).default('AES-256-GCM-HKDF-SHA256'),
  keyAgreementMode: z.literal('device_x25519_hkdf_v1').default('device_x25519_hkdf_v1'),
  status: z.literal('active').default('active'),
  rotationIntervalHours: z.coerce.number().int().positive().max(24 * 30).default(24),
  rotationMessageLimit: z.coerce.number().int().positive().max(100000).optional(),
  expiresAt: z.string().datetime().optional().nullable(),
  establishedByDevicePublicId: z.string().min(1).optional().nullable(),
  establishmentMethod: z.string().min(1).default('device_x25519_hkdf_v1')
}).transform((data) => ({ ...data, rotationMessageLimit: normalizeRotationMessageLimit(data.rotationMessageLimit) }));
const secureSessionRotateSchema = z.object({
  expiresAt: z.string().datetime().optional().nullable(),
  revokedReason: z.string().optional().nullable()
});
const secureSessionRotateRealSchema = z.object({
  senderDevicePublicId: z.string().min(1).optional(),
  recipientDevicePublicId: z.string().min(1).optional(),
  expiresAt: z.string().datetime().optional().nullable(),
  rotationIntervalHours: z.coerce.number().int().positive().max(24 * 30).optional(),
  rotationMessageLimit: z.coerce.number().int().positive().max(100000).optional(),
  rotationReason: z.string().min(1).max(280),
  rotationType: z.enum(SESSION_ROTATION_TYPES).default('manual')
}).transform((data) => ({ ...data, rotationMessageLimit: data.rotationMessageLimit == null ? undefined : normalizeRotationMessageLimit(data.rotationMessageLimit) }));
const secureSessionRevokeSchema = z.object({
  revokedReason: z.string().optional().nullable()
});

const secureMessageSimSchema = z.object({
  messagePublicId: z.string().uuid().optional().nullable(),
  conversationId: z.string().min(1),
  conversationPublicId: z.string().optional().nullable(),
  sender: z.string().min(1),
  senderDevicePublicId: z.string().optional().nullable(),
  recipient: z.string().min(1),
  recipientDevicePublicId: z.string().optional().nullable(),
  ciphertext: z.string().min(1),
  txHash: z.string().min(1).refine(txHashLooksValid, 'Invalid txHash format'),
  messageSalt: z.string().min(1),
  nonce: z.string().min(1),
  authTag: z.string().min(1),
  algorithm: z.literal('aes-256-gcm').default('aes-256-gcm'),
  secureMode: z.literal('glowtalk_secure').default('glowtalk_secure'),
  secureSessionPublicId: z.string().optional().nullable(),
  sessionMode: z.enum(MESSAGE_SESSION_MODES).default('standard-session-simulated'),
  sessionVersion: z.number().int().positive().optional(),
  algorithmSuite: z.enum(ALGORITHM_SUITES).optional(),
  keyAgreementMode: z.enum(KEY_AGREEMENT_MODES).optional(),
  anchorType: z.enum(['micro-payment-recipient', 'micro-payment-anchor-wallet', 'fee-sponsored-future', 'memo-hash-future']).default('micro-payment-anchor-wallet'),
  ttlMode: z.enum(SECURE_MESSAGE_TTL_MODES).default('24h'),
  metadata: z.record(z.string(), z.any()).optional().default({})
});

const auditRelaySchema = z.object({
  eventType: z.string().min(1),
  sender: z.string().nullable().optional(),
  recipient: z.string().nullable().optional(),
  amount: z.string().nullable().optional().refine((value) => value == null || amountLooksValid(value), 'Invalid amount format'),
  assetCode: z.string().default('XLM'),
  transactionHash: z.string().nullable().optional().refine((value) => value == null || txHashLooksValid(value), 'Invalid transactionHash format'),
  conversationId: z.string().nullable().optional(),
  relatedMessageId: z.number().int().nullable().optional(),
  relatedMessagePublicId: z.string().nullable().optional(),
  relatedTransactionPublicId: z.string().nullable().optional(),
  confirmationState: z.string().default('observed'),
  payload: z.record(z.string(), z.any()).optional().default({})
});

const walletRegisterSchema = z.object({
  userId: z.string().min(1),
  stellarPublicKey: z.string().min(1).refine(stellarPublicKeyLooksValid, 'Invalid Stellar public key'),
  label: z.string().min(1).optional().nullable(),
  custodyModel: z.enum(['self-custody', 'managed-custody', 'hybrid', 'development']).default('self-custody'),
  network: z.enum(STELLAR_NETWORKS).optional().nullable()
});
const walletSyncResultSchema = z.object({
  userId: z.string().min(1),
  walletPublicId: z.string().min(1).optional().nullable(),
  stellarPublicKey: z.string().min(1).refine(stellarPublicKeyLooksValid, 'Invalid Stellar public key'),
  network: z.enum(STELLAR_NETWORKS),
  lastKnownBalance: z.string().nullable().optional(),
  lastSyncedAt: z.string().datetime(),
  syncStatus: z.string().min(1),
  syncError: z.string().nullable().optional(),
  accountExists: z.boolean().nullable().optional(),
  balances: z.array(z.any()).optional().default([])
});

const paymentIntentCreateSchema = z.object({
  senderUserId: z.string().min(1),
  recipientUserId: z.string().min(1),
  senderWalletPublicKey: z.string().min(1).refine(stellarPublicKeyLooksValid, 'Invalid senderWalletPublicKey'),
  recipientWalletPublicKey: z.string().min(1).refine(stellarPublicKeyLooksValid, 'Invalid recipientWalletPublicKey'),
  amount: z.string().min(1).refine(amountLooksValid, 'Invalid amount format'),
  assetCode: z.string().min(1).default('XLM'),
  memo: z.string().max(28).optional().nullable(),
  status: z.enum(PAYMENT_INTENT_STATUSES).optional(),
  relatedConversationPublicId: z.string().min(1).optional().nullable(),
  relatedMessagePublicId: z.string().min(1).optional().nullable()
}).transform((data) => ({
  ...data,
  status: data.status || 'draft'
}));

const paymentIntentCancelSchema = z.object({
  reason: z.string().optional().nullable()
});

const paymentIntentStatusUpdateSchema = z.object({
  status: z.enum(['pending_signature', 'submitted', 'confirmed', 'failed']),
  txHash: z.string().min(1).optional().nullable().refine((value) => value == null || txHashLooksValid(value), 'Invalid txHash format'),
  submittedAt: z.string().datetime().optional().nullable(),
  confirmedAt: z.string().datetime().optional().nullable(),
  failureReason: z.string().optional().nullable()
});

const transactionRecordSchema = z.object({
  txHash: z.string().min(1).refine(txHashLooksValid, 'Invalid txHash format'),
  stellarOperationId: z.string().min(1).optional().nullable(),
  fromWallet: z.string().min(1).refine(stellarPublicKeyLooksValid, 'Invalid fromWallet public key'),
  toWallet: z.string().min(1).refine(stellarPublicKeyLooksValid, 'Invalid toWallet public key'),
  amount: z.string().min(1).refine(amountLooksValid, 'Invalid amount format'),
  assetCode: z.string().min(1).default('XLM'),
  memo: z.string().optional().nullable(),
  status: z.string().min(1).default('observed'),
  relatedMessagePublicId: z.string().optional().nullable(),
  relatedAuditEventPublicId: z.string().optional().nullable(),
  confirmedAt: z.string().datetime().optional().nullable()
});

const secureMessageFeeSimSchema = z.object({
  xlmEquivalentEstimate: z.string().min(1).optional().nullable(),
  assetCode: z.string().min(1).default('XLM'),
  treasuryWallet: z.string().min(1).optional().nullable().refine((value) => value == null || stellarPublicKeyLooksValid(value), 'Invalid treasuryWallet public key'),
  paymentIntentPublicId: z.string().min(1).optional().nullable(),
  txHash: z.string().min(1).optional().nullable().refine((value) => value == null || txHashLooksValid(value), 'Invalid txHash format'),
  status: z.enum(SECURE_FEE_EVENT_STATUSES).default('simulated')
});

const secureSubscriptionSimCreateSchema = z.object({
  userId: z.string().min(1),
  planCode: z.enum(SECURE_SUBSCRIPTION_PLAN_CODES).default('glowtalk_secure_unlimited'),
  feeType: z.enum(['subscription_intro', 'subscription_standard', 'enterprise_plan']).default('subscription_intro'),
  status: z.enum(SECURE_SUBSCRIPTION_STATUSES).default('simulated_active'),
  amountUsd: z.string().min(1).optional().nullable(),
  currentPeriodStart: z.string().datetime().optional().nullable(),
  currentPeriodEnd: z.string().datetime().optional().nullable(),
  treasuryWallet: z.string().min(1).optional().nullable(),
  xlmEquivalentEstimate: z.string().min(1).optional().nullable(),
  assetCode: z.string().min(1).default('XLM')
});

const insertUser = db.prepare(`
  INSERT INTO users (public_id, email, username, display_name, password_hash, status)
  VALUES (?, ?, ?, ?, ?, ?)
`);
const findUserByPublicId = db.prepare(`SELECT * FROM users WHERE public_id = ?`);
const findUserByEmail = db.prepare(`SELECT * FROM users WHERE lower(email) = lower(?)`);
const findUserByUsername = db.prepare(`SELECT * FROM users WHERE lower(username) = lower(?)`);
const updateUserProfileIdentityByPublicId = db.prepare(`
  UPDATE users
  SET username = ?, display_name = ?, updated_at = datetime('now')
  WHERE public_id = ?
`);

const insertProfile = db.prepare(`
  INSERT INTO profiles (
    public_id, user_public_id, username, canonical_username, display_name,
    profile_photo_url, bio, status_text, discoverability, wallet_visibility,
    last_seen_visibility
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const findProfileByPublicId = db.prepare(`SELECT * FROM profiles WHERE public_id = ?`);
const findProfileByUserPublicId = db.prepare(`SELECT * FROM profiles WHERE user_public_id = ?`);
const findProfileByCanonicalUsername = db.prepare(`SELECT * FROM profiles WHERE canonical_username = ?`);
const updateProfileByPublicId = db.prepare(`
  UPDATE profiles
  SET username = ?, canonical_username = ?, display_name = ?, profile_photo_url = ?, bio = ?, status_text = ?,
      discoverability = ?, wallet_visibility = ?, last_seen_visibility = ?, updated_at = datetime('now')
  WHERE public_id = ?
`);

const insertContactRequest = db.prepare(`
  INSERT INTO contact_requests (
    sender_user_public_id,
    recipient_user_public_id,
    status
  ) VALUES (?, ?, ?)
`);
const findContactRequestById = db.prepare(`SELECT * FROM contact_requests WHERE id = ?`);
const findPendingContactRequestBetweenUsers = db.prepare(`
  SELECT * FROM contact_requests
  WHERE status = 'pending'
    AND (
      (sender_user_public_id = ? AND recipient_user_public_id = ?)
      OR
      (sender_user_public_id = ? AND recipient_user_public_id = ?)
    )
  ORDER BY id DESC
  LIMIT 1
`);
const listIncomingContactRequestsByUserId = db.prepare(`
  SELECT * FROM contact_requests
  WHERE recipient_user_public_id = ?
  ORDER BY created_at DESC, id DESC
`);
const listOutgoingContactRequestsByUserId = db.prepare(`
  SELECT * FROM contact_requests
  WHERE sender_user_public_id = ?
  ORDER BY created_at DESC, id DESC
`);
const updateContactRequestStatusById = db.prepare(`
  UPDATE contact_requests
  SET status = ?, responded_at = ?
  WHERE id = ?
`);
const findContactByOwnerAndUser = db.prepare(`
  SELECT * FROM contacts
  WHERE owner_user_public_id = ? AND contact_user_public_id = ?
  ORDER BY id DESC
  LIMIT 1
`);
const listActiveContactsByOwnerUserId = db.prepare(`
  SELECT * FROM contacts
  WHERE owner_user_public_id = ? AND status = 'active'
  ORDER BY favourite DESC, updated_at DESC, id DESC
`);
const insertContact = db.prepare(`
  INSERT INTO contacts (
    owner_user_public_id,
    contact_user_public_id,
    nickname,
    status,
    favourite,
    muted,
    blocked
  ) VALUES (?, ?, ?, ?, ?, ?, ?)
`);
const updateContactById = db.prepare(`
  UPDATE contacts
  SET nickname = ?, status = ?, favourite = ?, muted = ?, blocked = ?, updated_at = datetime('now')
  WHERE id = ?
`);
const findExistingActiveContactByPair = db.prepare(`
  SELECT * FROM contacts
  WHERE status = 'active'
    AND (
      (owner_user_public_id = ? AND contact_user_public_id = ?)
      OR
      (owner_user_public_id = ? AND contact_user_public_id = ?)
    )
  LIMIT 1
`);
const listBlockedUsersByBlockerUserId = db.prepare(`
  SELECT * FROM blocked_users
  WHERE blocker_user_public_id = ?
  ORDER BY updated_at DESC, id DESC
`);
const findBlockedUserByPair = db.prepare(`
  SELECT * FROM blocked_users
  WHERE blocker_user_public_id = ? AND blocked_user_public_id = ?
  LIMIT 1
`);
const findAnyBlockBetweenUsers = db.prepare(`
  SELECT * FROM blocked_users
  WHERE (blocker_user_public_id = ? AND blocked_user_public_id = ?)
     OR (blocker_user_public_id = ? AND blocked_user_public_id = ?)
  ORDER BY id DESC
  LIMIT 1
`);
const insertBlockedUser = db.prepare(`
  INSERT INTO blocked_users (
    public_id,
    blocker_user_public_id,
    blocked_user_public_id,
    reason
  ) VALUES (?, ?, ?, ?)
`);
const deleteBlockedUserById = db.prepare(`DELETE FROM blocked_users WHERE id = ?`);
const updateContactBlockedByOwnerAndUser = db.prepare(`
  UPDATE contacts
  SET blocked = ?, updated_at = datetime('now')
  WHERE owner_user_public_id = ? AND contact_user_public_id = ?
`);

const insertGroup = db.prepare(`
  INSERT INTO groups (
    public_id,
    conversation_public_id,
    name,
    description,
    avatar_url,
    group_type,
    privacy,
    created_by_user_public_id
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const findGroupByPublicId = db.prepare(`SELECT * FROM groups WHERE public_id = ?`);
const listGroups = db.prepare(`SELECT * FROM groups ORDER BY id ASC`);
const updateGroupConversationPublicId = db.prepare(`
  UPDATE groups
  SET conversation_public_id = ?, updated_at = datetime('now')
  WHERE public_id = ?
`);
const updateGroupOwnerByPublicId = db.prepare(`
  UPDATE groups
  SET created_by_user_public_id = ?, updated_at = datetime('now')
  WHERE public_id = ?
`);
const listGroupsByMemberUserPublicId = db.prepare(`
  SELECT g.*
  FROM groups g
  INNER JOIN group_members gm ON gm.group_public_id = g.public_id
  WHERE gm.user_public_id = ? AND gm.status = 'active'
  ORDER BY g.updated_at DESC, g.id DESC
`);
const touchGroupByPublicId = db.prepare(`UPDATE groups SET updated_at = datetime('now') WHERE public_id = ?`);

const insertGroupMember = db.prepare(`
  INSERT INTO group_members (
    public_id,
    group_public_id,
    user_public_id,
    role,
    status
  ) VALUES (?, ?, ?, ?, ?)
`);
const findGroupMemberByGroupAndUser = db.prepare(`
  SELECT * FROM group_members
  WHERE group_public_id = ? AND user_public_id = ?
  LIMIT 1
`);
const listGroupMembersByGroupPublicId = db.prepare(`
  SELECT * FROM group_members
  WHERE group_public_id = ?
  ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'moderator' THEN 2 ELSE 3 END, joined_at ASC, id ASC
`);
const countActiveGroupOwners = db.prepare(`
  SELECT COUNT(*) AS count
  FROM group_members
  WHERE group_public_id = ? AND status = 'active' AND role = 'owner'
`);
const updateGroupMemberByPublicId = db.prepare(`
  UPDATE group_members
  SET role = ?, status = ?, joined_at = ?, left_at = ?
  WHERE public_id = ?
`);

const insertGroupInvite = db.prepare(`
  INSERT INTO group_invites (
    public_id,
    group_public_id,
    inviter_user_public_id,
    invitee_user_public_id,
    status
  ) VALUES (?, ?, ?, ?, ?)
`);
const findGroupInviteById = db.prepare(`SELECT * FROM group_invites WHERE id = ?`);
const findPendingGroupInviteByGroupAndInvitee = db.prepare(`
  SELECT * FROM group_invites
  WHERE group_public_id = ? AND invitee_user_public_id = ? AND status = 'pending'
  ORDER BY id DESC
  LIMIT 1
`);
const listGroupInvitesByGroupPublicId = db.prepare(`
  SELECT * FROM group_invites
  WHERE group_public_id = ?
  ORDER BY created_at DESC, id DESC
`);
const listIncomingGroupInvitesByUserPublicId = db.prepare(`
  SELECT * FROM group_invites
  WHERE invitee_user_public_id = ?
  ORDER BY created_at DESC, id DESC
`);
const updateGroupInviteStatusById = db.prepare(`
  UPDATE group_invites
  SET status = ?, responded_at = ?
  WHERE id = ?
`);

const insertAuthSession = db.prepare(`
  INSERT INTO auth_sessions (public_id, user_public_id, device_public_id, refresh_token_hash, status, expires_at)
  VALUES (?, ?, ?, ?, ?, ?)
`);
const findAuthSessionByRefreshTokenHash = db.prepare(`SELECT * FROM auth_sessions WHERE refresh_token_hash = ?`);
const findAuthSessionByPublicId = db.prepare(`SELECT * FROM auth_sessions WHERE public_id = ?`);
const revokeAuthSessionByPublicId = db.prepare(`
  UPDATE auth_sessions
  SET status = 'revoked', revoked_at = datetime('now')
  WHERE public_id = ?
`);
const revokeAuthSessionByRefreshTokenHash = db.prepare(`
  UPDATE auth_sessions
  SET status = 'revoked', revoked_at = datetime('now')
  WHERE refresh_token_hash = ?
`);

const insertDevice = db.prepare(`
  INSERT INTO devices (
    public_id, user_id, device_label, device_type, platform,
    public_identity_key, public_signing_key, public_encryption_key,
    key_version, trust_status
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const findDeviceByPublicId = db.prepare(`SELECT * FROM devices WHERE public_id = ?`);
const listDevicesByUserId = db.prepare(`SELECT * FROM devices WHERE user_id = ? ORDER BY updated_at DESC, id DESC`);
const revokeDeviceByPublicId = db.prepare(`
  UPDATE devices
  SET trust_status = 'revoked', revoked_at = datetime('now'), updated_at = datetime('now')
  WHERE public_id = ?
`);

const insertConversation = db.prepare(`
  INSERT INTO conversations (public_id, type, title, created_by_user_id)
  VALUES (?, ?, ?, ?)
`);
const findConversationByPublicId = db.prepare(`SELECT * FROM conversations WHERE public_id = ?`);
const findGroupByConversationPublicId = db.prepare(`SELECT * FROM groups WHERE conversation_public_id = ?`);
const listConversationsByUserId = db.prepare(`
  SELECT c.*
  FROM conversations c
  INNER JOIN conversation_members cm ON cm.conversation_public_id = c.public_id
  WHERE cm.user_id = ?
  GROUP BY c.public_id
  ORDER BY c.updated_at DESC, c.id DESC
`);
const touchConversation = db.prepare(`UPDATE conversations SET updated_at = datetime('now') WHERE public_id = ?`);

const insertConversationMember = db.prepare(`
  INSERT INTO conversation_members (public_id, conversation_public_id, user_id, device_public_id, role, status)
  VALUES (?, ?, ?, ?, ?, ?)
`);
const findConversationMemberLatest = db.prepare(`
  SELECT * FROM conversation_members
  WHERE conversation_public_id = ? AND user_id = ? AND device_public_id = ?
  ORDER BY id DESC
  LIMIT 1
`);
const listConversationMembersByConversationAndUser = db.prepare(`
  SELECT * FROM conversation_members
  WHERE conversation_public_id = ? AND user_id = ?
  ORDER BY id ASC
`);
const updateConversationMemberState = db.prepare(`
  UPDATE conversation_members
  SET role = ?, status = ?, joined_at = datetime('now'), left_at = NULL
  WHERE public_id = ?
`);
const updateConversationMemberLifecycle = db.prepare(`
  UPDATE conversation_members
  SET role = ?, status = ?, joined_at = ?, left_at = ?
  WHERE public_id = ?
`);
const removeConversationMember = db.prepare(`
  UPDATE conversation_members
  SET status = 'removed', left_at = datetime('now')
  WHERE public_id = ?
`);
const listConversationMembers = db.prepare(`
  SELECT * FROM conversation_members
  WHERE conversation_public_id = ?
  ORDER BY id ASC
`);
const findConversationUserState = db.prepare(`
  SELECT * FROM conversation_user_state
  WHERE conversation_public_id = ? AND user_public_id = ?
  LIMIT 1
`);
const insertConversationUserState = db.prepare(`
  INSERT INTO conversation_user_state (
    conversation_public_id,
    user_public_id,
    is_pinned,
    is_muted,
    is_archived,
    last_read_message_public_id,
    last_read_at
  ) VALUES (?, ?, 0, 0, 0, NULL, NULL)
  ON CONFLICT(conversation_public_id, user_public_id) DO NOTHING
`);
const updateConversationUserStateFlags = db.prepare(`
  UPDATE conversation_user_state
  SET is_pinned = ?, is_muted = ?, is_archived = ?, updated_at = datetime('now')
  WHERE conversation_public_id = ? AND user_public_id = ?
`);
const updateConversationUserStateRead = db.prepare(`
  UPDATE conversation_user_state
  SET last_read_message_public_id = ?, last_read_at = ?, updated_at = datetime('now')
  WHERE conversation_public_id = ? AND user_public_id = ?
`);
const findActiveConversationMember = db.prepare(`
  SELECT * FROM conversation_members
  WHERE conversation_public_id = ? AND user_id = ? AND device_public_id = ? AND status = 'active'
  ORDER BY id DESC
  LIMIT 1
`);

const insertSecureSession = db.prepare(`
  INSERT INTO secure_sessions (
    public_id, conversation_id, conversation_public_id, sender_user_id, recipient_user_id,
    sender_device_public_id, recipient_device_public_id,
    session_mode, session_version, algorithm_suite, key_agreement_mode,
    status, rotation_parent_session_public_id, established_by_device_public_id,
    establishment_method, rotation_interval_hours, rotation_message_limit, rotation_reason, health_state,
    message_count, sent_message_count, decrypted_message_count, last_used_at, rotation_due_at,
    rotated_at, rotated_from_session_public_id, rotated_to_session_public_id, revoked_reason, expires_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const findSecureSessionByPublicId = db.prepare(`SELECT * FROM secure_sessions WHERE public_id = ?`);
const listSecureSessionsByConversation = db.prepare(`
  SELECT * FROM secure_sessions
  WHERE conversation_public_id = ?
  ORDER BY updated_at DESC, id DESC
`);
const expireSecureSessionIfNeeded = db.prepare(`
  UPDATE secure_sessions
  SET status = 'expired', health_state = 'expired', updated_at = datetime('now')
  WHERE public_id = ? AND status = 'active' AND expires_at IS NOT NULL AND datetime(expires_at) <= datetime('now')
`);
const revokeSecureSession = db.prepare(`
  UPDATE secure_sessions
  SET status = 'revoked', revoked_reason = ?, health_state = CASE WHEN lower(?) LIKE '%compromis%' THEN 'compromised' ELSE COALESCE(health_state, 'compromised') END, updated_at = datetime('now')
  WHERE public_id = ?
`);
const markSecureSessionRotated = db.prepare(`
  UPDATE secure_sessions
  SET status = 'rotated', health_state = 'rotated', rotated_to_session_public_id = ?, revoked_reason = ?, rotation_reason = ?, rotated_at = datetime('now'), updated_at = datetime('now')
  WHERE public_id = ?
`);
const updateSecureSessionLifecycleByPublicId = db.prepare(`
  UPDATE secure_sessions
  SET health_state = ?,
      message_count = ?,
      sent_message_count = ?,
      decrypted_message_count = ?,
      last_used_at = ?,
      rotation_due_at = ?,
      updated_at = datetime('now')
  WHERE public_id = ?
`);

const insertSecureGroupSession = db.prepare(`
  INSERT INTO secure_group_sessions (
    public_id, group_id, conversation_public_id, session_version, status,
    algorithm_suite, key_agreement_mode, created_by_user_public_id,
    rotated_at, revoked_at, rotation_reason
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const findSecureGroupSessionByPublicId = db.prepare(`SELECT * FROM secure_group_sessions WHERE public_id = ?`);
const listSecureGroupSessionsByGroupId = db.prepare(`
  SELECT * FROM secure_group_sessions
  WHERE group_id = ?
  ORDER BY session_version DESC, created_at DESC, id DESC
`);
const findLatestActiveSecureGroupSessionByGroupId = db.prepare(`
  SELECT * FROM secure_group_sessions
  WHERE group_id = ? AND status = 'active'
  ORDER BY session_version DESC, created_at DESC, id DESC
  LIMIT 1
`);
const markSecureGroupSessionRotated = db.prepare(`
  UPDATE secure_group_sessions
  SET status = 'rotated', rotated_at = datetime('now'), rotation_reason = ?
  WHERE public_id = ?
`);
const revokeSecureGroupSession = db.prepare(`
  UPDATE secure_group_sessions
  SET status = 'revoked', revoked_at = datetime('now'), rotation_reason = ?
  WHERE public_id = ?
`);

const insertSecureGroupSessionMember = db.prepare(`
  INSERT INTO secure_group_session_members (
    session_public_id, group_id, user_public_id, device_public_id,
    membership_status, envelope_status, revoked_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?)
`);
const listSecureGroupSessionMembersBySessionPublicId = db.prepare(`
  SELECT * FROM secure_group_session_members
  WHERE session_public_id = ?
  ORDER BY id ASC
`);
const listSecureGroupSessionMembersBySessionAndUser = db.prepare(`
  SELECT * FROM secure_group_session_members
  WHERE session_public_id = ? AND user_public_id = ?
  ORDER BY id ASC
`);
const revokeSecureGroupSessionMembersBySessionPublicId = db.prepare(`
  UPDATE secure_group_session_members
  SET envelope_status = 'revoked', revoked_at = datetime('now')
  WHERE session_public_id = ?
`);

const insertSecureGroupEnvelope = db.prepare(`
  INSERT INTO secure_group_envelopes (
    public_id, session_public_id, message_public_id,
    recipient_user_public_id, recipient_device_public_id,
    envelope_type, envelope_status, algorithm_suite
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const listSecureGroupEnvelopesBySessionPublicId = db.prepare(`
  SELECT * FROM secure_group_envelopes
  WHERE session_public_id = ?
  ORDER BY id ASC
`);
const revokeSecureGroupEnvelopesBySessionPublicId = db.prepare(`
  UPDATE secure_group_envelopes
  SET envelope_status = 'revoked'
  WHERE session_public_id = ?
`);

const insertMessage = db.prepare(`
  INSERT INTO messages (
    public_id, conversation_id, conversation_public_id,
    sender, sender_device_public_id, recipient, recipient_device_public_id,
    body, message_type, encryption_mode, metadata_json,
    ciphertext, tx_hash, message_salt, nonce, auth_tag, algorithm,
    secure_mode, secure_session_public_id, secure_group_session_public_id, session_mode, session_version,
    algorithm_suite, key_agreement_mode, anchor_type, reply_to_message_public_id,
    expires_at, ttl_seconds, delete_after_decrypt, decrypted_at, deleted_at, deletion_reason
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const updateMessageEditByPublicId = db.prepare(`
  UPDATE messages
  SET body = ?, metadata_json = ?, edited_at = ?, edited_by_user_public_id = ?, edit_count = ?, deleted_for_everyone = 0, deleted_for_everyone_at = NULL, deleted_by_user_public_id = NULL
  WHERE public_id = ?
`);
const markMessageDeletedForEveryoneByPublicId = db.prepare(`
  UPDATE messages
  SET deleted_for_everyone = 1, deleted_for_everyone_at = ?, deleted_by_user_public_id = ?, body = ?, metadata_json = ?
  WHERE public_id = ?
`);
const insertMessageUserState = db.prepare(`
  INSERT INTO message_user_state (message_public_id, user_public_id, deleted_for_me, deleted_for_me_at)
  VALUES (?, ?, 0, NULL)
  ON CONFLICT(message_public_id, user_public_id) DO NOTHING
`);
const findMessageUserState = db.prepare(`
  SELECT * FROM message_user_state WHERE message_public_id = ? AND user_public_id = ?
`);
const updateMessageUserStateDeleteForMe = db.prepare(`
  UPDATE message_user_state
  SET deleted_for_me = ?, deleted_for_me_at = ?, updated_at = datetime('now')
  WHERE message_public_id = ? AND user_public_id = ?
`);
const listMessageUserStateByMessagePublicId = db.prepare(`
  SELECT * FROM message_user_state WHERE message_public_id = ?
`);
const upsertMessageReaction = db.prepare(`
  INSERT INTO message_reactions (message_public_id, user_public_id, reaction)
  VALUES (?, ?, ?)
  ON CONFLICT(message_public_id, user_public_id)
  DO UPDATE SET reaction = excluded.reaction, updated_at = datetime('now')
`);
const deleteMessageReaction = db.prepare(`
  DELETE FROM message_reactions WHERE message_public_id = ? AND user_public_id = ?
`);
const listMessageReactionsByMessagePublicId = db.prepare(`
  SELECT * FROM message_reactions WHERE message_public_id = ? ORDER BY created_at ASC, id ASC
`);
const findMessageReactionByMessageAndUser = db.prepare(`
  SELECT * FROM message_reactions WHERE message_public_id = ? AND user_public_id = ?
`);
const pollMessages = db.prepare(`
  SELECT m.* FROM messages AS m
  WHERE m.recipient IN (?, ?) AND m.id > ?
    AND NOT EXISTS (
      SELECT 1 FROM message_user_state AS state
      WHERE state.message_public_id = m.public_id
        AND state.user_public_id = ? AND state.deleted_for_me <> 0
    )
  ORDER BY m.id ASC
  LIMIT ?
`);
const listDirectMessagePage = db.prepare(`
  SELECT m.* FROM messages AS m
  WHERE m.conversation_public_id = ? AND m.id > ?
    AND ((m.sender = ? AND m.recipient = ?) OR (m.sender = ? AND m.recipient = ?))
    AND m.encryption_mode = 'plaintext' AND m.message_type = 'text' AND m.secure_mode IS NULL
    AND COALESCE(m.deleted_for_everyone, 0) = 0
    AND NOT EXISTS (
      SELECT 1 FROM message_user_state AS state
      WHERE state.message_public_id = m.public_id
        AND state.user_public_id = ? AND state.deleted_for_me <> 0
    )
  ORDER BY m.id ASC
  LIMIT ?
`);
const listMessagesByConversationPublicId = db.prepare(`
  SELECT * FROM messages
  WHERE conversation_public_id = ? AND id > ?
  ORDER BY id ASC
  LIMIT ?
`);
const listAllMessagesByConversationPublicId = db.prepare(`
  SELECT * FROM messages
  WHERE conversation_public_id = ?
  ORDER BY id ASC
`);
const findLatestMessageByConversationPublicId = db.prepare(`
  SELECT * FROM messages
  WHERE conversation_public_id = ?
  ORDER BY id DESC
  LIMIT 1
`);
const listSecureMessagesByConversationPublicId = db.prepare(`
  SELECT * FROM messages
  WHERE conversation_public_id = ? AND secure_mode = 'glowtalk_secure_group' AND id > ?
  ORDER BY id ASC
  LIMIT ?
`);
const findMessageByPublicId = db.prepare(`SELECT * FROM messages WHERE public_id = ?`);
const markSecureMessageDecryptedByPublicId = db.prepare(`
  UPDATE messages
  SET decrypted_at = COALESCE(decrypted_at, datetime('now'))
  WHERE public_id = ? AND secure_mode IS NOT NULL
`);
const markSecureMessageDeletedByPublicId = db.prepare(`
  UPDATE messages
  SET decrypted_at = COALESCE(decrypted_at, datetime('now')),
      deleted_at = COALESCE(deleted_at, datetime('now')),
      deletion_reason = COALESCE(deletion_reason, ?)
  WHERE public_id = ? AND secure_mode IS NOT NULL
`);
const markSecureMessageExpiredByPublicId = db.prepare(`
  UPDATE messages
  SET deleted_at = COALESCE(deleted_at, datetime('now')),
      deletion_reason = 'expired'
  WHERE public_id = ?
    AND secure_mode IS NOT NULL
    AND deleted_at IS NULL
    AND expires_at IS NOT NULL
    AND datetime(expires_at) <= datetime('now')
`);
const markExpiredSecureMessages = db.prepare(`
  UPDATE messages
  SET deleted_at = COALESCE(deleted_at, datetime('now')),
      deletion_reason = 'expired'
  WHERE secure_mode IS NOT NULL
    AND deleted_at IS NULL
    AND expires_at IS NOT NULL
    AND datetime(expires_at) <= datetime('now')
`);
const insertMessageAttachment = db.prepare(`
  INSERT INTO message_attachments (
    public_id, message_public_id, conversation_public_id, group_public_id,
    uploaded_by_user_public_id, attachment_type, file_name, mime_type,
    file_size_bytes, storage_status, storage_ref, thumbnail_ref, encryption_mode
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const listMessageAttachmentsByMessagePublicId = db.prepare(`
  SELECT * FROM message_attachments
  WHERE message_public_id = ?
  ORDER BY id ASC
`);
const listConversationAttachmentsByConversationPublicId = db.prepare(`
  SELECT * FROM message_attachments
  WHERE conversation_public_id = ?
  ORDER BY id DESC
  LIMIT ?
`);
const listConversationAttachmentsByConversationPublicIdAndType = db.prepare(`
  SELECT * FROM message_attachments
  WHERE conversation_public_id = ? AND attachment_type = ?
  ORDER BY id DESC
  LIMIT ?
`);
const findAttachmentByPublicId = db.prepare(`
  SELECT * FROM message_attachments
  WHERE public_id = ?
`);
const updateAttachmentStateByPublicId = db.prepare(`
  UPDATE message_attachments
  SET storage_status = ?, storage_ref = ?, thumbnail_ref = ?
  WHERE public_id = ?
`);
const insertAttachmentStateEvent = db.prepare(`
  INSERT INTO attachment_state_events (
    attachment_public_id, from_status, to_status, changed_by_user_public_id, failure_reason
  ) VALUES (?, ?, ?, ?, ?)
`);
const listAttachmentStateEventsByAttachmentPublicId = db.prepare(`
  SELECT * FROM attachment_state_events
  WHERE attachment_public_id = ?
  ORDER BY id ASC
`);

const insertAudit = db.prepare(`
  INSERT INTO audit_events (
    public_id, event_type, sender, recipient, amount, asset_code, transaction_hash,
    conversation_id, related_message_id, related_message_public_id, related_transaction_public_id,
    confirmation_state, payload_json
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const recentAudit = db.prepare(`SELECT * FROM audit_events ORDER BY id DESC LIMIT ?`);
const updateTransactionAuditLink = db.prepare(`
  UPDATE transactions
  SET related_audit_event_public_id = ?, related_message_public_id = COALESCE(?, related_message_public_id)
  WHERE public_id = ?
`);

const insertWallet = db.prepare(`
  INSERT INTO wallets (public_id, user_id, stellar_public_key, label, custody_model, network, last_known_balance, last_synced_at, sync_status, sync_error)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const updateWallet = db.prepare(`
  UPDATE wallets
  SET stellar_public_key = ?, label = ?, custody_model = ?, network = COALESCE(?, network)
  WHERE user_id = ?
`);
const updateWalletSyncByPublicId = db.prepare(`
  UPDATE wallets
  SET stellar_public_key = ?, network = ?, last_known_balance = ?, last_synced_at = ?, sync_status = ?, sync_error = ?
  WHERE public_id = ?
`);
const updateWalletSyncByUserId = db.prepare(`
  UPDATE wallets
  SET stellar_public_key = ?, network = ?, last_known_balance = ?, last_synced_at = ?, sync_status = ?, sync_error = ?
  WHERE user_id = ?
`);
const getWalletByUserId = db.prepare(`SELECT * FROM wallets WHERE user_id = ?`);
const getWalletByPublicId = db.prepare(`SELECT * FROM wallets WHERE public_id = ?`);

const insertTransaction = db.prepare(`
  INSERT INTO transactions (
    public_id, tx_hash, stellar_operation_id, from_wallet, to_wallet, amount, asset_code, memo,
    status, related_message_public_id, related_audit_event_public_id, confirmed_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const findTransactionByPublicId = db.prepare(`SELECT * FROM transactions WHERE public_id = ?`);
const findTransactionByTxHash = db.prepare(`SELECT * FROM transactions WHERE tx_hash = ?`);
const findTransactionByOperationId = db.prepare(`SELECT * FROM transactions WHERE stellar_operation_id = ?`);
const updateTransactionByPublicId = db.prepare(`
  UPDATE transactions
  SET tx_hash = ?, stellar_operation_id = ?, from_wallet = ?, to_wallet = ?, amount = ?, asset_code = ?, memo = ?, status = ?, related_message_public_id = COALESCE(?, related_message_public_id), related_audit_event_public_id = COALESCE(?, related_audit_event_public_id), confirmed_at = ?
  WHERE public_id = ?
`);
const listTransactions = db.prepare(`SELECT * FROM transactions ORDER BY id DESC LIMIT ?`);

const insertPaymentIntent = db.prepare(`
  INSERT INTO payment_intents (
    public_id, sender_user_id, recipient_user_id,
    sender_wallet_public_key, recipient_wallet_public_key,
    amount, asset_code, memo, status, tx_hash,
    related_conversation_public_id, related_message_public_id
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const findPaymentIntentByPublicId = db.prepare(`SELECT * FROM payment_intents WHERE public_id = ?`);
const listPaymentIntentsByUserId = db.prepare(`
  SELECT * FROM payment_intents
  WHERE sender_user_id = ? OR recipient_user_id = ?
  ORDER BY created_at DESC, id DESC
`);
const cancelPaymentIntentByPublicId = db.prepare(`
  UPDATE payment_intents
  SET status = 'cancelled', cancelled_at = datetime('now')
  WHERE public_id = ?
`);
const updatePaymentIntentStatusByPublicId = db.prepare(`
  UPDATE payment_intents
  SET
    status = ?,
    tx_hash = COALESCE(?, tx_hash),
    submitted_at = COALESCE(?, submitted_at),
    confirmed_at = COALESCE(?, confirmed_at),
    failure_reason = ?,
    cancelled_at = CASE WHEN ? = 'cancelled' THEN COALESCE(cancelled_at, datetime('now')) ELSE cancelled_at END
  WHERE public_id = ?
`);

const insertSecureMessageFeeEvent = db.prepare(`
  INSERT INTO secure_message_fee_events (
    public_id, message_public_id, secure_session_public_id, conversation_public_id,
    payer_user_id, payer_role, fee_type, amount_usd, asset_code, xlm_equivalent_estimate,
    treasury_wallet, payment_intent_public_id, tx_hash, status, paid_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const findSecureMessageFeeEventByPublicId = db.prepare(`SELECT * FROM secure_message_fee_events WHERE public_id = ?`);
const listSecureMessageFeeEventsByMessagePublicId = db.prepare(`
  SELECT * FROM secure_message_fee_events
  WHERE message_public_id = ?
  ORDER BY created_at DESC, id DESC
`);
const listSecureMessageFeeEvents = db.prepare(`
  SELECT * FROM secure_message_fee_events
  ORDER BY created_at DESC, id DESC
  LIMIT ?
`);
const findSecureUnlockFeeEventForMessageAndPayer = db.prepare(`
  SELECT * FROM secure_message_fee_events
  WHERE message_public_id = ? AND payer_user_id = ? AND fee_type = 'secure_unlock_fee'
  ORDER BY id DESC
  LIMIT 1
`);
const listSecureMessageFeeEventsByUserId = db.prepare(`
  SELECT * FROM secure_message_fee_events
  WHERE payer_user_id = ?
  ORDER BY created_at DESC, id DESC
  LIMIT ?
`);

const insertSecureSubscription = db.prepare(`
  INSERT INTO secure_subscriptions (
    public_id, user_id, plan_code, status, intro_price_usd, intro_months, standard_price_usd,
    current_period_start, current_period_end, last_fee_event_public_id
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const findSecureSubscriptionByUserId = db.prepare(`
  SELECT * FROM secure_subscriptions
  WHERE user_id = ?
  ORDER BY id DESC
  LIMIT 1
`);
const updateSecureSubscriptionByPublicId = db.prepare(`
  UPDATE secure_subscriptions
  SET plan_code = ?, status = ?, intro_price_usd = ?, intro_months = ?, standard_price_usd = ?,
      current_period_start = ?, current_period_end = ?, last_fee_event_public_id = ?, updated_at = datetime('now')
  WHERE public_id = ?
`);
const insertSecurityNotification = db.prepare(`
  INSERT INTO security_notifications (
    public_id, event_type, group_public_id, session_public_id,
    drift_reasons_json, recommended_action, acknowledged_at,
    acknowledged_by, triage_status, triage_notes, severity
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const findOpenSecurityNotificationBySessionAndEventType = db.prepare(`
  SELECT * FROM security_notifications
  WHERE session_public_id = ? AND event_type = ?
    AND COALESCE(triage_status, CASE WHEN acknowledged_at IS NULL THEN 'new' ELSE 'acknowledged' END) != 'resolved'
  ORDER BY id DESC
  LIMIT 1
`);
const findSecurityNotificationByPublicId = db.prepare(`
  SELECT * FROM security_notifications
  WHERE public_id = ?
  LIMIT 1
`);
const findSecurityNotificationById = db.prepare(`
  SELECT * FROM security_notifications
  WHERE id = ?
  LIMIT 1
`);
const listSecurityNotificationsByGroupPublicId = db.prepare(`
  SELECT * FROM security_notifications
  WHERE group_public_id = ?
  ORDER BY created_at DESC, id DESC
`);
const listRecentSecurityNotifications = db.prepare(`
  SELECT * FROM security_notifications
  ORDER BY created_at DESC, id DESC
  LIMIT ?
`);
const updateSecurityNotificationWorkflow = db.prepare(`
  UPDATE security_notifications
  SET acknowledged_at = ?, acknowledged_by = ?, triage_status = ?, triage_notes = ?, severity = ?
  WHERE public_id = ?
`);
const insertSecurityNotificationAudit = db.prepare(`
  INSERT INTO security_notification_audit (
    public_id, notification_public_id, action_type, actor_user_public_id,
    from_triage_status, to_triage_status, from_severity, to_severity, notes
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const listSecurityNotificationAuditByNotificationPublicId = db.prepare(`
  SELECT * FROM security_notification_audit
  WHERE notification_public_id = ?
  ORDER BY created_at ASC, id ASC
`);

function getUserByEmailOrUsername(value) {
  return normalizeUserRow(findUserByEmail.get(value) || findUserByUsername.get(value));
}

function getAvailableLegacyProfileUsername(user) {
  const fallbacks = [
    user.username,
    `user_${String(user.publicId || '').replace(/-/g, '').slice(0, 12)}`,
    `user_${String(user.id || '').slice(0, 12)}`
  ];

  for (const candidate of fallbacks) {
    const validation = validateProfileUsername(candidate);
    if (!validation.ok) continue;
    const existing = normalizeProfileRow(findProfileByCanonicalUsername.get(validation.canonicalUsername));
    if (!existing || existing.userPublicId === user.publicId) return validation.username;
  }

  for (let i = 1; i <= 9999; i += 1) {
    const candidate = `user_${String(user.publicId || '').replace(/-/g, '').slice(0, 8)}_${i}`;
    const validation = validateProfileUsername(candidate);
    if (!validation.ok) continue;
    const existing = normalizeProfileRow(findProfileByCanonicalUsername.get(validation.canonicalUsername));
    if (!existing || existing.userPublicId === user.publicId) return validation.username;
  }

  throw new Error('Unable to derive a valid legacy profile username');
}

function createProfileForUser(user, { allowLegacyFallback = false } = {}) {
  const existing = normalizeProfileRow(findProfileByUserPublicId.get(user.publicId));
  if (existing) return existing;

  let username = user.username;
  let validation = validateProfileUsername(username);
  if (!validation.ok) {
    if (!allowLegacyFallback) throw new Error(validation.error);
    username = getAvailableLegacyProfileUsername(user);
    validation = validateProfileUsername(username);
  }

  const conflictingProfile = normalizeProfileRow(findProfileByCanonicalUsername.get(validation.canonicalUsername));
  if (conflictingProfile && conflictingProfile.userPublicId !== user.publicId) {
    if (!allowLegacyFallback) throw new Error('Username already registered');
    username = getAvailableLegacyProfileUsername(user);
    validation = validateProfileUsername(username);
  }

  const publicId = uuidv4();
  insertProfile.run(
    publicId,
    user.publicId,
    validation.username,
    validation.canonicalUsername,
    user.displayName || validation.username,
    null,
    null,
    null,
    'public',
    'hidden',
    'contacts'
  );

  if (validation.username !== user.username || (user.displayName || null) !== (user.displayName || validation.username)) {
    updateUserProfileIdentityByPublicId.run(validation.username, user.displayName || validation.username, user.publicId);
  }

  return normalizeProfileRow(findProfileByPublicId.get(publicId));
}

function ensureProfileForUserPublicId(userPublicId, { allowLegacyFallback = false } = {}) {
  const existing = normalizeProfileRow(findProfileByUserPublicId.get(userPublicId));
  if (existing) return existing;
  const user = normalizeUserRow(findUserByPublicId.get(userPublicId));
  if (!user) return null;
  return createProfileForUser(user, { allowLegacyFallback });
}

function resolveUserByProfileReference({ recipientUserPublicId, recipientUsername }) {
  if (recipientUserPublicId) {
    const user = normalizeUserRow(findUserByPublicId.get(recipientUserPublicId));
    if (!user) return null;
    return { user, profile: ensureProfileForUserPublicId(user.publicId, { allowLegacyFallback: true }) };
  }

  const usernameValidation = validateProfileUsername(recipientUsername);
  if (!usernameValidation.ok) throw new Error(usernameValidation.error);

  const profile = normalizeProfileRow(findProfileByCanonicalUsername.get(usernameValidation.canonicalUsername));
  if (profile) {
    const user = normalizeUserRow(findUserByPublicId.get(profile.userPublicId));
    if (!user) return null;
    return { user, profile };
  }

  const user = normalizeUserRow(findUserByUsername.get(usernameValidation.username));
  if (!user) return null;
  return { user, profile: ensureProfileForUserPublicId(user.publicId, { allowLegacyFallback: true }) };
}

function toContactRequestView(contactRequest, viewerUserPublicId) {
  if (!contactRequest) return null;
  const isIncoming = viewerUserPublicId === contactRequest.recipientUserPublicId;
  const counterpartyUserPublicId = isIncoming ? contactRequest.senderUserPublicId : contactRequest.recipientUserPublicId;
  const counterpartyProfile = ensureProfileForUserPublicId(counterpartyUserPublicId, { allowLegacyFallback: true });
  return {
    id: contactRequest.id,
    senderUserPublicId: contactRequest.senderUserPublicId,
    recipientUserPublicId: contactRequest.recipientUserPublicId,
    status: contactRequest.status,
    createdAt: contactRequest.createdAt,
    respondedAt: contactRequest.respondedAt,
    direction: isIncoming ? 'incoming' : 'outgoing',
    counterpartyUserPublicId,
    counterpartyProfile: counterpartyProfile ? toPublicProfile(counterpartyProfile) : null
  };
}

function toContactView(contact) {
  if (!contact) return null;
  const profile = ensureProfileForUserPublicId(contact.contactUserPublicId, { allowLegacyFallback: true });
  return {
    id: contact.id,
    ownerUserPublicId: contact.ownerUserPublicId,
    contactUserPublicId: contact.contactUserPublicId,
    nickname: contact.nickname,
    status: contact.status,
    favourite: contact.favourite,
    muted: contact.muted,
    blocked: contact.blocked,
    createdAt: contact.createdAt,
    updatedAt: contact.updatedAt,
    profile: profile ? toPublicProfile(profile) : null
  };
}

function toBlockedUserView(blockRow) {
  if (!blockRow) return null;
  const profile = ensureProfileForUserPublicId(blockRow.blockedUserPublicId, { allowLegacyFallback: true });
  return {
    id: blockRow.id,
    publicId: blockRow.publicId,
    blockerUserPublicId: blockRow.blockerUserPublicId,
    blockedUserPublicId: blockRow.blockedUserPublicId,
    reason: blockRow.reason || null,
    createdAt: blockRow.createdAt,
    updatedAt: blockRow.updatedAt,
    profile: profile ? toPublicProfile(profile) : null
  };
}

function toGroupMemberView(member) {
  if (!member) return null;
  const profile = ensureProfileForUserPublicId(member.userPublicId, { allowLegacyFallback: true });
  return {
    publicId: member.publicId,
    groupPublicId: member.groupPublicId,
    userPublicId: member.userPublicId,
    role: member.role,
    status: member.status,
    joinedAt: member.joinedAt,
    leftAt: member.leftAt,
    profile: profile ? toPublicProfile(profile) : null
  };
}

function getGroupMembers(groupPublicId, { status } = {}) {
  const members = listGroupMembersByGroupPublicId.all(groupPublicId).map(normalizeGroupMemberRow);
  return status ? members.filter((member) => member.status === status) : members;
}

function toConversationProjectionRole(groupRole) {
  return groupRole === 'owner' ? 'owner' : groupRole === 'admin' ? 'admin' : 'member';
}

function toGroupConversationProjectionDevicePublicId(groupPublicId, userPublicId) {
  return `group-member:${groupPublicId}:${userPublicId}`;
}

function isGroupConversationProjectionDevicePublicId(groupPublicId, devicePublicId) {
  return typeof devicePublicId === 'string' && devicePublicId.startsWith(`group-member:${groupPublicId}:`);
}

function getConversationMembersByUser(conversationPublicId, userPublicId) {
  return listConversationMembersByConversationAndUser.all(conversationPublicId, userPublicId).map(normalizeConversationMemberRow);
}

function getActiveConversationMembers(conversationPublicId) {
  return listConversationMembers.all(conversationPublicId)
    .map(normalizeConversationMemberRow)
    .filter((member) => member?.status === 'active');
}

function getUniqueConversationUsers(conversationPublicId, { activeOnly = true } = {}) {
  const members = listConversationMembers.all(conversationPublicId).map(normalizeConversationMemberRow);
  const chosen = new Map();
  for (const member of members) {
    if (!member) continue;
    if (activeOnly && member.status !== 'active') continue;
    const existing = chosen.get(member.userId);
    if (!existing || (existing.status !== 'active' && member.status === 'active') || member.id > existing.id) {
      chosen.set(member.userId, member);
    }
  }
  return Array.from(chosen.values());
}

function getActiveConversationMembership(conversationPublicId, userPublicId) {
  return getConversationMembersByUser(conversationPublicId, userPublicId).find((member) => member.status === 'active') || null;
}

function ensureConversationUserState(conversationPublicId, userPublicId) {
  insertConversationUserState.run(conversationPublicId, userPublicId);
  return normalizeConversationUserStateRow(findConversationUserState.get(conversationPublicId, userPublicId));
}

function ensureMessageUserState(messagePublicId, userPublicId) {
  insertMessageUserState.run(messagePublicId, userPublicId);
  return normalizeMessageUserStateRow(findMessageUserState.get(messagePublicId, userPublicId));
}

function isVisibleMessageForUser(message, userPublicId) {
  if (!message || !userPublicId) return Boolean(message);
  return !isMessageDeletedForUser(message.publicId || message.public_id, userPublicId);
}

function toMessageReadView(messageOrRow, viewerUserPublicId) {
  const message = messageOrRow?.publicId ? messageOrRow : normalizeMessageRow(messageOrRow);
  if (!message) return null;
  const ownState = viewerUserPublicId ? ensureMessageUserState(message.publicId, viewerUserPublicId) : null;
  const reply = getMessageReplyPreview(message, viewerUserPublicId);
  return {
    ...message,
    ownState: ownState ? {
      deletedForMe: ownState.deletedForMe,
      deletedForMeAt: ownState.deletedForMeAt
    } : null,
    reply,
    replyToMessagePublicId: message.replyToMessagePublicId || null,
    replyPreview: reply.replyPreview,
    replySenderUserPublicId: reply.replySenderUserPublicId,
    previewBody: message.deletedForEveryone
      ? MESSAGE_DELETED_PREVIEW
      : (message.secureMode === 'glowtalk_secure_group'
        ? (message.lifecycleStatus && message.lifecycleStatus !== 'active' ? message.body : '[secure group message]')
        : (message.secureMode === 'glowtalk_secure'
          ? (message.lifecycleStatus && message.lifecycleStatus !== 'active' ? message.body : '[secure message]')
          : (typeof message.body === 'string' ? message.body : null)))
  };
}

function isSafeReactionValue(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 32) return false;
  return !/[\u0000-\u001F\u007F\r\n\t<>]/u.test(trimmed);
}

function canDeleteMessageForEveryone(access, userPublicId) {
  if (!access?.message) return false;
  if (access.message.sender === userPublicId) return true;
  if (!access.group) return false;
  return ['owner', 'admin', 'moderator'].includes(access.membership?.role);
}

function resolveReplyTarget(message, viewerUserPublicId) {
  if (!message?.replyToMessagePublicId) return null;
  const replied = findMessageByPublicId.get(message.replyToMessagePublicId);
  if (!replied) return null;
  return toMessageReadView(replied, viewerUserPublicId);
}

function buildConversationMessagePreview(message) {
  if (!message) return { lastMessageAt: null, lastMessagePreview: null, lastMessageType: null, lastSenderUserPublicId: null };
  if (message.deletedForEveryone) {
    return {
      lastMessageAt: message.created_at,
      lastMessagePreview: MESSAGE_DELETED_PREVIEW,
      lastMessageType: message.message_type,
      lastSenderUserPublicId: message.sender || null
    };
  }
  if (message.secureMode === 'glowtalk_secure_group') {
    return {
      lastMessageAt: message.created_at,
      lastMessagePreview: message.lifecycleStatus && message.lifecycleStatus !== 'active' ? message.body : '[secure group message]',
      lastMessageType: message.message_type,
      lastSenderUserPublicId: message.sender || null
    };
  }
  if (message.secureMode === 'glowtalk_secure') {
    return {
      lastMessageAt: message.created_at,
      lastMessagePreview: message.lifecycleStatus && message.lifecycleStatus !== 'active' ? message.body : '[secure message]',
      lastMessageType: message.message_type,
      lastSenderUserPublicId: message.sender || null
    };
  }
  const trimmedBody = typeof message.body === 'string' ? message.body.trim() : '';
  let attachmentPreview = null;
  if (Array.isArray(message.attachments) && message.attachments.length > 0) {
    const activeAttachment = message.attachments.find((attachment) => attachment && attachment.storageStatus !== 'deleted' && attachment.storageStatus !== 'failed');
    if (activeAttachment) {
      attachmentPreview = attachmentPreviewLabel(activeAttachment.attachmentType);
    } else {
      const failedAttachment = message.attachments.find((attachment) => attachment && attachment.storageStatus === 'failed');
      if (failedAttachment) attachmentPreview = '[file unavailable]';
    }
  }
  return {
    lastMessageAt: message.created_at,
    lastMessagePreview: trimmedBody || attachmentPreview || null,
    lastMessageType: message.message_type,
    lastSenderUserPublicId: message.sender || null
  };
}

function getMessageConversationAccess(messagePublicId, userPublicId) {
  const message = normalizeMessageRow(findMessageByPublicId.get(messagePublicId));
  if (!message) return { ok: false, status: 404, error: 'Message not found' };
  const access = assertConversationAccess(message.conversationPublicId, userPublicId);
  if (!access.ok) return access;
  return { ok: true, message, ...access };
}

function getAttachmentAccess(attachmentPublicId, userPublicId) {
  const attachment = normalizeMessageAttachmentRow(findAttachmentByPublicId.get(attachmentPublicId));
  if (!attachment) return { ok: false, status: 404, error: 'Attachment not found' };
  const access = assertConversationAccess(attachment.conversationPublicId, userPublicId);
  if (!access.ok) return access;
  return { ok: true, attachment, ...access };
}

function assertReplyTargetAccess(replyToMessagePublicId, conversationPublicId, userPublicId) {
  if (!replyToMessagePublicId) return { ok: true, replyToMessage: null };
  const access = getMessageConversationAccess(replyToMessagePublicId, userPublicId);
  if (!access.ok) return access;
  if (access.message.conversationPublicId !== conversationPublicId) {
    return { ok: false, status: 400, error: 'replyToMessagePublicId must belong to the same conversation' };
  }
  return { ok: true, replyToMessage: access.message };
}

function insertMessageAuditEvent(eventType, message, actorUserPublicId, payload = {}) {
  const publicId = uuidv4();
  insertAudit.run(
    publicId,
    eventType,
    actorUserPublicId || message?.sender || null,
    message?.recipient || null,
    null,
    null,
    message?.txHash || null,
    message?.conversationPublicId || null,
    Number(message?.id || 0) || null,
    message?.publicId || null,
    null,
    payload.confirmationState || null,
    JSON.stringify(payload)
  );
  return publicId;
}

function canUpdateAttachmentState(access, userPublicId) {
  if (!access?.attachment || !access?.conversation) return false;
  if (access.attachment.uploadedByUserPublicId === userPublicId) return true;
  if (access.group) return canManageGroupInvites(access.membership);
  return access.conversation.createdByUserId === userPublicId;
}

function toMessageAttachmentReadView(row) {
  const messageRow = findMessageByPublicId.get(row.message_public_id);
  return normalizeMessageAttachmentRow(row, { secureSafe: isSecureMessageRow(messageRow) });
}

function listConversationAttachmentsView(conversationPublicId, { type, limit = 100 } = {}) {
  const rows = type
    ? listConversationAttachmentsByConversationPublicIdAndType.all(conversationPublicId, type, limit)
    : listConversationAttachmentsByConversationPublicId.all(conversationPublicId, limit);
  return rows.map(toMessageAttachmentReadView);
}

function resolveLastReadMessageId(conversationPublicId, lastReadMessagePublicId) {
  if (!lastReadMessagePublicId) return 0;
  const message = normalizeMessageRow(findMessageByPublicId.get(lastReadMessagePublicId));
  if (!message || message.conversationPublicId !== conversationPublicId) return null;
  return Number(message.id || 0);
}

function countUnreadConversationMessages(conversationPublicId, userPublicId, state) {
  const messages = listAllMessagesByConversationPublicId.all(conversationPublicId).map(normalizeMessageRow);
  const lastReadMessageId = resolveLastReadMessageId(conversationPublicId, state?.lastReadMessagePublicId);
  if (lastReadMessageId === null) return 0;
  return messages.filter((message) => Number(message.id) > lastReadMessageId && message.sender !== userPublicId && isVisibleMessageForUser(message, userPublicId)).length;
}

function toConversationSafeMemberView(member) {
  if (!member) return null;
  const profile = ensureProfileForUserPublicId(member.userId, { allowLegacyFallback: true });
  return {
    userPublicId: member.userId,
    role: member.role,
    status: member.status,
    joinedAt: member.joinedAt,
    leftAt: member.leftAt,
    profile: profile ? toPublicProfile(profile) : null
  };
}

function toConversationGroupSummary(group, viewerUserPublicId) {
  if (!group) return null;
  const members = getGroupMembers(group.publicId, { status: 'active' });
  return {
    publicId: group.publicId,
    conversationPublicId: group.conversationPublicId,
    name: group.name,
    description: group.description,
    avatarUrl: group.avatarUrl,
    groupType: group.groupType,
    privacy: group.privacy,
    createdByUserPublicId: group.createdByUserPublicId,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
    memberCount: members.length,
    viewerMembership: viewerUserPublicId ? toGroupMemberView(members.find((member) => member.userPublicId === viewerUserPublicId) || null) : null
  };
}

function toConversationDirectSummary(conversationPublicId, viewerUserPublicId) {
  const activeUsers = getUniqueConversationUsers(conversationPublicId);
  const peers = activeUsers
    .filter((member) => member.userId !== viewerUserPublicId)
    .map(toConversationSafeMemberView);
  return {
    peer: peers[0] || null,
    peers
  };
}

function buildConversationUxState(conversationPublicId, userPublicId) {
  const state = ensureConversationUserState(conversationPublicId, userPublicId);
  const lastMessage = listAllMessagesByConversationPublicId.all(conversationPublicId)
    .map(normalizeMessageRow)
    .filter((message) => isVisibleMessageForUser(message, userPublicId))
    .slice(-1)[0] || null;
  const preview = buildConversationMessagePreview(lastMessage);
  return {
    ...state,
    ...preview,
    unreadCount: countUnreadConversationMessages(conversationPublicId, userPublicId, state)
  };
}

function toConversationView(conversation, viewerUserPublicId, { includeMembers = false } = {}) {
  if (!conversation) return null;
  const group = normalizeGroupRow(findGroupByConversationPublicId.get(conversation.publicId));
  const activeUsers = getUniqueConversationUsers(conversation.publicId);
  const ownState = viewerUserPublicId ? buildConversationUxState(conversation.publicId, viewerUserPublicId) : null;
  const directSummary = viewerUserPublicId ? toConversationDirectSummary(conversation.publicId, viewerUserPublicId) : { peer: null, peers: [] };
  return {
    publicId: conversation.publicId,
    type: conversation.type,
    title: conversation.title,
    createdByUserId: conversation.createdByUserId,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    activeMemberCount: activeUsers.length,
    ownState: ownState ? {
      isPinned: ownState.isPinned,
      isMuted: ownState.isMuted,
      isArchived: ownState.isArchived,
      unreadCount: ownState.unreadCount,
      lastReadMessagePublicId: ownState.lastReadMessagePublicId,
      lastReadAt: ownState.lastReadAt
    } : null,
    ux: ownState ? {
      lastMessageAt: ownState.lastMessageAt,
      lastMessagePreview: ownState.lastMessagePreview,
      lastMessageType: ownState.lastMessageType,
      lastSenderUserPublicId: ownState.lastSenderUserPublicId,
      unreadCount: ownState.unreadCount,
      isPinned: ownState.isPinned,
      isMuted: ownState.isMuted,
      isArchived: ownState.isArchived
    } : null,
    group: group ? toConversationGroupSummary(group, viewerUserPublicId) : null,
    direct: group ? null : directSummary,
    members: includeMembers ? activeUsers.map(toConversationSafeMemberView) : undefined,
    metadataOnly: true,
    previewSafety: 'Secure previews are redacted to [secure message] or [secure group message]. No plaintext secure content, envelopes, keys, or secrets are returned.'
  };
}

function normalizeSearchTerm(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function includesSearchTerm(value, term) {
  if (!term) return true;
  return normalizeSearchTerm(value).includes(term);
}

function dateMatchesRange(value, { dateFrom, dateTo } = {}) {
  if (!value) return false;
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return false;
  if (dateFrom && ts < Date.parse(dateFrom)) return false;
  if (dateTo && ts > Date.parse(dateTo)) return false;
  return true;
}

function summarizeMessagePaymentLinkage(messagePublicId) {
  const feeEvents = listSecureMessageFeeEventsByMessagePublicId.all(messagePublicId).map(normalizeSecureMessageFeeEventRow);
  const paymentIntentPublicIds = [...new Set(feeEvents.map((row) => row.paymentIntentPublicId).filter(Boolean))];
  const txHashes = [...new Set(feeEvents.map((row) => row.txHash).filter(Boolean))];
  return {
    secureFeeEventCount: feeEvents.length,
    paymentIntentPublicIds,
    txHashes
  };
}

function toSearchMessageView(messageOrRow, viewerUserPublicId) {
  const message = messageOrRow?.publicId ? messageOrRow : normalizeMessageRow(messageOrRow);
  if (!message) return null;
  const readView = toMessageReadView(message, viewerUserPublicId);
  const paymentLinkage = summarizeMessagePaymentLinkage(message.publicId);
  return {
    publicId: readView.publicId,
    conversationPublicId: readView.conversationPublicId,
    senderUserPublicId: readView.sender,
    recipientUserPublicId: readView.recipient,
    messageType: readView.message_type,
    encryptionMode: readView.encryption_mode,
    secureMode: readView.secureMode || 'none',
    txHash: readView.txHash || null,
    replyToMessagePublicId: readView.replyToMessagePublicId || null,
    replyPreview: readView.replyPreview || null,
    previewBody: readView.previewBody,
    body: readView.secureMode ? readView.previewBody : readView.body,
    createdAt: readView.created_at,
    editedAt: readView.editedAt,
    deletedForEveryone: readView.deletedForEveryone,
    hasAttachments: Array.isArray(readView.attachments) && readView.attachments.length > 0,
    attachmentCount: Array.isArray(readView.attachments) ? readView.attachments.length : 0,
    attachments: (readView.attachments || []).map((attachment) => ({
      publicId: attachment.publicId,
      attachmentType: attachment.attachmentType,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      storageStatus: attachment.storageStatus,
      createdAt: attachment.createdAt,
      metadataOnly: true
    })),
    paymentLinkage,
    searchableContentClass: readView.secureMode ? 'metadata_only' : 'plaintext_plus_metadata'
  };
}

function messageMatchesSearch(message, searchView, filters) {
  if (filters.conversationPublicId && message.conversationPublicId !== filters.conversationPublicId) return false;
  const groupPublicId = message.metadata?.groupPublicId || null;
  if (filters.groupPublicId && groupPublicId !== filters.groupPublicId) return false;
  if (filters.senderUserPublicId && message.sender !== filters.senderUserPublicId) return false;
  if (filters.recipientUserPublicId && message.recipient !== filters.recipientUserPublicId) return false;
  if (filters.secure === true && !message.secureMode) return false;
  if (filters.secure === false && Boolean(message.secureMode)) return false;
  if (filters.hasAttachments === true && !(searchView.hasAttachments)) return false;
  if (filters.hasAttachments === false && searchView.hasAttachments) return false;
  if (filters.txHash && message.txHash !== filters.txHash) return false;
  if (filters.paymentIntentPublicId && !searchView.paymentLinkage.paymentIntentPublicIds.includes(filters.paymentIntentPublicId)) return false;
  if ((filters.dateFrom || filters.dateTo) && !dateMatchesRange(message.createdAt, filters)) return false;

  const term = normalizeSearchTerm(filters.q);
  if (!term) return true;
  const metadataJson = JSON.stringify(message.metadata || {});
  const safeFields = [
    message.publicId,
    message.conversationPublicId,
    message.sender,
    message.recipient,
    message.txHash,
    ...searchView.paymentLinkage.paymentIntentPublicIds,
    ...searchView.paymentLinkage.txHashes,
    searchView.hasAttachments ? 'has_attachment' : ''
  ];
  if (message.secureMode) {
    return safeFields.some((value) => includesSearchTerm(value, term));
  }
  return [message.body, metadataJson, ...safeFields].some((value) => includesSearchTerm(value, term));
}

function searchMessagesForUser(userPublicId, filters = {}) {
  const conversations = listConversationViewsForUser(userPublicId, { includeArchived: true, type: 'all' });
  const allowedConversationIds = new Set(conversations.map((conversation) => conversation.publicId));
  const results = [];
  for (const conversation of conversations) {
    for (const message of listAllMessagesByConversationPublicId.all(conversation.publicId).map(normalizeMessageRow)) {
      if (!isVisibleMessageForUser(message, userPublicId)) continue;
      const searchView = toSearchMessageView(message, userPublicId);
      if (!searchView) continue;
      if (messageMatchesSearch(message, searchView, filters)) results.push(searchView);
    }
  }
  return {
    allowedConversationIds,
    messages: results
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, filters.limit || 50)
  };
}

function toSearchAttachmentView(row, viewerUserPublicId) {
  const attachment = toMessageAttachmentReadView(row);
  if (!attachment) return null;
  const message = normalizeMessageRow(findMessageByPublicId.get(attachment.messagePublicId));
  return {
    publicId: attachment.publicId,
    messagePublicId: attachment.messagePublicId,
    conversationPublicId: attachment.conversationPublicId,
    groupPublicId: attachment.groupPublicId || message?.metadata?.groupPublicId || null,
    uploadedByUserPublicId: attachment.uploadedByUserPublicId,
    attachmentType: attachment.attachmentType,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    fileSizeBytes: attachment.fileSizeBytes,
    storageStatus: attachment.storageStatus,
    encryptionMode: attachment.encryptionMode,
    createdAt: attachment.createdAt,
    metadataOnly: true,
    parentMessage: message ? {
      publicId: message.publicId,
      secureMode: message.secureMode || 'none',
      previewBody: toSearchMessageView(message, viewerUserPublicId)?.previewBody || null,
      txHash: message.txHash || null
    } : null
  };
}

function attachmentMatchesSearch(row, searchView, filters) {
  if (filters.conversationPublicId && row.conversation_public_id !== filters.conversationPublicId) return false;
  if (filters.groupPublicId && (searchView.groupPublicId || null) !== filters.groupPublicId) return false;
  if (filters.messagePublicId && row.message_public_id !== filters.messagePublicId) return false;
  if (filters.attachmentType && row.attachment_type !== filters.attachmentType) return false;
  if (filters.mimeType && !includesSearchTerm(row.mime_type, normalizeSearchTerm(filters.mimeType))) return false;
  if (filters.fileName && !includesSearchTerm(row.file_name, normalizeSearchTerm(filters.fileName))) return false;
  if ((filters.dateFrom || filters.dateTo) && !dateMatchesRange(row.created_at, filters)) return false;
  const term = normalizeSearchTerm(filters.q);
  if (!term) return true;
  return [row.file_name, row.mime_type, row.attachment_type, searchView.messagePublicId, searchView.conversationPublicId].some((value) => includesSearchTerm(value, term));
}

function searchAttachmentsForUser(userPublicId, filters = {}) {
  const conversations = listConversationViewsForUser(userPublicId, { includeArchived: true, type: 'all' });
  const results = [];
  for (const conversation of conversations) {
    for (const row of listConversationAttachmentsByConversationPublicId.all(conversation.publicId, 500)) {
      const access = assertConversationAccess(row.conversation_public_id, userPublicId);
      if (!access.ok) continue;
      const searchView = toSearchAttachmentView(row, userPublicId);
      if (!searchView) continue;
      if (attachmentMatchesSearch(row, searchView, filters)) results.push(searchView);
    }
  }
  return results
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, filters.limit || 50);
}

function conversationMatchesSearch(conversation, filters) {
  if (filters.archived !== undefined && Boolean(conversation.ownState?.isArchived) !== filters.archived) return false;
  if (filters.pinned !== undefined && Boolean(conversation.ownState?.isPinned) !== filters.pinned) return false;
  const q = normalizeSearchTerm(filters.q);
  const participant = normalizeSearchTerm(filters.participant);
  const group = normalizeSearchTerm(filters.group);

  const participantFields = [];
  for (const member of conversation.members || []) {
    participantFields.push(member.userPublicId);
    if (member.profile) {
      participantFields.push(member.profile.username, member.profile.displayName, member.profile.nickname);
    }
  }
  if (participant && !participantFields.some((value) => includesSearchTerm(value, participant))) return false;
  if (group && ![conversation.group?.publicId, conversation.group?.name, conversation.group?.description].some((value) => includesSearchTerm(value, group))) return false;
  if (!q) return true;
  return [
    conversation.publicId,
    conversation.title,
    conversation.group?.publicId,
    conversation.group?.name,
    conversation.group?.description,
    conversation.direct?.peer?.profile?.username,
    conversation.direct?.peer?.profile?.displayName,
    ...participantFields
  ].some((value) => includesSearchTerm(value, q));
}

function searchConversationsForUser(userPublicId, filters = {}) {
  return listConversationViewsForUser(userPublicId, { includeArchived: true, type: filters.type || 'all' })
    .map((conversation) => toConversationView(normalizeConversationRow(findConversationByPublicId.get(conversation.publicId)), userPublicId, { includeMembers: true }))
    .filter((conversation) => conversationMatchesSearch(conversation, filters))
    .slice(0, filters.limit || 50);
}

function listConversationViewsForUser(userPublicId, { includeArchived = false, type = 'all' } = {}) {
  const conversations = listConversationsByUserId.all(userPublicId)
    .map(normalizeConversationRow)
    .filter((conversation) => getActiveConversationMembership(conversation.publicId, userPublicId));
  const typed = conversations.filter((conversation) => {
    if (type === 'all') return true;
    if (type === 'direct') return conversation.type === 'direct' || conversation.type === 'secure_direct';
    return conversation.type === 'group' || conversation.type === 'secure_group';
  });
  const views = typed.map((conversation) => toConversationView(conversation, userPublicId));
  const filtered = includeArchived ? views : views.filter((conversation) => !conversation.ownState?.isArchived);
  return filtered.sort((a, b) => {
    if (Number(b.ownState?.isPinned || 0) !== Number(a.ownState?.isPinned || 0)) {
      return Number(b.ownState?.isPinned || 0) - Number(a.ownState?.isPinned || 0);
    }
    const aTime = a.ux?.lastMessageAt ? new Date(a.ux.lastMessageAt).getTime() : 0;
    const bTime = b.ux?.lastMessageAt ? new Date(b.ux.lastMessageAt).getTime() : 0;
    if (bTime !== aTime) return bTime - aTime;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

function assertConversationAccess(conversationPublicId, userPublicId) {
  const conversation = normalizeConversationRow(findConversationByPublicId.get(conversationPublicId));
  if (!conversation) return { ok: false, status: 404, error: 'Conversation not found' };
  const group = normalizeGroupRow(findGroupByConversationPublicId.get(conversationPublicId));
  if (group) {
    const access = assertGroupMessagingAccess(group.publicId, userPublicId, { repairAlignment: true });
    if (!access.ok) return { ok: false, status: access.status || 403, error: access.error };
    return { ok: true, conversation: normalizeConversationRow(findConversationByPublicId.get(conversationPublicId)), group, membership: access.membership };
  }
  const membership = getActiveConversationMembership(conversationPublicId, userPublicId);
  if (!membership) return { ok: false, status: 403, error: 'Conversation access denied' };
  return { ok: true, conversation, group: null, membership };
}

function updateConversationOwnState(conversationPublicId, userPublicId, patch) {
  const state = ensureConversationUserState(conversationPublicId, userPublicId);
  const nextState = {
    isPinned: patch.isPinned ?? state.isPinned,
    isMuted: patch.isMuted ?? state.isMuted,
    isArchived: patch.isArchived ?? state.isArchived
  };
  updateConversationUserStateFlags.run(
    nextState.isPinned ? 1 : 0,
    nextState.isMuted ? 1 : 0,
    nextState.isArchived ? 1 : 0,
    conversationPublicId,
    userPublicId
  );
  return buildConversationUxState(conversationPublicId, userPublicId);
}

function markConversationRead(conversationPublicId, userPublicId, lastReadMessagePublicId = null) {
  ensureConversationUserState(conversationPublicId, userPublicId);
  const latestMessage = normalizeMessageRow(findLatestMessageByConversationPublicId.get(conversationPublicId));
  const targetPublicId = lastReadMessagePublicId || latestMessage?.publicId || null;
  if (targetPublicId) {
    const message = normalizeMessageRow(findMessageByPublicId.get(targetPublicId));
    if (!message || message.conversationPublicId !== conversationPublicId) {
      return { ok: false, status: 400, error: 'lastReadMessagePublicId must belong to this conversation' };
    }
  }
  updateConversationUserStateRead.run(targetPublicId, new Date().toISOString(), conversationPublicId, userPublicId);
  return { ok: true, state: buildConversationUxState(conversationPublicId, userPublicId) };
}

function ensureGroupConversation(groupOrPublicId, { repair = true } = {}) {
  let group = typeof groupOrPublicId === 'string'
    ? normalizeGroupRow(findGroupByPublicId.get(groupOrPublicId))
    : (groupOrPublicId?.publicId ? groupOrPublicId : normalizeGroupRow(groupOrPublicId));
  if (!group) return { ok: false, status: 404, error: 'Group not found' };

  let conversationPublicId = group.conversationPublicId;
  if (!conversationPublicId) {
    if (!repair) return { ok: false, status: 409, error: 'Group backing conversation id is missing' };
    conversationPublicId = uuidv4();
    updateGroupConversationPublicId.run(conversationPublicId, group.publicId);
    group = normalizeGroupRow(findGroupByPublicId.get(group.publicId));
  }

  let conversation = normalizeConversationRow(findConversationByPublicId.get(conversationPublicId));
  if (!conversation) {
    if (!repair) return { ok: false, status: 409, error: 'Group backing conversation is missing' };
    insertConversation.run(conversationPublicId, 'group', group.name, group.createdByUserPublicId);
    conversation = normalizeConversationRow(findConversationByPublicId.get(conversationPublicId));
  }

  if (conversation.type !== 'group') {
    return { ok: false, status: 409, error: `Group backing conversation ${conversation.publicId} has incompatible type ${conversation.type}` };
  }

  return { ok: true, group, conversation };
}

function addGroupMemberToConversation(groupOrPublicId, userPublicId) {
  const ensured = ensureGroupConversation(groupOrPublicId, { repair: true });
  if (!ensured.ok) return ensured;
  const membership = getActiveGroupMembership(ensured.group.publicId, userPublicId);
  if (!membership) return { ok: false, status: 404, error: 'Active group member not found' };
  const devicePublicId = toGroupConversationProjectionDevicePublicId(ensured.group.publicId, userPublicId);
  const existing = normalizeConversationMemberRow(findConversationMemberLatest.get(ensured.conversation.publicId, userPublicId, devicePublicId));
  const role = toConversationProjectionRole(membership.role);
  if (existing) {
    updateConversationMemberLifecycle.run(role, 'active', new Date().toISOString(), null, existing.publicId);
  } else {
    insertConversationMember.run(uuidv4(), ensured.conversation.publicId, userPublicId, devicePublicId, role, 'active');
  }
  touchConversation.run(ensured.conversation.publicId);
  return {
    ok: true,
    conversation: normalizeConversationRow(findConversationByPublicId.get(ensured.conversation.publicId)),
    member: normalizeConversationMemberRow(findConversationMemberLatest.get(ensured.conversation.publicId, userPublicId, devicePublicId))
  };
}

function removeGroupMemberFromConversation(groupOrPublicId, userPublicId, status = 'removed') {
  const ensured = ensureGroupConversation(groupOrPublicId, { repair: true });
  if (!ensured.ok) return ensured;
  const devicePublicId = toGroupConversationProjectionDevicePublicId(ensured.group.publicId, userPublicId);
  const existing = normalizeConversationMemberRow(findConversationMemberLatest.get(ensured.conversation.publicId, userPublicId, devicePublicId));
  if (!existing) {
    return { ok: true, changed: false, conversation: ensured.conversation, member: null };
  }
  updateConversationMemberLifecycle.run(existing.role, status, existing.joinedAt, new Date().toISOString(), existing.publicId);
  touchConversation.run(ensured.conversation.publicId);
  return {
    ok: true,
    changed: true,
    conversation: normalizeConversationRow(findConversationByPublicId.get(ensured.conversation.publicId)),
    member: normalizeConversationMemberRow(findConversationMemberLatest.get(ensured.conversation.publicId, userPublicId, devicePublicId))
  };
}

function syncGroupMemberConversationState(groupOrPublicId, userPublicId) {
  const groupPublicId = typeof groupOrPublicId === 'string' ? groupOrPublicId : groupOrPublicId?.publicId;
  const membership = groupPublicId ? normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId)) : null;
  if (!membership) return { ok: false, status: 404, error: 'Group member not found' };
  if (membership.status === 'active') return addGroupMemberToConversation(groupOrPublicId, userPublicId);
  if (membership.status === 'left' || membership.status === 'removed') return removeGroupMemberFromConversation(groupOrPublicId, userPublicId, membership.status);
  return { ok: false, status: 409, error: `Unsupported group member state: ${membership.status}` };
}

function assertGroupConversationMembershipAligned(groupOrPublicId, { repair = false } = {}) {
  const ensured = ensureGroupConversation(groupOrPublicId, { repair: true });
  if (!ensured.ok) return ensured;
  const activeGroupMembers = getGroupMembers(ensured.group.publicId, { status: 'active' });
  if (repair) {
    for (const member of activeGroupMembers) {
      const sync = addGroupMemberToConversation(ensured.group, member.userPublicId);
      if (!sync.ok) return sync;
    }
  }

  const historicalMembershipByUser = new Map(getGroupMembers(ensured.group.publicId).map((member) => [member.userPublicId, member]));
  const conversationMembers = listConversationMembers.all(ensured.conversation.publicId).map(normalizeConversationMemberRow);
  const projectedMembers = conversationMembers.filter((member) => isGroupConversationProjectionDevicePublicId(ensured.group.publicId, member.devicePublicId));

  if (repair) {
    const expectedUserIds = new Set(activeGroupMembers.map((member) => member.userPublicId));
    for (const member of projectedMembers.filter((member) => member.status === 'active' && !expectedUserIds.has(member.userId))) {
      const historical = historicalMembershipByUser.get(member.userId);
      const nextStatus = historical?.status === 'left' ? 'left' : 'removed';
      const sync = removeGroupMemberFromConversation(ensured.group, member.userId, nextStatus);
      if (!sync.ok) return sync;
    }
  }

  const refreshedConversationMembers = listConversationMembers.all(ensured.conversation.publicId).map(normalizeConversationMemberRow);
  const refreshedProjectedMembers = refreshedConversationMembers.filter((member) => isGroupConversationProjectionDevicePublicId(ensured.group.publicId, member.devicePublicId));
  const activeGroupUserIds = new Set(activeGroupMembers.map((member) => member.userPublicId));
  const activeProjectedUserIds = new Set(refreshedProjectedMembers.filter((member) => member.status === 'active').map((member) => member.userId));
  const activeConversationUserIds = new Set(refreshedConversationMembers.filter((member) => member.status === 'active').map((member) => member.userId));
  const unexpectedActiveConversationMembers = refreshedConversationMembers
    .filter((member) => member.status === 'active' && !isGroupConversationProjectionDevicePublicId(ensured.group.publicId, member.devicePublicId))
    .map((member) => ({ userId: member.userId, devicePublicId: member.devicePublicId, role: member.role }));
  const missingGroupUsers = Array.from(activeGroupUserIds).filter((userId) => !activeProjectedUserIds.has(userId));
  const extraProjectedUsers = Array.from(activeProjectedUserIds).filter((userId) => !activeGroupUserIds.has(userId));

  return {
    ok: true,
    groupId: ensured.group.publicId,
    conversationPublicId: ensured.conversation.publicId,
    activeGroupMemberCount: activeGroupUserIds.size,
    activeConversationMemberCount: activeConversationUserIds.size,
    aligned: missingGroupUsers.length === 0 && extraProjectedUsers.length === 0 && unexpectedActiveConversationMembers.length === 0,
    missingGroupUsers,
    extraProjectedUsers,
    unexpectedActiveConversationMembers
  };
}

function assertGroupMessagingAccess(groupPublicId, userPublicId, { repairAlignment = true } = {}) {
  const access = assertGroupAccess(groupPublicId, userPublicId);
  if (!access.ok) return access;
  const alignment = assertGroupConversationMembershipAligned(access.group.publicId, { repair: repairAlignment });
  if (!alignment.ok) return alignment;
  if (!alignment.aligned) {
    return {
      ok: false,
      status: 409,
      error: 'Group backing conversation membership is not aligned',
      alignment,
      group: access.group,
      membership: access.membership
    };
  }
  return {
    ok: true,
    group: access.group,
    membership: access.membership,
    alignment
  };
}

function assertCanBroadcastToGroupMembers(groupPublicId, senderUserPublicId, context = 'group_message_send') {
  const activeMembers = getGroupMembers(groupPublicId, { status: 'active' });
  for (const member of activeMembers) {
    if (member.userPublicId === senderUserPublicId) continue;
    const interaction = assertCanInteract(senderUserPublicId, member.userPublicId, context);
    if (!interaction.ok) {
      return {
        ok: false,
        status: interaction.status,
        error: interaction.error,
        blockedUserPublicId: member.userPublicId
      };
    }
  }
  return { ok: true };
}

function toGroupMessageView(row, viewerUserPublicId) {
  const message = toMessageReadView(row, viewerUserPublicId);
  const senderProfile = ensureProfileForUserPublicId(message.sender, { allowLegacyFallback: true });
  return {
    ...message,
    groupPublicId: message.metadata?.groupPublicId || null,
    senderUserPublicId: message.sender,
    senderProfile: senderProfile ? toPublicProfile(senderProfile) : null
  };
}

function listGroupMessages(groupPublicId, { sinceId = 0, limit = 100 } = {}) {
  const ensured = ensureGroupConversation(groupPublicId, { repair: true });
  if (!ensured.ok) return ensured;
  const messages = listMessagesByConversationPublicId
    .all(ensured.conversation.publicId, sinceId, limit)
    .map((row) => normalizeMessageRow(row));
  return { ok: true, group: ensured.group, conversation: ensured.conversation, messages };
}

function listGroupSecureMessages(groupPublicId, { sinceId = 0, limit = 100 } = {}) {
  const ensured = ensureGroupConversation(groupPublicId, { repair: true });
  if (!ensured.ok) return ensured;
  const messages = listSecureMessagesByConversationPublicId
    .all(ensured.conversation.publicId, sinceId, limit)
    .map(normalizeSecureEnvelopeRow)
    .filter(Boolean);
  return { ok: true, group: ensured.group, conversation: ensured.conversation, messages };
}

function toGroupView(group, viewerUserPublicId) {
  if (!group) return null;
  const members = getGroupMembers(group.publicId, { status: 'active' });
  const viewerMembership = viewerUserPublicId ? members.find((member) => member.userPublicId === viewerUserPublicId) || null : null;
  const ownerProfile = ensureProfileForUserPublicId(group.createdByUserPublicId, { allowLegacyFallback: true });
  return {
    publicId: group.publicId,
    conversationPublicId: group.conversationPublicId,
    name: group.name,
    description: group.description,
    avatarUrl: group.avatarUrl,
    groupType: group.groupType,
    privacy: group.privacy,
    createdByUserPublicId: group.createdByUserPublicId,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
    createdByProfile: ownerProfile ? toPublicProfile(ownerProfile) : null,
    memberCount: members.length,
    viewerMembership: viewerMembership ? toGroupMemberView(viewerMembership) : null,
    members: members.map(toGroupMemberView)
  };
}

function toGroupInviteView(invite, viewerUserPublicId) {
  if (!invite) return null;
  const group = normalizeGroupRow(findGroupByPublicId.get(invite.groupPublicId));
  const inviterProfile = ensureProfileForUserPublicId(invite.inviterUserPublicId, { allowLegacyFallback: true });
  const inviteeProfile = ensureProfileForUserPublicId(invite.inviteeUserPublicId, { allowLegacyFallback: true });
  return {
    id: invite.id,
    publicId: invite.publicId,
    groupPublicId: invite.groupPublicId,
    inviterUserPublicId: invite.inviterUserPublicId,
    inviteeUserPublicId: invite.inviteeUserPublicId,
    status: invite.status,
    createdAt: invite.createdAt,
    respondedAt: invite.respondedAt,
    direction: viewerUserPublicId === invite.inviteeUserPublicId ? 'incoming' : 'outgoing',
    inviterProfile: inviterProfile ? toPublicProfile(inviterProfile) : null,
    inviteeProfile: inviteeProfile ? toPublicProfile(inviteeProfile) : null,
    group: group ? toGroupView(group, viewerUserPublicId) : null
  };
}

function canReceiveContactRequest(profile) {
  if (!profile) return false;
  return profile.discoverability !== 'private' && profile.discoverability !== 'nobody';
}

function getActiveGroupMembership(groupPublicId, userPublicId) {
  const membership = normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId));
  return membership?.status === 'active' ? membership : null;
}

function assertGroupAccess(groupPublicId, userPublicId) {
  const group = normalizeGroupRow(findGroupByPublicId.get(groupPublicId));
  if (!group) return { ok: false, status: 404, error: 'Group not found' };
  const membership = getActiveGroupMembership(groupPublicId, userPublicId);
  if (!membership) return { ok: false, status: 403, error: 'Group access denied' };
  return { ok: true, group, membership };
}

function canManageGroupInvites(membership) {
  return Boolean(membership && membership.status === 'active' && (membership.role === 'owner' || membership.role === 'admin'));
}

function canManageSecureGroupSessions(membership) {
  return Boolean(membership && membership.status === 'active' && (membership.role === 'owner' || membership.role === 'admin'));
}

function getTrustedDevicesForUserPublicId(userPublicId) {
  return listDevicesByUserId.all(userPublicId)
    .map(normalizeDeviceRow)
    .filter((device) => device && device.trustStatus === 'trusted' && !device.revokedAt);
}

function getSecureGroupSessionMembers(sessionPublicId) {
  return listSecureGroupSessionMembersBySessionPublicId.all(sessionPublicId).map(normalizeSecureGroupSessionMemberRow);
}

function getSecureGroupEnvelopes(sessionPublicId) {
  return listSecureGroupEnvelopesBySessionPublicId.all(sessionPublicId).map(normalizeSecureGroupEnvelopeRow);
}

function isSecureGroupSessionMemberActiveForUser(sessionPublicId, userPublicId) {
  return listSecureGroupSessionMembersBySessionAndUser.all(sessionPublicId, userPublicId)
    .map(normalizeSecureGroupSessionMemberRow)
    .some((member) => member.membershipStatus === 'active' && member.envelopeStatus !== 'revoked');
}

function getSecureGroupSessionSnapshotRows(groupPublicId) {
  const activeMembers = getGroupMembers(groupPublicId, { status: 'active' });
  const rows = [];
  for (const member of activeMembers) {
    const trustedDevices = getTrustedDevicesForUserPublicId(member.userPublicId);
    if (trustedDevices.length === 0) {
      rows.push({
        userPublicId: member.userPublicId,
        devicePublicId: null,
        membershipStatus: 'active',
        envelopeStatus: 'pending'
      });
      continue;
    }
    for (const device of trustedDevices) {
      rows.push({
        userPublicId: member.userPublicId,
        devicePublicId: device.publicId,
        membershipStatus: 'active',
        envelopeStatus: 'pending'
      });
    }
  }
  return rows;
}

function detectSecureGroupSessionDrift(sessionPublicId) {
  const session = normalizeSecureGroupSessionRow(findSecureGroupSessionByPublicId.get(sessionPublicId));
  if (!session) return { staleMemberSnapshot: false, driftReasons: [], activeMemberCount: 0, sessionSnapshotMemberCount: 0, sessionSnapshotDeviceCount: 0 };
  const groupMembers = getGroupMembers(session.groupId);
  const activeGroupMembers = groupMembers.filter((member) => member.status === 'active');
  const groupMembersByUserId = new Map(groupMembers.map((member) => [member.userPublicId, member]));
  const sessionMembers = getSecureGroupSessionMembers(sessionPublicId);

  const activeGroupUserIds = new Set(activeGroupMembers.map((member) => member.userPublicId));
  const activeSessionUserIds = new Set(sessionMembers.filter((member) => member.membershipStatus === 'active').map((member) => member.userPublicId));

  const driftReasons = new Set();

  for (const userPublicId of activeGroupUserIds) {
    if (!activeSessionUserIds.has(userPublicId)) driftReasons.add('member_added_after_session');
  }
  for (const userPublicId of activeSessionUserIds) {
    if (activeGroupUserIds.has(userPublicId)) continue;
    const currentMember = groupMembersByUserId.get(userPublicId);
    if (currentMember?.status === 'left') driftReasons.add('member_left_after_session');
    else driftReasons.add('member_removed_after_session');
  }

  const sessionActiveMembers = sessionMembers.filter((member) => member.membershipStatus === 'active' && member.envelopeStatus !== 'revoked');
  const sessionDeviceMap = new Map();
  for (const member of sessionActiveMembers) {
    if (!sessionDeviceMap.has(member.userPublicId)) sessionDeviceMap.set(member.userPublicId, new Set());
    if (member.devicePublicId) sessionDeviceMap.get(member.userPublicId).add(member.devicePublicId);
  }
  for (const member of activeGroupMembers) {
    const currentDevices = new Set(getTrustedDevicesForUserPublicId(member.userPublicId).map((device) => device.publicId));
    const snapDevices = sessionDeviceMap.get(member.userPublicId) || new Set();
    const sameSize = currentDevices.size === snapDevices.size;
    const sameValues = sameSize && [...currentDevices].every((devicePublicId) => snapDevices.has(devicePublicId));
    if (!sameValues) {
      driftReasons.add('device_changed_after_session');
      break;
    }
  }

  return {
    staleMemberSnapshot: driftReasons.size > 0,
    driftReasons: [...driftReasons],
    activeMemberCount: activeGroupUserIds.size,
    sessionSnapshotMemberCount: activeSessionUserIds.size,
    sessionSnapshotDeviceCount: sessionActiveMembers.filter((member) => member.devicePublicId).length
  };
}

function resolveUserPublicId(value) {
  if (!value) return null;
  const user = normalizeUserRow(findUserByPublicId.get(value) || findUserByUsername.get(value));
  return user?.publicId || null;
}

function listActiveGroupsForUserPublicId(userPublicId) {
  return listGroupsByMemberUserPublicId.all(userPublicId).map(normalizeGroupRow);
}

function deriveSecurityNotificationSeverity({ eventType, driftReasons = [] }) {
  if (eventType === 'device_changed_after_session' || driftReasons.includes('device_changed_after_session')) return 'high';
  if (eventType === 'member_removed_after_session') return 'high';
  if (eventType === 'member_left_after_session') return 'medium';
  if (eventType === 'member_added_after_session') return 'medium';
  return 'low';
}

function normalizeSecurityNotificationForWorkflow(notification) {
  if (!notification) return null;
  return {
    ...notification,
    triageStatus: notification.triageStatus || (notification.acknowledgedAt ? 'acknowledged' : 'new'),
    severity: notification.severity || deriveSecurityNotificationSeverity(notification),
    triageNotes: notification.triageNotes || null,
    acknowledgedBy: notification.acknowledgedBy || null
  };
}

function toSecurityNotificationAuditView(entry) {
  if (!entry) return null;
  return {
    id: entry.publicId || String(entry.id),
    actionType: entry.actionType,
    actorUserPublicId: entry.actorUserPublicId,
    fromTriageStatus: entry.fromTriageStatus,
    toTriageStatus: entry.toTriageStatus,
    fromSeverity: entry.fromSeverity,
    toSeverity: entry.toSeverity,
    notes: entry.notes,
    createdAt: entry.createdAt
  };
}

function listSecurityNotificationAudit(notificationPublicId) {
  return listSecurityNotificationAuditByNotificationPublicId.all(notificationPublicId)
    .map(normalizeSecurityNotificationAuditRow);
}

function recordSecurityNotificationAudit(notificationPublicId, actionType, actorUserPublicId = null, {
  fromTriageStatus = null,
  toTriageStatus = null,
  fromSeverity = null,
  toSeverity = null,
  notes = null
} = {}) {
  if (!SECURITY_NOTIFICATION_AUDIT_ACTIONS.includes(actionType)) return null;
  const publicId = uuidv4();
  insertSecurityNotificationAudit.run(
    publicId,
    notificationPublicId,
    actionType,
    actorUserPublicId,
    fromTriageStatus,
    toTriageStatus,
    fromSeverity,
    toSeverity,
    notes
  );
  return publicId;
}

function toSecurityNotificationView(notification, { includeHistory = true } = {}) {
  if (!notification) return null;
  const normalized = normalizeSecurityNotificationForWorkflow(notification);
  const history = includeHistory
    ? listSecurityNotificationAudit(normalized.publicId).map(toSecurityNotificationAuditView)
    : [];
  return {
    id: normalized.publicId || String(normalized.id),
    eventType: normalized.eventType,
    groupPublicId: normalized.groupPublicId,
    sessionPublicId: normalized.sessionPublicId,
    group: normalized.groupPublicId ? { publicId: normalized.groupPublicId } : null,
    secureSession: normalized.sessionPublicId ? { publicId: normalized.sessionPublicId } : null,
    driftReasons: normalized.driftReasons || [],
    recommendedAction: normalized.recommendedAction || null,
    createdAt: normalized.createdAt,
    acknowledgedAt: normalized.acknowledgedAt,
    acknowledgedBy: normalized.acknowledgedBy,
    triageStatus: normalized.triageStatus,
    currentStatus: normalized.triageStatus,
    triageNotes: normalized.triageNotes,
    severity: normalized.severity,
    statusLabel: normalized.triageStatus,
    metadataOnly: true,
    history,
    auditTimeline: history
  };
}

function filterSecurityNotifications(notifications, filters = {}) {
  const dateFromMs = filters.dateFrom ? Date.parse(filters.dateFrom) : null;
  const dateToMs = filters.dateTo ? Date.parse(filters.dateTo) : null;
  return notifications.filter((notification) => {
    if (filters.status && notification.triageStatus !== filters.status) return false;
    if (filters.severity && notification.severity !== filters.severity) return false;
    if (filters.groupPublicId && notification.groupPublicId !== filters.groupPublicId) return false;
    if (filters.sessionPublicId && notification.sessionPublicId !== filters.sessionPublicId) return false;
    if (filters.eventType && notification.eventType !== filters.eventType) return false;
    if (dateFromMs != null || dateToMs != null) {
      const createdAtMs = notification.createdAt ? Date.parse(notification.createdAt) : Number.NaN;
      if (Number.isNaN(createdAtMs)) return false;
      if (dateFromMs != null && createdAtMs < dateFromMs) return false;
      if (dateToMs != null && createdAtMs > dateToMs) return false;
    }
    return true;
  });
}

function buildSecureGroupSessionHealthEntry(session, viewerMembership = null) {
  const drift = detectSecureGroupSessionDrift(session.publicId);
  const warningMetadata = getSecureGroupSessionWarningMetadata({ staleMemberSnapshot: drift.staleMemberSnapshot }, viewerMembership);
  return {
    groupPublicId: session.groupId,
    sessionPublicId: session.publicId,
    version: session.sessionVersion,
    status: session.status,
    staleMemberSnapshot: drift.staleMemberSnapshot,
    driftReasons: drift.driftReasons,
    activeMemberCount: drift.activeMemberCount,
    sessionSnapshotMemberCount: drift.sessionSnapshotMemberCount,
    sessionSnapshotDeviceCount: drift.sessionSnapshotDeviceCount,
    rotationRecommended: session.status === 'active' && Boolean(warningMetadata.rotationRecommended),
    recommendedAction: session.status === 'active' ? warningMetadata.recommendedAction : null
  };
}

function createSecurityNotificationMetadata({ eventType, groupPublicId, sessionPublicId, driftReasons = [], recommendedAction = null }) {
  if (!SECURITY_NOTIFICATION_EVENT_TYPES.includes(eventType)) return null;
  const existing = normalizeSecurityNotificationRow(findOpenSecurityNotificationBySessionAndEventType.get(sessionPublicId, eventType));
  if (existing) return existing;
  const publicId = uuidv4();
  const severity = deriveSecurityNotificationSeverity({ eventType, driftReasons });
  insertSecurityNotification.run(
    publicId,
    eventType,
    groupPublicId,
    sessionPublicId,
    JSON.stringify([...new Set(driftReasons)]),
    recommendedAction,
    null,
    null,
    'new',
    null,
    severity
  );
  const created = normalizeSecurityNotificationForWorkflow(normalizeSecurityNotificationRow(findOpenSecurityNotificationBySessionAndEventType.get(sessionPublicId, eventType)));
  if (created) {
    recordSecurityNotificationAudit(created.publicId, 'created', null, {
      fromTriageStatus: null,
      toTriageStatus: created.triageStatus,
      fromSeverity: null,
      toSeverity: created.severity,
      notes: null
    });
  }
  return created;
}

function getSecurityNotificationByReference(reference) {
  if (!reference) return null;
  if (/^\d+$/.test(String(reference))) return normalizeSecurityNotificationForWorkflow(normalizeSecurityNotificationRow(findSecurityNotificationById.get(Number(reference))));
  return normalizeSecurityNotificationForWorkflow(normalizeSecurityNotificationRow(findSecurityNotificationByPublicId.get(String(reference))));
}

function canManageSecurityNotifications(membership) {
  return canManageSecureGroupSessions(membership);
}

function assertSecurityNotificationAccess(notificationId, userPublicId, { requireManage = false } = {}) {
  const notification = getSecurityNotificationByReference(notificationId);
  if (!notification) return { ok: false, status: 404, error: 'Security notification not found' };
  const access = assertGroupAccess(notification.groupPublicId, userPublicId);
  if (!access.ok) return access;
  if (requireManage && !canManageSecurityNotifications(access.membership)) {
    return { ok: false, status: 403, error: 'Only group owners or admins can triage security notifications' };
  }
  return { ok: true, notification, group: access.group, membership: access.membership };
}

function updateSecurityNotificationState(notification, {
  acknowledgedAt = notification.acknowledgedAt,
  acknowledgedBy = notification.acknowledgedBy,
  triageStatus = notification.triageStatus,
  triageNotes = notification.triageNotes,
  severity = notification.severity
} = {}) {
  updateSecurityNotificationWorkflow.run(
    acknowledgedAt || null,
    acknowledgedBy || null,
    triageStatus || 'new',
    triageNotes || null,
    severity || 'medium',
    notification.publicId
  );
  return getSecurityNotificationByReference(notification.publicId);
}

function acknowledgeSecurityNotification(notificationId, actorUserPublicId, triageNotes = null) {
  const current = getSecurityNotificationByReference(notificationId);
  if (!current) return null;
  const updated = updateSecurityNotificationState(current, {
    acknowledgedAt: current.acknowledgedAt || new Date().toISOString(),
    acknowledgedBy: current.acknowledgedBy || actorUserPublicId,
    triageStatus: current.triageStatus === 'new' ? 'acknowledged' : current.triageStatus,
    triageNotes: triageNotes != null ? triageNotes : current.triageNotes,
    severity: current.severity || deriveSecurityNotificationSeverity(current)
  });
  if (updated && (!current.acknowledgedAt || current.triageStatus !== updated.triageStatus || current.triageNotes !== updated.triageNotes)) {
    recordSecurityNotificationAudit(updated.publicId, 'acknowledged', actorUserPublicId, {
      fromTriageStatus: current.triageStatus,
      toTriageStatus: updated.triageStatus,
      fromSeverity: current.severity,
      toSeverity: updated.severity,
      notes: triageNotes || null
    });
  }
  return updated;
}

function triageSecurityNotification(notificationId, actorUserPublicId, { triageStatus, triageNotes = null, severity = null }) {
  const current = getSecurityNotificationByReference(notificationId);
  if (!current) return null;
  const updated = updateSecurityNotificationState(current, {
    acknowledgedAt: current.acknowledgedAt || new Date().toISOString(),
    acknowledgedBy: current.acknowledgedBy || actorUserPublicId,
    triageStatus,
    triageNotes,
    severity: severity || current.severity || deriveSecurityNotificationSeverity(current)
  });
  if (updated && (current.triageStatus !== updated.triageStatus || current.severity !== updated.severity || current.triageNotes !== updated.triageNotes)) {
    recordSecurityNotificationAudit(updated.publicId, 'triage_updated', actorUserPublicId, {
      fromTriageStatus: current.triageStatus,
      toTriageStatus: updated.triageStatus,
      fromSeverity: current.severity,
      toSeverity: updated.severity,
      notes: triageNotes || null
    });
  }
  return updated;
}

function syncSecurityNotificationMetadataForSession(sessionOrPublicId, driftOverride = null) {
  const session = typeof sessionOrPublicId === 'string'
    ? normalizeSecureGroupSessionRow(findSecureGroupSessionByPublicId.get(sessionOrPublicId))
    : (sessionOrPublicId?.publicId ? sessionOrPublicId : normalizeSecureGroupSessionRow(sessionOrPublicId));
  if (!session || session.status !== 'active') return [];
  const drift = driftOverride || detectSecureGroupSessionDrift(session.publicId);
  if (!drift.staleMemberSnapshot) return [];
  const recommendedAction = getSecureGroupSessionWarningMetadata({ staleMemberSnapshot: true }).recommendedAction;
  return drift.driftReasons
    .filter((reason) => SECURITY_NOTIFICATION_EVENT_TYPES.includes(reason))
    .map((reason) => createSecurityNotificationMetadata({
      eventType: reason,
      groupPublicId: session.groupId,
      sessionPublicId: session.publicId,
      driftReasons: [reason],
      recommendedAction
    }))
    .filter(Boolean);
}

function syncSecurityNotificationMetadataForGroup(groupPublicId) {
  return listSecureGroupSessionsByGroupId.all(groupPublicId)
    .map(normalizeSecureGroupSessionRow)
    .flatMap((session) => syncSecurityNotificationMetadataForSession(session));
}

function syncSecurityNotificationMetadataForUser(userPublicId) {
  return listActiveGroupsForUserPublicId(userPublicId)
    .flatMap((group) => syncSecurityNotificationMetadataForGroup(group.publicId));
}

function getSecureHealthSummaryForGroups(groupPublicIds) {
  const sessionHealth = [];
  for (const groupPublicId of groupPublicIds) {
    const sessions = listSecureGroupSessionsByGroupId.all(groupPublicId).map(normalizeSecureGroupSessionRow);
    for (const session of sessions) {
      const health = buildSecureGroupSessionHealthEntry(session);
      if (health.staleMemberSnapshot) syncSecurityNotificationMetadataForSession(session, health);
      sessionHealth.push(health);
    }
  }
  return {
    totalSessions: sessionHealth.length,
    activeSessions: sessionHealth.filter((session) => session.status === 'active').length,
    revokedSessions: sessionHealth.filter((session) => session.status === 'revoked').length,
    staleSessions: sessionHealth.filter((session) => session.staleMemberSnapshot).length,
    rotationRecommendedSessions: sessionHealth.filter((session) => session.rotationRecommended).length,
    healthySessions: sessionHealth.filter((session) => session.status === 'active' && !session.staleMemberSnapshot).length
  };
}

function getGroupSecureHealthSummary(groupPublicId, viewerMembership = null) {
  const sessions = listSecureGroupSessionsByGroupId.all(groupPublicId).map(normalizeSecureGroupSessionRow);
  const sessionHealth = sessions.map((session) => {
    const health = buildSecureGroupSessionHealthEntry(session, viewerMembership);
    if (health.staleMemberSnapshot) syncSecurityNotificationMetadataForSession(session, health);
    return health;
  });
  return {
    groupPublicId,
    activeSessionCount: sessionHealth.filter((session) => session.status === 'active').length,
    staleSessionCount: sessionHealth.filter((session) => session.staleMemberSnapshot).length,
    revokedSessionCount: sessionHealth.filter((session) => session.status === 'revoked').length,
    rotationRecommended: sessionHealth.some((session) => session.rotationRecommended),
    latestSessionVersion: sessionHealth.reduce((max, session) => Math.max(max, Number(session.version || 0)), 0),
    healthySessionCount: sessionHealth.filter((session) => session.status === 'active' && !session.staleMemberSnapshot).length
  };
}

function listRotationRecommendedSessionsForUser(userPublicId, { groupPublicId = null } = {}) {
  const groups = listActiveGroupsForUserPublicId(userPublicId)
    .filter((group) => !groupPublicId || group.publicId === groupPublicId)
    .map((group) => ({ group, membership: getActiveGroupMembership(group.publicId, userPublicId) }))
    .filter(({ membership }) => canManageSecureGroupSessions(membership));
  const recommendations = [];
  for (const { group, membership } of groups) {
    const sessions = listSecureGroupSessionsByGroupId.all(group.publicId).map(normalizeSecureGroupSessionRow);
    for (const session of sessions) {
      const health = buildSecureGroupSessionHealthEntry(session, membership);
      if (health.staleMemberSnapshot) syncSecurityNotificationMetadataForSession(session, health);
      if (!health.rotationRecommended) continue;
      recommendations.push({
        groupPublicId: group.publicId,
        sessionPublicId: session.publicId,
        version: session.sessionVersion,
        driftReasons: health.driftReasons,
        recommendedAction: health.recommendedAction
      });
    }
  }
  return recommendations;
}

function listSecurityNotificationsForUser(userPublicId, { limit = 100, filters = {} } = {}) {
  syncSecurityNotificationMetadataForUser(userPublicId);
  const visibleGroupIds = new Set(listActiveGroupsForUserPublicId(userPublicId).map((group) => group.publicId));
  const notifications = listRecentSecurityNotifications.all(Math.max(limit, 1))
    .map(normalizeSecurityNotificationRow)
    .map(normalizeSecurityNotificationForWorkflow)
    .filter((notification) => visibleGroupIds.has(notification.groupPublicId));
  return filterSecurityNotifications(notifications, filters);
}

function listOpenSecurityNotificationsForUser(userPublicId, limit = 100) {
  return listSecurityNotificationsForUser(userPublicId, { limit })
    .filter((notification) => notification.triageStatus !== 'resolved');
}

function listResolvedSecurityNotificationsForUser(userPublicId, limit = 100) {
  return listSecurityNotificationsForUser(userPublicId, { limit, filters: { status: 'resolved' } });
}

function listInvestigatingSecurityNotificationsForUser(userPublicId, limit = 100) {
  return listSecurityNotificationsForUser(userPublicId, { limit, filters: { status: 'investigating' } });
}

function summarizeSecurityNotificationsForUser(userPublicId, limit = 200) {
  const notifications = listSecurityNotificationsForUser(userPublicId, { limit });
  const openNotifications = notifications.filter((notification) => notification.triageStatus !== 'resolved');
  const countsByTriageStatus = Object.fromEntries(SECURITY_NOTIFICATION_TRIAGE_STATUSES.map((status) => [status, 0]));
  const countsBySeverity = Object.fromEntries(SECURITY_NOTIFICATION_SEVERITIES.map((severity) => [severity, 0]));
  for (const notification of notifications) {
    countsByTriageStatus[notification.triageStatus] = (countsByTriageStatus[notification.triageStatus] || 0) + 1;
    countsBySeverity[notification.severity] = (countsBySeverity[notification.severity] || 0) + 1;
  }
  const rotationRecommended = notifications.filter((notification) => Boolean(notification.recommendedAction)).length;
  const staleSessionRelated = notifications.filter((notification) => notification.sessionPublicId || (notification.driftReasons || []).length > 0).length;
  return {
    counts: {
      total: notifications.length,
      open: openNotifications.length,
      ...countsByTriageStatus,
      highSeverity: countsBySeverity.high || 0,
      mediumSeverity: countsBySeverity.medium || 0,
      lowSeverity: countsBySeverity.low || 0,
      rotationRecommended,
      staleSessionRelated
    },
    severity: countsBySeverity,
    status: openNotifications.length > 0 ? 'attention' : 'healthy',
    recommendations: openNotifications.slice(0, 25).map((notification) => ({
      id: notification.publicId,
      groupPublicId: notification.groupPublicId,
      sessionPublicId: notification.sessionPublicId,
      eventType: notification.eventType,
      severity: notification.severity,
      triageStatus: notification.triageStatus,
      recommendedAction: notification.recommendedAction || null
    }))
  };
}

function getSecureGroupSessionWarningMetadata(session, viewerMembership = null) {
  const isStale = Boolean(session?.staleMemberSnapshot);
  const viewerCanManage = canManageSecureGroupSessions(viewerMembership);
  if (!isStale) {
    return {
      warnings: [],
      warningCodes: [],
      rotationRecommended: false,
      recommendedAction: null,
      viewerCanRotate: false,
      viewerPromptCode: null,
      viewerPrompt: null
    };
  }
  return {
    warnings: ['Membership changed after session creation.'],
    warningCodes: ['membership_drift'],
    rotationRecommended: true,
    recommendedAction: 'Rotate this secure group session before sending additional linked secure messages.',
    viewerCanRotate: viewerCanManage,
    viewerPromptCode: viewerCanManage ? 'rotation_available' : 'rotation_required_contact_admin',
    viewerPrompt: viewerCanManage
      ? 'Group membership has changed. Rotate this secure session.'
      : 'A group administrator must rotate this secure session.'
  };
}

function toSecureGroupSessionView(session, { includeMembers = true, includeEnvelopes = true, viewerMembership = null } = {}) {
  if (!session) return null;
  const group = normalizeGroupRow(findGroupByPublicId.get(session.groupId));
  const members = includeMembers ? getSecureGroupSessionMembers(session.publicId) : [];
  const envelopes = includeEnvelopes ? getSecureGroupEnvelopes(session.publicId) : [];
  const drift = detectSecureGroupSessionDrift(session.publicId);
  if (drift.staleMemberSnapshot) syncSecurityNotificationMetadataForSession(session, drift);
  const warningMetadata = getSecureGroupSessionWarningMetadata({ staleMemberSnapshot: drift.staleMemberSnapshot }, viewerMembership);
  return {
    ...session,
    group: group ? toGroupView(group) : null,
    members,
    envelopes,
    memberSnapshotCount: members.length,
    activeMemberSnapshotUserCount: new Set(members.filter((member) => member.membershipStatus === 'active').map((member) => member.userPublicId)).size,
    envelopeCount: envelopes.length,
    staleMemberSnapshot: drift.staleMemberSnapshot,
    driftReasons: drift.driftReasons,
    activeMemberCount: drift.activeMemberCount,
    sessionSnapshotMemberCount: drift.sessionSnapshotMemberCount,
    sessionSnapshotDeviceCount: drift.sessionSnapshotDeviceCount,
    ...warningMetadata
  };
}

function assertSecureGroupSessionAccess(groupPublicId, sessionPublicId, userPublicId) {
  const access = assertGroupMessagingAccess(groupPublicId, userPublicId, { repairAlignment: true });
  if (!access.ok) return access;
  const session = normalizeSecureGroupSessionRow(findSecureGroupSessionByPublicId.get(sessionPublicId));
  if (!session || session.groupId !== access.group.publicId) return { ok: false, status: 404, error: 'Secure group session not found' };
  return { ok: true, group: access.group, membership: access.membership, alignment: access.alignment, session };
}

function createSecureGroupSessionMetadata(groupPublicId, createdByUserPublicId, { sessionVersion, algorithmSuite, keyAgreementMode, status = 'active', rotationReason = null } = {}) {
  const ensured = ensureGroupConversation(groupPublicId, { repair: true });
  if (!ensured.ok) return ensured;
  const latestSessionVersion = Number(listSecureGroupSessionsByGroupId.all(ensured.group.publicId)[0]?.session_version || 0);
  const nextVersion = sessionVersion || latestSessionVersion + 1;
  const publicId = uuidv4();
  insertSecureGroupSession.run(
    publicId,
    ensured.group.publicId,
    ensured.conversation.publicId,
    nextVersion,
    status,
    algorithmSuite,
    keyAgreementMode,
    createdByUserPublicId,
    status === 'rotated' ? new Date().toISOString() : null,
    status === 'revoked' ? new Date().toISOString() : null,
    rotationReason
  );
  const snapshotRows = getSecureGroupSessionSnapshotRows(ensured.group.publicId);
  for (const row of snapshotRows) {
    insertSecureGroupSessionMember.run(publicId, ensured.group.publicId, row.userPublicId, row.devicePublicId, row.membershipStatus, row.envelopeStatus, null);
    insertSecureGroupEnvelope.run(uuidv4(), publicId, null, row.userPublicId, row.devicePublicId, row.devicePublicId ? 'future_device_key_wrap' : 'group_session_key_sim', row.devicePublicId ? 'generated' : 'pending', algorithmSuite);
  }
  return {
    ok: true,
    group: ensured.group,
    conversation: ensured.conversation,
    secureGroupSession: normalizeSecureGroupSessionRow(findSecureGroupSessionByPublicId.get(publicId))
  };
}

function createSecureGroupMessageEnvelopeMetadata(sessionPublicId, messagePublicId, algorithmSuite) {
  const members = getSecureGroupSessionMembers(sessionPublicId).filter((member) => member.membershipStatus === 'active' && member.envelopeStatus !== 'revoked');
  for (const member of members) {
    insertSecureGroupEnvelope.run(
      uuidv4(),
      sessionPublicId,
      messagePublicId,
      member.userPublicId,
      member.devicePublicId,
      member.devicePublicId ? 'future_device_key_wrap' : 'group_session_key_sim',
      member.devicePublicId ? 'generated' : 'pending',
      algorithmSuite
    );
  }
}

function canTransferGroupOwnership(actorMembership, targetMembership) {
  if (!actorMembership || actorMembership.status !== 'active') return { ok: false, status: 403, error: 'Group access denied' };
  if (actorMembership.role !== 'owner') return { ok: false, status: 403, error: 'Only the current group owner can transfer ownership' };
  if (!targetMembership || targetMembership.status !== 'active') return { ok: false, status: 404, error: 'New owner must be an active group member' };
  if (targetMembership.role === 'owner') return { ok: false, status: 400, error: 'Target user is already an active group owner' };
  return { ok: true };
}

function countGroupOwners(groupPublicId) {
  return Number(countActiveGroupOwners.get(groupPublicId)?.count || 0);
}

function isSoleGroupOwner(groupPublicId, membership) {
  return Boolean(membership && membership.status === 'active' && membership.role === 'owner' && countGroupOwners(groupPublicId) <= 1);
}

function canActorSetGroupRole(actorMembership, targetMembership, nextRole) {
  if (!actorMembership || actorMembership.status !== 'active') return { ok: false, status: 403, error: 'Group access denied' };
  if (!targetMembership || targetMembership.status !== 'active') return { ok: false, status: 404, error: 'Target group member not found' };
  if (!GROUP_MEMBER_MUTABLE_ROLES.includes(nextRole)) return { ok: false, status: 400, error: 'Invalid target group role' };
  if (actorMembership.role === 'owner') return { ok: true };
  if (actorMembership.role === 'admin') {
    if (!['moderator', 'member'].includes(targetMembership.role)) return { ok: false, status: 403, error: 'Admins can only change moderator/member roles' };
    if (!['moderator', 'member'].includes(nextRole)) return { ok: false, status: 403, error: 'Admins can only assign moderator/member roles' };
    return { ok: true };
  }
  return { ok: false, status: 403, error: 'Only group owners or admins can change group roles' };
}

function canActorRemoveGroupMember(actorMembership, targetMembership) {
  if (!actorMembership || actorMembership.status !== 'active') return { ok: false, status: 403, error: 'Group access denied' };
  if (!targetMembership || targetMembership.status !== 'active') return { ok: false, status: 404, error: 'Target group member not found' };
  if (actorMembership.role === 'owner') return { ok: true };
  if (actorMembership.role === 'admin') {
    return ['moderator', 'member'].includes(targetMembership.role)
      ? { ok: true }
      : { ok: false, status: 403, error: 'Admins can only remove moderator/member roles' };
  }
  if (actorMembership.role === 'moderator') {
    return targetMembership.role === 'member'
      ? { ok: true }
      : { ok: false, status: 403, error: 'Moderators can only remove members' };
  }
  return { ok: false, status: 403, error: 'Only group owners, admins, or moderators can remove other members' };
}

function updateGroupMembershipRole(groupPublicId, userPublicId, role) {
  const membership = normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId));
  if (!membership) return null;
  updateGroupMemberByPublicId.run(role, membership.status, membership.joinedAt, membership.leftAt, membership.publicId);
  return normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId));
}

function removeGroupMembership(groupPublicId, userPublicId) {
  const membership = normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId));
  if (!membership) return null;
  updateGroupMemberByPublicId.run(membership.role, 'removed', membership.joinedAt, new Date().toISOString(), membership.publicId);
  return normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId));
}

function upsertGroupMembership(groupPublicId, userPublicId, role = 'member') {
  const existing = normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId));
  const joinedAt = new Date().toISOString();
  if (existing) {
    updateGroupMemberByPublicId.run(role, 'active', joinedAt, null, existing.publicId);
    return normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId));
  }
  const publicId = uuidv4();
  insertGroupMember.run(publicId, groupPublicId, userPublicId, role, 'active');
  return normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId));
}

function admitGroupMembership(groupPublicId, userPublicId, { role = 'member', actorUserPublicId = userPublicId, context = 'group_membership' } = {}) {
  const interaction = actorUserPublicId === userPublicId
    ? { ok: true }
    : assertCanInteract(actorUserPublicId, userPublicId, context);
  if (!interaction.ok) return interaction;
  return { ok: true, membership: upsertGroupMembership(groupPublicId, userPublicId, role) };
}

function leaveGroupMembership(groupPublicId, userPublicId) {
  const membership = normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId));
  if (!membership) return null;
  updateGroupMemberByPublicId.run(membership.role, 'left', membership.joinedAt, new Date().toISOString(), membership.publicId);
  return normalizeGroupMemberRow(findGroupMemberByGroupAndUser.get(groupPublicId, userPublicId));
}

function resolveBlockTarget({ targetUserPublicId, targetUsername }) {
  if (targetUserPublicId) {
    const user = normalizeUserRow(findUserByPublicId.get(targetUserPublicId));
    if (!user) return null;
    return { user, profile: ensureProfileForUserPublicId(user.publicId, { allowLegacyFallback: true }) };
  }

  const usernameValidation = validateProfileUsername(targetUsername);
  if (!usernameValidation.ok) throw new Error(usernameValidation.error);

  const profile = normalizeProfileRow(findProfileByCanonicalUsername.get(usernameValidation.canonicalUsername));
  if (profile) {
    const user = normalizeUserRow(findUserByPublicId.get(profile.userPublicId));
    if (!user) return null;
    return { user, profile };
  }

  const user = normalizeUserRow(findUserByUsername.get(usernameValidation.username));
  if (!user) return null;
  return { user, profile: ensureProfileForUserPublicId(user.publicId, { allowLegacyFallback: true }) };
}

function findBlockRelationship(userA, userB) {
  return normalizeBlockedUserRow(findAnyBlockBetweenUsers.get(userA, userB, userB, userA));
}

function hasBlocked(userA, userB) {
  return !!normalizeBlockedUserRow(findBlockedUserByPair.get(userA, userB));
}

function hasEitherBlocked(userA, userB) {
  return !!findBlockRelationship(userA, userB);
}

function blockedInteractionError(context = 'This interaction') {
  return {
    ok: false,
    status: 403,
    error: `${context} is blocked because one user has blocked the other`
  };
}

function assertCanInteract(userA, userB, context = 'This interaction') {
  if (!hasEitherBlocked(userA, userB)) return { ok: true };
  return blockedInteractionError(context);
}

function setOwnerContactBlockedFlag(ownerUserPublicId, contactUserPublicId, blocked) {
  updateContactBlockedByOwnerAndUser.run(blocked ? 1 : 0, ownerUserPublicId, contactUserPublicId);
}

function upsertAcceptedContacts(userA, userB) {
  const upsertOne = (ownerUserPublicId, contactUserPublicId) => {
    const existing = normalizeContactRow(findContactByOwnerAndUser.get(ownerUserPublicId, contactUserPublicId));
    if (existing) {
      updateContactById.run(
        existing.nickname || null,
        'active',
        existing.favourite ? 1 : 0,
        existing.muted ? 1 : 0,
        existing.blocked ? 1 : 0,
        existing.id
      );
      return normalizeContactRow(findContactByOwnerAndUser.get(ownerUserPublicId, contactUserPublicId));
    }

    insertContact.run(ownerUserPublicId, contactUserPublicId, null, 'active', 0, 0, 0);
    return normalizeContactRow(findContactByOwnerAndUser.get(ownerUserPublicId, contactUserPublicId));
  };

  return [
    upsertOne(userA, userB),
    upsertOne(userB, userA)
  ];
}

function getUserFromToken(token) {
  try {
    const payload = jwt.verify(token, configuredJwtSecret);
    const user = normalizeUserRow(findUserByPublicId.get(payload.sub));
    if (!user || user.status !== 'active' || user.disabledAt) return null;
    return sanitizeUser(user);
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return res.status(401).json({ ok: false, error: 'Authentication required' });
  const user = getUserFromToken(token);
  if (!user) return res.status(401).json({ ok: false, error: 'Invalid or expired access token' });
  req.authUser = user;
  req.accessToken = token;
  next();
}

function optionalAuth(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (token) {
    const user = getUserFromToken(token);
    if (user) {
      req.authUser = user;
      req.accessToken = token;
    }
  }
  next();
}

function hasValidInternalServiceToken(req) {
  const headerToken = req.headers['x-internal-service-token'];
  if (!headerToken || !internalServiceToken) return false;
  const left = Buffer.from(String(headerToken));
  const right = Buffer.from(String(internalServiceToken));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function assertWalletAccess(req, targetUserId, { allowInternalService = false, allowDevFallback = true } = {}) {
  if (req.authUser) {
    if (req.authUser.publicId !== targetUserId) {
      return { ok: false, status: 403, error: 'Wallet access denied for this user' };
    }
    return { ok: true, mode: 'auth_user' };
  }
  if (allowInternalService && hasValidInternalServiceToken(req)) {
    return { ok: true, mode: 'internal_service' };
  }
  if (allowDevFallback && !isProduction) {
    return { ok: true, mode: 'dev_fallback' };
  }
  return { ok: false, status: 401, error: 'Authentication required for wallet access' };
}

function assertProtectedReadAccess(req, { allowInternalService = false, allowDevFallback = true, label = 'access' } = {}) {
  if (req.authUser) return { ok: true, mode: 'auth_user' };
  if (allowInternalService && hasValidInternalServiceToken(req)) return { ok: true, mode: 'internal_service' };
  if (allowDevFallback && !isProduction) return { ok: true, mode: 'dev_fallback' };
  return { ok: false, status: 401, error: `Authentication required for ${label}` };
}

function assertUserScopedAccess(req, targetUserId, { allowInternalService = false, allowDevFallback = true, label = 'access' } = {}) {
  if (req.authUser) {
    if (req.authUser.publicId !== targetUserId) {
      return { ok: false, status: 403, error: `${label} denied for this user` };
    }
    return { ok: true, mode: 'auth_user' };
  }
  if (allowInternalService && hasValidInternalServiceToken(req)) return { ok: true, mode: 'internal_service' };
  if (allowDevFallback && !isProduction) return { ok: true, mode: 'dev_fallback' };
  return { ok: false, status: 401, error: `Authentication required for ${label}` };
}

function assertInternalWriteAccess(req, { label = 'internal write access', allowDevFallback = false } = {}) {
  if (hasValidInternalServiceToken(req)) return { ok: true, mode: 'internal_service' };
  if (allowDevFallback && !isProduction) return { ok: true, mode: 'dev_fallback' };
  return { ok: false, status: 401, error: `Internal service token required for ${label}` };
}

function assertLegacyDeviceAccess(req, deviceRow, { label = 'device access', allowInternalService = true } = {}) {
  const ownerUserPublicId = resolveUserPublicId(deviceRow?.userId);
  if (!ownerUserPublicId) {
    return { ok: false, status: 409, error: 'Device owner is missing or unresolved' };
  }
  return assertUserScopedAccess(req, ownerUserPublicId, { allowInternalService, label });
}

function assertLegacySecureSessionAccess(req, secureSession, { label = 'secure-session access', allowInternalService = true, allowDevFallback = false } = {}) {
  if (req.authUser?.publicId) {
    if (secureSession.senderUserId === req.authUser.publicId || secureSession.recipientUserId === req.authUser.publicId) {
      return { ok: true, mode: 'auth_user' };
    }
    if (secureSession.conversationPublicId) {
      const access = assertConversationAccess(secureSession.conversationPublicId, req.authUser.publicId);
      if (access.ok) return { ok: true, mode: 'auth_user' };
    }
    return { ok: false, status: 403, error: `${label} denied for this user` };
  }
  if (allowInternalService && hasValidInternalServiceToken(req)) return { ok: true, mode: 'internal_service' };
  if (allowDevFallback && !isProduction) return { ok: true, mode: 'dev_fallback' };
  return { ok: false, status: 401, error: `Authentication required for ${label}` };
}

function getUserWalletPublicKeys(userId) {
  const wallet = normalizeWalletRow(getWalletByUserId.get(userId));
  return wallet?.stellarPublicKey ? [wallet.stellarPublicKey] : [];
}

function messageIncludesUser(messageRow, userId) {
  if (!messageRow) return false;
  if (messageRow.sender === userId || messageRow.recipient === userId) return true;
  if (messageRow.conversation_public_id) {
    const membership = normalizeConversationMemberRow(findActiveConversationMember.get(messageRow.conversation_public_id, userId, messageRow.recipient_device_public_id || ''));
    if (membership) return true;
    const anyConversation = listConversationsByUserId.all(userId).some((row) => row.public_id === messageRow.conversation_public_id);
    if (anyConversation) return true;
  }
  if (messageRow.secure_session_public_id) {
    const secureSession = normalizeSecureSessionRow(findSecureSessionByPublicId.get(messageRow.secure_session_public_id));
    if (secureSession && (secureSession.senderUserId === userId || secureSession.recipientUserId === userId)) return true;
  }
  return false;
}

function refreshSecureMessageLifecycleByPublicId(publicId) {
  const row = findMessageByPublicId.get(publicId);
  if (!row || !isSecureMessageRow(row)) return row;
  if (!row.deleted_at && row.expires_at && isExpiredIso(row.expires_at)) {
    markSecureMessageExpiredByPublicId.run(publicId);
    return findMessageByPublicId.get(publicId);
  }
  return row;
}

function cleanupExpiredSecureMessages() {
  const before = db.prepare(`SELECT COUNT(*) AS c FROM messages WHERE secure_mode IS NOT NULL AND deleted_at IS NULL AND expires_at IS NOT NULL AND datetime(expires_at) <= datetime('now')`).get();
  markExpiredSecureMessages.run();
  return Number(before?.c || 0);
}

function transactionIncludesUser(transactionRow, userId) {
  if (!transactionRow) return false;
  const walletKeys = getUserWalletPublicKeys(userId);
  if (walletKeys.includes(transactionRow.from_wallet) || walletKeys.includes(transactionRow.to_wallet)) return true;
  if (transactionRow.related_message_public_id) {
    const messageRow = findMessageByPublicId.get(transactionRow.related_message_public_id);
    if (messageIncludesUser(messageRow, userId)) return true;
  }
  return false;
}

function paymentIntentIncludesUser(paymentIntentRow, userId) {
  if (!paymentIntentRow) return false;
  return paymentIntentRow.senderUserId === userId || paymentIntentRow.recipientUserId === userId;
}

function secureMessageFeeEventIncludesUser(feeEventRow, userId) {
  if (!feeEventRow) return false;
  if (feeEventRow.payerUserId === userId) return true;
  if (feeEventRow.messagePublicId) {
    const messageRow = findMessageByPublicId.get(feeEventRow.messagePublicId);
    if (messageIncludesUser(messageRow, userId)) return true;
  }
  if (feeEventRow.paymentIntentPublicId) {
    const paymentIntent = normalizePaymentIntentRow(findPaymentIntentByPublicId.get(feeEventRow.paymentIntentPublicId));
    if (paymentIntent && paymentIntentIncludesUser(paymentIntent, userId)) return true;
  }
  return false;
}

function getCommercialConfig() {
  return {
    platformTreasuryWallet,
    secureMessageSenderFeeUsd,
    secureMessageReceiverUnlockFeeUsd,
    secureSubIntroPriceUsd,
    secureSubIntroMonths,
    secureSubStandardPriceUsd,
    simulatedOnly: true,
    warning: 'GlowTalk Secure monetisation is accounting-only in this milestone. No custody, no live billing, no mainnet charging.'
  };
}

function createSecureMessageFeeEvent({
  messagePublicId,
  secureSessionPublicId,
  conversationPublicId,
  payerUserId,
  payerRole,
  feeType,
  amountUsd,
  assetCode,
  xlmEquivalentEstimate,
  treasuryWallet,
  paymentIntentPublicId,
  txHash,
  status
}) {
  const publicId = uuidv4();
  const paidAt = status === 'paid' ? new Date().toISOString() : null;
  insertSecureMessageFeeEvent.run(
    publicId,
    messagePublicId || null,
    secureSessionPublicId || null,
    conversationPublicId || null,
    payerUserId,
    payerRole,
    feeType,
    amountUsd,
    assetCode || 'XLM',
    xlmEquivalentEstimate || null,
    treasuryWallet || platformTreasuryWallet,
    paymentIntentPublicId || null,
    txHash || null,
    status,
    paidAt
  );
  return normalizeSecureMessageFeeEventRow(findSecureMessageFeeEventByPublicId.get(publicId));
}

function assertPaymentIntentStatusTransition(currentStatus, nextStatus) {
  const allowed = {
    draft: ['pending_signature', 'failed', 'cancelled'],
    pending_signature: ['submitted', 'failed', 'cancelled'],
    submitted: ['confirmed', 'failed'],
    confirmed: [],
    failed: ['pending_signature'],
    cancelled: []
  };
  return Boolean((allowed[currentStatus] || []).includes(nextStatus));
}

function auditEventIncludesUser(auditRow, userId) {
  if (!auditRow) return false;
  const walletKeys = getUserWalletPublicKeys(userId);
  if (walletKeys.includes(auditRow.sender) || walletKeys.includes(auditRow.recipient)) return true;
  if (auditRow.related_transaction_public_id) {
    const transactionRow = findTransactionByPublicId.get(auditRow.related_transaction_public_id);
    if (transactionIncludesUser(transactionRow, userId)) return true;
  }
  if (auditRow.related_message_public_id) {
    const messageRow = findMessageByPublicId.get(auditRow.related_message_public_id);
    if (messageIncludesUser(messageRow, userId)) return true;
  }
  return false;
}

function createAuthResponse(user, devicePublicId = null) {
  const refreshToken = issueRefreshToken();
  const refreshTokenHash = sha256(refreshToken);
  const sessionPublicId = uuidv4();
  insertAuthSession.run(sessionPublicId, user.publicId, devicePublicId || null, refreshTokenHash, 'active', refreshExpiresAtIso());
  return {
    accessToken: issueAccessToken(user),
    refreshToken,
    authSession: normalizeAuthSessionRow(findAuthSessionByPublicId.get(sessionPublicId)),
    user: sanitizeUser(user)
  };
}

function assertTrustedDevice(devicePublicId, expectedUserId) {
  const device = normalizeDeviceRow(findDeviceByPublicId.get(devicePublicId));
  if (!device) return { error: `device not found: ${devicePublicId}` };
  if (expectedUserId && device.userId !== expectedUserId) return { error: `device ${devicePublicId} does not belong to user ${expectedUserId}` };
  if (device.trustStatus !== 'trusted' || device.revokedAt) return { error: `device ${devicePublicId} is not trusted` };
  return { device };
}

function assertConversationMembership(conversationPublicId, userId, devicePublicId) {
  const member = normalizeConversationMemberRow(findActiveConversationMember.get(conversationPublicId, userId, devicePublicId));
  if (!member) return { error: `device ${devicePublicId} is not an active member of conversation ${conversationPublicId}` };
  return { member };
}

function validateSessionIdentity(data) {
  const conversation = normalizeConversationRow(findConversationByPublicId.get(data.conversationPublicId));
  if (!conversation) return { error: 'conversationPublicId not found' };
  const senderDeviceCheck = assertTrustedDevice(data.senderDevicePublicId, data.senderUserId);
  if (senderDeviceCheck.error) return senderDeviceCheck;
  const recipientDeviceCheck = assertTrustedDevice(data.recipientDevicePublicId, data.recipientUserId);
  if (recipientDeviceCheck.error) return recipientDeviceCheck;
  const senderMembership = assertConversationMembership(data.conversationPublicId, data.senderUserId, data.senderDevicePublicId);
  if (senderMembership.error) return senderMembership;
  const recipientMembership = assertConversationMembership(data.conversationPublicId, data.recipientUserId, data.recipientDevicePublicId);
  if (recipientMembership.error) return recipientMembership;
  return {
    conversation,
    senderDevice: senderDeviceCheck.device,
    recipientDevice: recipientDeviceCheck.device
  };
}

function validateSecureSessionKeyAgreementMode(data, identity) {
  if ((data.keyAgreementMode || identity?.keyAgreementMode) !== 'device_x25519_hkdf_v1') return { ok: true };
  if (!isX25519PublicKey(identity.senderDevice?.publicEncryptionKey)) {
    return { error: `sender device ${identity.senderDevice?.publicId || data.senderDevicePublicId} does not expose an x25519 public encryption key` };
  }
  if (!isX25519PublicKey(identity.recipientDevice?.publicEncryptionKey)) {
    return { error: `recipient device ${identity.recipientDevice?.publicId || data.recipientDevicePublicId} does not expose an x25519 public encryption key` };
  }
  return { ok: true };
}

function hydrateSecureSession(publicId) {
  expireSecureSessionIfNeeded.run(publicId);
  const row = findSecureSessionByPublicId.get(publicId);
  if (!row) return null;
  const normalized = normalizeSecureSessionRow(row);
  if (normalized && normalized.healthState !== row.health_state) {
    updateSecureSessionLifecycleByPublicId.run(
      normalized.healthState,
      normalized.messageCount,
      normalized.sentMessageCount,
      normalized.decryptedMessageCount,
      normalized.lastUsedAt,
      normalized.rotationDueAt,
      publicId
    );
    return normalizeSecureSessionRow(findSecureSessionByPublicId.get(publicId));
  }
  return normalized;
}

function hydrateSecureSessionList(conversationPublicId) {
  return listSecureSessionsByConversation.all(conversationPublicId).map((row) => hydrateSecureSession(row.public_id)).filter(Boolean);
}

function secureSessionLineage(secureSession) {
  if (!secureSession) return null;
  const rootId = secureSession.rotationParentSessionPublicId || secureSession.publicId;
  const chain = listSecureSessionsByConversation.all(secureSession.conversationPublicId)
    .map(normalizeSecureSessionRow)
    .filter((session) => session && (session.rotationParentSessionPublicId === rootId || session.publicId === rootId))
    .sort((a, b) => Number(a.sessionVersion || 0) - Number(b.sessionVersion || 0))
    .map((session) => ({
      publicId: session.publicId,
      sessionVersion: session.sessionVersion,
      status: session.status,
      healthState: session.healthState,
      createdAt: session.createdAt,
      rotatedAt: session.rotatedAt,
      rotatedFromSessionPublicId: session.rotatedFromSessionPublicId,
      rotatedToSessionPublicId: session.rotatedToSessionPublicId
    }));
  return { rootSessionPublicId: rootId, chain };
}

function toSecureSessionResponse(secureSession) {
  if (!secureSession) return null;
  return {
    ...secureSession,
    lineage: secureSessionLineage(secureSession)
  };
}

function assertUsableSecureSessionForSend(secureSession, purpose = 'use') {
  if (!secureSession) return { error: `Secure session not found for ${purpose}` };
  if (secureSession.effectiveStatus !== 'active') return { error: `secure session is not active (${secureSession.effectiveStatus})` };
  if (secureSession.recoveryState === 'revoked_device') return { error: 'secure session is blocked because one participant device is revoked or untrusted' };
  if (secureSession.healthState === 'compromised') return { error: `secure session is compromised (${secureSession.publicId})` };
  return { ok: true };
}

function assertUsableSecureSessionForDecrypt(secureSession, purpose = 'decrypt') {
  if (!secureSession) return { error: `Secure session not found for ${purpose}` };
  if (secureSession.healthState === 'compromised') return { error: `secure session is compromised (${secureSession.publicId})` };
  if (secureSession.effectiveStatus === 'revoked') return { error: `secure session is revoked (${secureSession.publicId})` };
  if (secureSession.effectiveStatus === 'expired') return { error: `secure session is expired (${secureSession.publicId})` };
  if (secureSession.healthState === 'expired') return { error: `secure session is expired (${secureSession.publicId})` };
  if (secureSession.recoveryState === 'revoked_device') return { error: 'secure session is blocked because one participant device is revoked or untrusted' };
  return { ok: true };
}

function recordSecureSessionUsage(publicId, { sentIncrement = 0, decryptedIncrement = 0, usedAt = new Date().toISOString() } = {}) {
  const current = hydrateSecureSession(publicId);
  if (!current) return null;
  const sentMessageCount = current.sentMessageCount + Number(sentIncrement || 0);
  const decryptedMessageCount = current.decryptedMessageCount + Number(decryptedIncrement || 0);
  const messageCount = sentMessageCount + decryptedMessageCount;
  const healthState = deriveSecureSessionHealthState({
    ...current,
    health_state: current.healthState,
    message_count: messageCount,
    sent_message_count: sentMessageCount,
    decrypted_message_count: decryptedMessageCount,
    last_used_at: usedAt,
    rotation_due_at: current.rotationDueAt,
    rotation_message_limit: current.rotationMessageLimit,
    rotation_interval_hours: current.rotationIntervalHours,
    expires_at: current.expiresAt,
    revoked_reason: current.revokedReason,
    rotation_reason: current.rotationReason
  });
  updateSecureSessionLifecycleByPublicId.run(
    healthState,
    messageCount,
    sentMessageCount,
    decryptedMessageCount,
    usedAt,
    current.rotationDueAt,
    publicId
  );
  return hydrateSecureSession(publicId);
}

function shouldAutoRotateSecureSession(secureSession) {
  if (!secureSession || secureSession.effectiveStatus !== 'active' || secureSession.healthState === 'compromised') return null;
  if (secureSession.rotationDueAt && isExpiredIso(secureSession.rotationDueAt)) {
    return { rotationType: 'time_based', rotationReason: 'Automatic time-based secure session rotation', trigger: 'rotation_due_at' };
  }
  if (secureSession.rotationMessageLimit && secureSession.messageCount >= secureSession.rotationMessageLimit) {
    return { rotationType: 'message_count', rotationReason: 'Automatic message-count secure session rotation', trigger: 'message_count' };
  }
  return null;
}

function rotateSecureSessionLifecycle(existing, { rotationType, rotationReason, senderDevicePublicId, recipientDevicePublicId, expiresAt, rotationIntervalHours, rotationMessageLimit } = {}) {
  const nextVersion = Number(existing.sessionVersion) + 1;
  const newPublicId = uuidv4();
  const nextRotationIntervalHours = rotationIntervalHours || existing.rotationIntervalHours || null;
  const nextRotationDueAt = nextRotationIntervalHours ? addHoursIso(nextRotationIntervalHours) : null;
  const nextRotationMessageLimit = normalizeRotationMessageLimit(rotationMessageLimit ?? existing.rotationMessageLimit);
  markSecureSessionRotated.run(newPublicId, `rotated:${rotationType}:${rotationReason}`, rotationReason, existing.publicId);
  insertSecureSession.run(
    newPublicId,
    existing.conversationPublicId,
    existing.conversationPublicId,
    existing.senderUserId,
    existing.recipientUserId,
    senderDevicePublicId || existing.senderDevicePublicId,
    recipientDevicePublicId || existing.recipientDevicePublicId,
    existing.sessionMode,
    nextVersion,
    existing.algorithmSuite,
    existing.keyAgreementMode,
    'active',
    existing.rotationParentSessionPublicId || existing.publicId,
    senderDevicePublicId || existing.senderDevicePublicId,
    existing.establishmentMethod || existing.keyAgreementMode,
    nextRotationIntervalHours,
    nextRotationMessageLimit,
    rotationReason,
    'healthy',
    0,
    0,
    0,
    null,
    nextRotationDueAt,
    null,
    existing.publicId,
    null,
    null,
    expiresAt || existing.expiresAt || null
  );
  return {
    oldSession: hydrateSecureSession(existing.publicId),
    newSession: hydrateSecureSession(newPublicId),
    oldSessionPublicId: existing.publicId,
    newSessionPublicId: newPublicId,
    sessionVersion: nextVersion,
    rotationType,
    rotationReason
  };
}

function maybeAutoRotateSecureSession(publicId) {
  const current = hydrateSecureSession(publicId);
  if (!current) return null;
  const trigger = shouldAutoRotateSecureSession(current);
  if (!trigger) return null;
  return rotateSecureSessionLifecycle(current, trigger);
}

function resolveSecureMessageSessionData(input) {
  if (input.secureSessionPublicId) {
    let secureSession = hydrateSecureSession(input.secureSessionPublicId);
    if (!secureSession) return { error: 'secureSessionPublicId not found' };
    const autoRotation = shouldAutoRotateSecureSession(secureSession);
    if (autoRotation) {
      rotateSecureSessionLifecycle(secureSession, autoRotation);
      secureSession = hydrateSecureSession(findSecureSessionByPublicId.get(secureSession.publicId)?.rotated_to_session_public_id || secureSession.publicId);
    }
    const usability = assertUsableSecureSessionForSend(secureSession, 'secure-message simulation');
    if (usability.error) return { error: usability.error };
    const identityCheck = validateSessionIdentity({
      conversationPublicId: secureSession.conversationPublicId,
      senderUserId: secureSession.senderUserId,
      recipientUserId: secureSession.recipientUserId,
      senderDevicePublicId: secureSession.senderDevicePublicId,
      recipientDevicePublicId: secureSession.recipientDevicePublicId
    });
    if (identityCheck.error) return identityCheck;
    if (secureSession.senderUserId !== input.sender || secureSession.recipientUserId !== input.recipient) {
      return { error: 'secure session sender/recipient mismatch' };
    }
    return {
      secureSession,
      conversationPublicId: secureSession.conversationPublicId,
      senderDevicePublicId: secureSession.senderDevicePublicId,
      recipientDevicePublicId: secureSession.recipientDevicePublicId,
      sessionMode: mapSessionModeToMessageMode(secureSession.sessionMode),
      sessionVersion: secureSession.sessionVersion,
      algorithmSuite: secureSession.algorithmSuite,
      keyAgreementMode: secureSession.keyAgreementMode
    };
  }

  return {
    secureSession: null,
    conversationPublicId: input.conversationPublicId || input.conversationId,
    senderDevicePublicId: input.senderDevicePublicId || null,
    recipientDevicePublicId: input.recipientDevicePublicId || null,
    sessionMode: input.sessionMode,
    sessionVersion: input.sessionVersion || 1,
    algorithmSuite: input.algorithmSuite || 'AES-256-GCM-HKDF-SHA256',
    keyAgreementMode: input.keyAgreementMode || 'dev_shared_secret_sim'
  };
}

function resolveGroupSecureMessageSessionData(input) {
  if (input.secureGroupSessionPublicId) {
    const secureGroupSession = normalizeSecureGroupSessionRow(findSecureGroupSessionByPublicId.get(input.secureGroupSessionPublicId));
    if (!secureGroupSession) return { error: 'secureGroupSessionPublicId not found' };
    if (secureGroupSession.status !== 'active') return { error: `secure group session is not active (${secureGroupSession.status})` };
    if (secureGroupSession.groupId !== input.groupPublicId) return { error: 'secure group session group mismatch' };
    if (secureGroupSession.conversationPublicId !== input.conversationPublicId) return { error: 'secure group session conversation mismatch for this group backing conversation' };
    if (!isSecureGroupSessionMemberActiveForUser(secureGroupSession.publicId, input.senderUserPublicId)) {
      return { error: 'sender is not an active secure group session member' };
    }
    const drift = detectSecureGroupSessionDrift(secureGroupSession.publicId);
    if (drift.staleMemberSnapshot && !input.allowStaleSession) {
      return {
        error: 'Secure group session membership has changed. Rotate the session before sending new linked secure messages.',
        errorCode: 'secure_group_session_stale_rotation_required',
        driftReasons: drift.driftReasons
      };
    }
    return {
      secureSession: null,
      secureGroupSession,
      secureGroupSessionDrift: drift,
      senderDevicePublicId: input.senderDevicePublicId || null,
      recipientDevicePublicId: null,
      sessionMode: input.sessionMode,
      sessionVersion: secureGroupSession.sessionVersion,
      algorithmSuite: secureGroupSession.algorithmSuite,
      keyAgreementMode: secureGroupSession.keyAgreementMode
    };
  }

  if (input.secureSessionPublicId) {
    const secureSession = hydrateSecureSession(input.secureSessionPublicId);
    if (!secureSession) return { error: 'secureSessionPublicId not found' };
    const usability = assertUsableSecureSessionForSend(secureSession, 'group secure-message simulation');
    if (usability.error) return { error: usability.error };
    const identityCheck = validateSessionIdentity({
      conversationPublicId: secureSession.conversationPublicId,
      senderUserId: secureSession.senderUserId,
      recipientUserId: secureSession.recipientUserId,
      senderDevicePublicId: secureSession.senderDevicePublicId,
      recipientDevicePublicId: secureSession.recipientDevicePublicId
    });
    if (identityCheck.error) return identityCheck;
    if (secureSession.conversationPublicId !== input.conversationPublicId) {
      return { error: 'secure session conversation mismatch for this group backing conversation' };
    }
    if (secureSession.senderUserId !== input.senderUserPublicId) {
      return { error: 'secure session sender mismatch for this group secure message' };
    }
    return {
      secureSession,
      secureGroupSession: null,
      secureGroupSessionDrift: null,
      senderDevicePublicId: secureSession.senderDevicePublicId,
      recipientDevicePublicId: null,
      sessionMode: mapSessionModeToMessageMode(secureSession.sessionMode),
      sessionVersion: secureSession.sessionVersion,
      algorithmSuite: secureSession.algorithmSuite,
      keyAgreementMode: secureSession.keyAgreementMode
    };
  }

  return {
    secureSession: null,
    secureGroupSession: null,
    secureGroupSessionDrift: null,
    senderDevicePublicId: input.senderDevicePublicId || null,
    recipientDevicePublicId: null,
    sessionMode: input.sessionMode,
    sessionVersion: input.sessionVersion || 1,
    algorithmSuite: input.algorithmSuite || 'AES-256-GCM-HKDF-SHA256',
    keyAgreementMode: input.keyAgreementMode || 'dev_shared_secret_sim'
  };
}

function upsertTransaction(data) {
  const existing = data.stellarOperationId
    ? findTransactionByOperationId.get(data.stellarOperationId)
    : findTransactionByTxHash.get(data.txHash);

  if (existing) {
    updateTransactionByPublicId.run(
      data.txHash,
      data.stellarOperationId || null,
      data.fromWallet,
      data.toWallet,
      data.amount,
      data.assetCode,
      data.memo || null,
      data.status,
      data.relatedMessagePublicId || null,
      data.relatedAuditEventPublicId || null,
      data.confirmedAt || null,
      existing.public_id
    );
    return { created: false, row: findTransactionByPublicId.get(existing.public_id) };
  }

  const publicId = uuidv4();
  insertTransaction.run(
    publicId,
    data.txHash,
    data.stellarOperationId || null,
    data.fromWallet,
    data.toWallet,
    data.amount,
    data.assetCode,
    data.memo || null,
    data.status,
    data.relatedMessagePublicId || null,
    data.relatedAuditEventPublicId || null,
    data.confirmedAt || null
  );
  return { created: true, row: findTransactionByPublicId.get(publicId) };
}

app.get('/', (_req, res) => res.json({ ok: true, service: 'glowtalk-micro', host, port, db: { connected: dbHealth().connected, file: path.basename(dbPath) } }));
app.get('/status', (_req, res) => res.json(buildStatusPayload()));
app.get('/health', (_req, res) => res.json(buildStatusPayload()));

app.post('/auth/register', async (req, res) => {
  const parsed = authRegisterSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid auth register payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const usernameValidation = validateProfileUsername(data.username);
  if (!usernameValidation.ok) return res.status(400).json({ ok: false, error: usernameValidation.error });
  if (findUserByEmail.get(data.email)) return res.status(409).json({ ok: false, error: 'Email already registered' });
  if (findUserByUsername.get(data.username)) return res.status(409).json({ ok: false, error: 'Username already registered' });
  const publicId = uuidv4();
  const passwordHash = await bcrypt.hash(data.password, 10);
  insertUser.run(publicId, data.email, data.username, data.displayName, passwordHash, 'active');
  const user = normalizeUserRow(findUserByPublicId.get(publicId));
  try {
    createProfileForUser(user);
  } catch (error) {
    return res.status(400).json({ ok: false, error: `Profile creation failed: ${error.message}` });
  }
  const auth = createAuthResponse(user, null);
  logger.info({ publicId, username: data.username }, 'user registered');
  return res.status(201).json({ ok: true, accessToken: auth.accessToken, refreshToken: auth.refreshToken, authSession: auth.authSession, user: auth.user });
});

app.post('/auth/login', authLoginLimiter, async (req, res) => {
  const parsed = authLoginSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid auth login payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const user = getUserByEmailOrUsername(data.emailOrUsername);
  if (!user) return res.status(401).json({ ok: false, error: 'Invalid credentials' });
  if (user.status !== 'active' || user.disabledAt) return res.status(403).json({ ok: false, error: 'User is not active' });
  const passwordOk = await bcrypt.compare(data.password, user.passwordHash || '');
  if (!passwordOk) return res.status(401).json({ ok: false, error: 'Invalid credentials' });
  if (data.devicePublicId) {
    const device = normalizeDeviceRow(findDeviceByPublicId.get(data.devicePublicId));
    if (!device || device.userId !== user.publicId) {
      return res.status(400).json({ ok: false, error: 'devicePublicId does not belong to this user identity' });
    }
  }
  const auth = createAuthResponse(user, data.devicePublicId || null);
  return res.json({ ok: true, accessToken: auth.accessToken, refreshToken: auth.refreshToken, authSession: auth.authSession, user: auth.user });
});

app.post('/auth/refresh', (req, res) => {
  const parsed = authRefreshSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid auth refresh payload', issues: parsed.error.flatten() });
  const refreshTokenHash = sha256(parsed.data.refreshToken);
  const session = normalizeAuthSessionRow(findAuthSessionByRefreshTokenHash.get(refreshTokenHash));
  if (!session) return res.status(401).json({ ok: false, error: 'Refresh session not found' });
  if (session.status !== 'active' || session.revokedAt || isExpiredIso(session.expiresAt)) {
    return res.status(401).json({ ok: false, error: 'Refresh session is not active' });
  }
  const user = normalizeUserRow(findUserByPublicId.get(session.userPublicId));
  if (!user || user.status !== 'active' || user.disabledAt) return res.status(401).json({ ok: false, error: 'User is not active' });
  return res.json({ ok: true, accessToken: issueAccessToken(user), refreshToken: parsed.data.refreshToken, user: sanitizeUser(user) });
});

app.post('/auth/logout', optionalAuth, (req, res) => {
  const parsed = authLogoutSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid auth logout payload', issues: parsed.error.flatten() });
  if (parsed.data.refreshToken) {
    revokeAuthSessionByRefreshTokenHash.run(sha256(parsed.data.refreshToken));
  }
  return res.json({ ok: true, loggedOut: true });
});

app.get('/auth/me', requireAuth, (req, res) => {
  return res.json({ ok: true, user: req.authUser });
});

app.get('/profile/:username', optionalAuth, (req, res) => {
  const validation = validateProfileUsername(req.params.username);
  if (!validation.ok) return res.status(400).json({ ok: false, error: validation.error });
  const profile = normalizeProfileRow(findProfileByCanonicalUsername.get(validation.canonicalUsername));
  if (!profile) return res.status(404).json({ ok: false, error: 'Profile not found' });
  const isOwner = req.authUser?.publicId === profile.userPublicId;
  if (!isOwner && profile.discoverability !== 'public') {
    return res.status(403).json({ ok: false, error: 'Profile is not publicly discoverable' });
  }
  return res.json({ ok: true, profile: toPublicProfile(profile) });
});

app.get('/profile/user/:userPublicId', optionalAuth, (req, res) => {
  const user = normalizeUserRow(findUserByPublicId.get(req.params.userPublicId));
  if (!user) return res.status(404).json({ ok: false, error: 'User not found' });

  let profile;
  try {
    profile = ensureProfileForUserPublicId(req.params.userPublicId, { allowLegacyFallback: true });
  } catch (error) {
    return res.status(500).json({ ok: false, error: `Profile bootstrap failed: ${error.message}` });
  }

  if (!profile) return res.status(404).json({ ok: false, error: 'Profile not found' });
  const isOwner = req.authUser?.publicId === req.params.userPublicId;
  return res.json({ ok: true, profile: isOwner ? profile : toPublicProfile(profile) });
});

app.post('/profile/update', requireAuth, (req, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid profile update payload', issues: parsed.error.flatten() });

  const user = normalizeUserRow(findUserByPublicId.get(req.authUser.publicId));
  if (!user) return res.status(404).json({ ok: false, error: 'User not found' });

  let profile;
  try {
    profile = ensureProfileForUserPublicId(req.authUser.publicId, { allowLegacyFallback: true });
  } catch (error) {
    return res.status(500).json({ ok: false, error: `Profile bootstrap failed: ${error.message}` });
  }

  const data = parsed.data;
  let nextUsername = profile.username;
  let nextCanonicalUsername = profile.canonicalUsername;
  if (typeof data.username === 'string') {
    const usernameValidation = validateProfileUsername(data.username);
    if (!usernameValidation.ok) return res.status(400).json({ ok: false, error: usernameValidation.error });
    const existingUser = normalizeUserRow(findUserByUsername.get(usernameValidation.username));
    if (existingUser && existingUser.publicId !== user.publicId) return res.status(409).json({ ok: false, error: 'Username already registered' });
    const existingProfile = normalizeProfileRow(findProfileByCanonicalUsername.get(usernameValidation.canonicalUsername));
    if (existingProfile && existingProfile.userPublicId !== user.publicId) return res.status(409).json({ ok: false, error: 'Username already registered' });
    nextUsername = usernameValidation.username;
    nextCanonicalUsername = usernameValidation.canonicalUsername;
  }

  const nextDisplayName = Object.prototype.hasOwnProperty.call(data, 'displayName') ? data.displayName : profile.displayName;
  const nextProfilePhotoUrl = Object.prototype.hasOwnProperty.call(data, 'profilePhotoUrl') ? (data.profilePhotoUrl || null) : (profile.profilePhotoUrl || null);
  const nextBio = Object.prototype.hasOwnProperty.call(data, 'bio') ? (data.bio || null) : (profile.bio || null);
  const nextStatusText = Object.prototype.hasOwnProperty.call(data, 'statusText') ? (data.statusText || null) : (profile.statusText || null);
  const nextDiscoverability = data.discoverability || profile.discoverability;
  const nextWalletVisibility = data.walletVisibility || profile.walletVisibility;
  const nextLastSeenVisibility = data.lastSeenVisibility || profile.lastSeenVisibility;

  updateProfileByPublicId.run(
    nextUsername,
    nextCanonicalUsername,
    nextDisplayName,
    nextProfilePhotoUrl,
    nextBio,
    nextStatusText,
    nextDiscoverability,
    nextWalletVisibility,
    nextLastSeenVisibility,
    profile.publicId
  );
  updateUserProfileIdentityByPublicId.run(nextUsername, nextDisplayName, user.publicId);

  return res.json({ ok: true, profile: normalizeProfileRow(findProfileByPublicId.get(profile.publicId)) });
});

app.post('/contacts/request', requireAuth, (req, res) => {
  const parsed = contactRequestCreateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact request payload', issues: parsed.error.flatten() });

  let recipient;
  try {
    recipient = resolveUserByProfileReference(parsed.data);
  } catch (error) {
    return res.status(400).json({ ok: false, error: error.message });
  }

  if (!recipient?.user) return res.status(404).json({ ok: false, error: 'Recipient not found' });
  if (recipient.user.publicId === req.authUser.publicId) return res.status(400).json({ ok: false, error: 'Cannot send a contact request to yourself' });
  if (!canReceiveContactRequest(recipient.profile)) return res.status(403).json({ ok: false, error: 'Recipient is not accepting contact requests' });

  const interactionCheck = assertCanInteract(req.authUser.publicId, recipient.user.publicId, 'Contact request');
  if (!interactionCheck.ok) return res.status(interactionCheck.status).json({ ok: false, error: 'Contact request blocked by block list' });

  const existingPending = normalizeContactRequestRow(findPendingContactRequestBetweenUsers.get(
    req.authUser.publicId,
    recipient.user.publicId,
    recipient.user.publicId,
    req.authUser.publicId
  ));
  if (existingPending) return res.status(409).json({ ok: false, error: 'A pending contact request already exists between these users' });

  if (contactsTableExists) {
    const existingContact = findExistingActiveContactByPair.get(
      req.authUser.publicId,
      recipient.user.publicId,
      recipient.user.publicId,
      req.authUser.publicId
    );
    if (existingContact) return res.status(409).json({ ok: false, error: 'Users are already contacts' });
  }

  insertContactRequest.run(req.authUser.publicId, recipient.user.publicId, 'pending');
  const created = normalizeContactRequestRow(findPendingContactRequestBetweenUsers.get(
    req.authUser.publicId,
    recipient.user.publicId,
    recipient.user.publicId,
    req.authUser.publicId
  ));
  return res.status(201).json({ ok: true, contactRequest: toContactRequestView(created, req.authUser.publicId) });
});

app.get('/contacts/requests/incoming', requireAuth, (req, res) => {
  const requests = listIncomingContactRequestsByUserId.all(req.authUser.publicId)
    .map(normalizeContactRequestRow)
    .map((row) => toContactRequestView(row, req.authUser.publicId));
  return res.json({ ok: true, contactRequests: requests });
});

app.get('/contacts/requests/outgoing', requireAuth, (req, res) => {
  const requests = listOutgoingContactRequestsByUserId.all(req.authUser.publicId)
    .map(normalizeContactRequestRow)
    .map((row) => toContactRequestView(row, req.authUser.publicId));
  return res.json({ ok: true, contactRequests: requests });
});

app.post('/contacts/request/accept', requireAuth, (req, res) => {
  const parsed = contactRequestActionSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact request accept payload', issues: parsed.error.flatten() });
  const request = normalizeContactRequestRow(findContactRequestById.get(parsed.data.id));
  if (!request) return res.status(404).json({ ok: false, error: 'Contact request not found' });
  if (request.recipientUserPublicId !== req.authUser.publicId) return res.status(403).json({ ok: false, error: 'Only the recipient can accept this contact request' });
  if (request.status !== 'pending') return res.status(409).json({ ok: false, error: `Only pending contact requests can be accepted (current: ${request.status})` });
  if (!assertCanInteract(request.senderUserPublicId, request.recipientUserPublicId, 'Contact request acceptance').ok) return res.status(403).json({ ok: false, error: 'Cannot accept a contact request while either user has blocked the other' });

  try {
    db.exec('BEGIN');
    updateContactRequestStatusById.run('accepted', new Date().toISOString(), request.id);
    upsertAcceptedContacts(request.senderUserPublicId, request.recipientUserPublicId);
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    return res.status(500).json({ ok: false, error: `Failed to accept contact request: ${error.message}` });
  }

  return res.json({ ok: true, contactRequest: toContactRequestView(normalizeContactRequestRow(findContactRequestById.get(request.id)), req.authUser.publicId) });
});

app.post('/contacts/request/reject', requireAuth, (req, res) => {
  const parsed = contactRequestActionSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact request reject payload', issues: parsed.error.flatten() });
  const request = normalizeContactRequestRow(findContactRequestById.get(parsed.data.id));
  if (!request) return res.status(404).json({ ok: false, error: 'Contact request not found' });
  if (request.recipientUserPublicId !== req.authUser.publicId) return res.status(403).json({ ok: false, error: 'Only the recipient can reject this contact request' });
  if (request.status !== 'pending') return res.status(409).json({ ok: false, error: `Only pending contact requests can be rejected (current: ${request.status})` });
  updateContactRequestStatusById.run('rejected', new Date().toISOString(), request.id);
  return res.json({ ok: true, contactRequest: toContactRequestView(normalizeContactRequestRow(findContactRequestById.get(request.id)), req.authUser.publicId) });
});

app.post('/contacts/request/cancel', requireAuth, (req, res) => {
  const parsed = contactRequestActionSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact request cancel payload', issues: parsed.error.flatten() });
  const request = normalizeContactRequestRow(findContactRequestById.get(parsed.data.id));
  if (!request) return res.status(404).json({ ok: false, error: 'Contact request not found' });
  if (request.senderUserPublicId !== req.authUser.publicId) return res.status(403).json({ ok: false, error: 'Only the sender can cancel this contact request' });
  if (request.status !== 'pending') return res.status(409).json({ ok: false, error: `Only pending contact requests can be cancelled (current: ${request.status})` });
  updateContactRequestStatusById.run('cancelled', new Date().toISOString(), request.id);
  return res.json({ ok: true, contactRequest: toContactRequestView(normalizeContactRequestRow(findContactRequestById.get(request.id)), req.authUser.publicId) });
});

app.post('/contacts/block', requireAuth, (req, res) => {
  const parsed = contactBlockActionSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact block payload', issues: parsed.error.flatten() });

  let target;
  try {
    target = resolveBlockTarget(parsed.data);
  } catch (error) {
    return res.status(400).json({ ok: false, error: error.message });
  }

  if (!target?.user) return res.status(404).json({ ok: false, error: 'User not found' });
  if (target.user.publicId === req.authUser.publicId) return res.status(400).json({ ok: false, error: 'Cannot block yourself' });

  const existing = normalizeBlockedUserRow(findBlockedUserByPair.get(req.authUser.publicId, target.user.publicId));
  if (existing) return res.json({ ok: true, created: false, blockedUser: toBlockedUserView(existing) });

  const publicId = uuidv4();
  insertBlockedUser.run(publicId, req.authUser.publicId, target.user.publicId, parsed.data.reason || null);
  setOwnerContactBlockedFlag(req.authUser.publicId, target.user.publicId, true);
  const created = normalizeBlockedUserRow(findBlockedUserByPair.get(req.authUser.publicId, target.user.publicId));
  return res.status(201).json({ ok: true, created: true, blockedUser: toBlockedUserView(created) });
});

app.post('/contacts/unblock', requireAuth, (req, res) => {
  const parsed = contactBlockActionSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact unblock payload', issues: parsed.error.flatten() });

  let target;
  try {
    target = resolveBlockTarget(parsed.data);
  } catch (error) {
    return res.status(400).json({ ok: false, error: error.message });
  }

  if (!target?.user) return res.status(404).json({ ok: false, error: 'User not found' });
  if (target.user.publicId === req.authUser.publicId) return res.status(400).json({ ok: false, error: 'Cannot unblock yourself' });

  const existing = normalizeBlockedUserRow(findBlockedUserByPair.get(req.authUser.publicId, target.user.publicId));
  if (!existing) return res.json({ ok: true, removed: false, blockedUserPublicId: target.user.publicId });

  deleteBlockedUserById.run(existing.id);
  setOwnerContactBlockedFlag(req.authUser.publicId, target.user.publicId, false);
  return res.json({ ok: true, removed: true, blockedUserPublicId: target.user.publicId });
});

app.get('/contacts/blocked', requireAuth, (req, res) => {
  const blockedUsers = listBlockedUsersByBlockerUserId.all(req.authUser.publicId)
    .map(normalizeBlockedUserRow)
    .map(toBlockedUserView);
  return res.json({ ok: true, blockedUsers });
});

app.get('/contacts', requireAuth, (req, res) => {
  const contacts = listActiveContactsByOwnerUserId.all(req.authUser.publicId)
    .map(normalizeContactRow)
    .map(toContactView);
  return res.json({ ok: true, contacts });
});

app.get('/contacts/:userPublicId', requireAuth, (req, res) => {
  const parsed = contactUserActionSchema.safeParse({ userPublicId: req.params.userPublicId });
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact user id', issues: parsed.error.flatten() });
  const contact = normalizeContactRow(findContactByOwnerAndUser.get(req.authUser.publicId, parsed.data.userPublicId));
  if (!contact || contact.status !== 'active') return res.status(404).json({ ok: false, error: 'Contact not found' });
  return res.json({ ok: true, contact: toContactView(contact) });
});

function mutateContact(req, res, userPublicId, mutator) {
  const contact = normalizeContactRow(findContactByOwnerAndUser.get(req.authUser.publicId, userPublicId));
  if (!contact || contact.status !== 'active') return res.status(404).json({ ok: false, error: 'Contact not found' });
  const next = mutator(contact);
  if (!CONTACT_STATUSES.includes(next.status)) return res.status(400).json({ ok: false, error: 'Invalid contact status transition' });
  updateContactById.run(
    Object.prototype.hasOwnProperty.call(next, 'nickname') ? next.nickname : (contact.nickname || null),
    next.status,
    next.favourite ? 1 : 0,
    next.muted ? 1 : 0,
    next.blocked ? 1 : 0,
    contact.id
  );
  return res.json({ ok: true, contact: toContactView(normalizeContactRow(findContactByOwnerAndUser.get(req.authUser.publicId, userPublicId))) });
}

app.post('/contacts/:userPublicId/remove', requireAuth, (req, res) => {
  const parsed = contactUserActionSchema.safeParse({ userPublicId: req.params.userPublicId });
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact user id', issues: parsed.error.flatten() });
  return mutateContact(req, res, parsed.data.userPublicId, (contact) => ({ ...contact, status: 'removed' }));
});

app.post('/contacts/:userPublicId/mute', requireAuth, (req, res) => {
  const parsed = contactUserActionSchema.safeParse({ userPublicId: req.params.userPublicId });
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact user id', issues: parsed.error.flatten() });
  return mutateContact(req, res, parsed.data.userPublicId, (contact) => ({ ...contact, muted: true }));
});

app.post('/contacts/:userPublicId/unmute', requireAuth, (req, res) => {
  const parsed = contactUserActionSchema.safeParse({ userPublicId: req.params.userPublicId });
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact user id', issues: parsed.error.flatten() });
  return mutateContact(req, res, parsed.data.userPublicId, (contact) => ({ ...contact, muted: false }));
});

app.post('/contacts/:userPublicId/favourite', requireAuth, (req, res) => {
  const parsed = contactUserActionSchema.safeParse({ userPublicId: req.params.userPublicId });
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact user id', issues: parsed.error.flatten() });
  return mutateContact(req, res, parsed.data.userPublicId, (contact) => ({ ...contact, favourite: true }));
});

app.post('/contacts/:userPublicId/unfavourite', requireAuth, (req, res) => {
  const parsed = contactUserActionSchema.safeParse({ userPublicId: req.params.userPublicId });
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact user id', issues: parsed.error.flatten() });
  return mutateContact(req, res, parsed.data.userPublicId, (contact) => ({ ...contact, favourite: false }));
});

app.post('/contacts/:userPublicId/nickname', requireAuth, (req, res) => {
  const idParsed = contactUserActionSchema.safeParse({ userPublicId: req.params.userPublicId });
  if (!idParsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact user id', issues: idParsed.error.flatten() });
  const bodyParsed = contactNicknameSchema.safeParse(req.body || {});
  if (!bodyParsed.success) return res.status(400).json({ ok: false, error: 'Invalid contact nickname payload', issues: bodyParsed.error.flatten() });
  return mutateContact(req, res, idParsed.data.userPublicId, (contact) => ({ ...contact, nickname: bodyParsed.data.nickname }));
});

app.post('/groups/create', requireAuth, (req, res) => {
  const parsed = groupCreateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group create payload', issues: parsed.error.flatten() });

  const groupPublicId = uuidv4();
  const conversationPublicId = uuidv4();

  try {
    db.exec('BEGIN');
    insertConversation.run(conversationPublicId, 'group', parsed.data.name, req.authUser.publicId);
    insertGroup.run(groupPublicId, conversationPublicId, parsed.data.name, parsed.data.description || null, parsed.data.avatarUrl || null, parsed.data.groupType, parsed.data.privacy, req.authUser.publicId);
    const admission = admitGroupMembership(groupPublicId, req.authUser.publicId, { role: 'owner', actorUserPublicId: req.authUser.publicId, context: 'group_membership' });
    if (!admission.ok) throw new Error(admission.error || 'Group membership admission blocked');
    const sync = syncGroupMemberConversationState(groupPublicId, req.authUser.publicId);
    if (!sync.ok) throw new Error(sync.error || 'Group conversation membership sync failed');
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    return res.status(500).json({ ok: false, error: `Failed to create group: ${error.message}` });
  }

  return res.status(201).json({ ok: true, group: toGroupView(normalizeGroupRow(findGroupByPublicId.get(groupPublicId)), req.authUser.publicId) });
});

app.get('/groups/mine', requireAuth, (req, res) => {
  const groups = listGroupsByMemberUserPublicId.all(req.authUser.publicId)
    .map(normalizeGroupRow)
    .map((group) => toGroupView(group, req.authUser.publicId));
  return res.json({ ok: true, groups });
});

app.get('/groups/secure-health', requireAuth, (req, res) => {
  const groups = listActiveGroupsForUserPublicId(req.authUser.publicId);
  const summary = getSecureHealthSummaryForGroups(groups.map((group) => group.publicId));
  return res.json({
    ok: true,
    secureSessionHealth: summary,
    safeMetadataOnly: true,
    warning: 'Metadata-only secure session health. No message content, envelopes, keys, or plaintext are returned.'
  });
});

app.get('/groups/secure-sessions-needing-rotation', requireAuth, (req, res) => {
  const recommendations = listRotationRecommendedSessionsForUser(req.authUser.publicId);
  return res.json({
    ok: true,
    secureSessionsNeedingRotation: recommendations,
    safeMetadataOnly: true
  });
});

app.get('/notifications/security', requireAuth, (req, res) => {
  const parsedFilters = securityNotificationFilterQuerySchema.safeParse(req.query || {});
  if (!parsedFilters.success) return res.status(400).json({ ok: false, error: 'Invalid security notification filters', issues: parsedFilters.error.flatten() });
  const notifications = listSecurityNotificationsForUser(req.authUser.publicId, { limit: 200, filters: parsedFilters.data }).map((notification) => toSecurityNotificationView(notification));
  return res.json({
    ok: true,
    notifications,
    filters: parsedFilters.data,
    safeMetadataOnly: true,
    delivery: 'stored_metadata_only'
  });
});

app.get('/notifications/security/open', requireAuth, (req, res) => {
  const notifications = listOpenSecurityNotificationsForUser(req.authUser.publicId, 200).map((notification) => toSecurityNotificationView(notification));
  return res.json({
    ok: true,
    notifications,
    safeMetadataOnly: true,
    delivery: 'stored_metadata_only'
  });
});

app.get('/notifications/security/resolved', requireAuth, (req, res) => {
  const notifications = listResolvedSecurityNotificationsForUser(req.authUser.publicId, 200).map((notification) => toSecurityNotificationView(notification));
  return res.json({
    ok: true,
    notifications,
    safeMetadataOnly: true,
    delivery: 'stored_metadata_only'
  });
});

app.get('/notifications/security/investigating', requireAuth, (req, res) => {
  const notifications = listInvestigatingSecurityNotificationsForUser(req.authUser.publicId, 200).map((notification) => toSecurityNotificationView(notification));
  return res.json({
    ok: true,
    notifications,
    safeMetadataOnly: true,
    delivery: 'stored_metadata_only'
  });
});

app.get('/notifications/security/summary', requireAuth, (req, res) => {
  return res.json({
    ok: true,
    summary: summarizeSecurityNotificationsForUser(req.authUser.publicId, 200),
    safeMetadataOnly: true,
    dashboardSafe: true
  });
});

app.get('/notifications/security/:id', requireAuth, (req, res) => {
  const parsedId = securityNotificationIdSchema.safeParse(req.params || {});
  if (!parsedId.success) return res.status(400).json({ ok: false, error: 'Invalid security notification id', issues: parsedId.error.flatten() });
  const access = assertSecurityNotificationAccess(parsedId.data.id, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  return res.json({ ok: true, notification: toSecurityNotificationView(access.notification), safeMetadataOnly: true, delivery: 'stored_metadata_only' });
});

app.post('/notifications/security/:id/acknowledge', requireAuth, (req, res) => {
  const parsedId = securityNotificationIdSchema.safeParse(req.params || {});
  if (!parsedId.success) return res.status(400).json({ ok: false, error: 'Invalid security notification id', issues: parsedId.error.flatten() });
  const parsedBody = securityNotificationAcknowledgeSchema.safeParse(req.body || {});
  if (!parsedBody.success) return res.status(400).json({ ok: false, error: 'Invalid acknowledge payload', issues: parsedBody.error.flatten() });
  const access = assertSecurityNotificationAccess(parsedId.data.id, req.authUser.publicId, { requireManage: true });
  if (!access.ok) {
    const error = access.status === 403
      ? 'Only group owners or admins can acknowledge security notifications'
      : access.error;
    return res.status(access.status).json({ ok: false, error });
  }
  const notification = acknowledgeSecurityNotification(access.notification.publicId, req.authUser.publicId, parsedBody.data.triageNotes || null);
  return res.json({ ok: true, notification: toSecurityNotificationView(notification) });
});

app.post('/notifications/security/:id/triage', requireAuth, (req, res) => {
  const parsedId = securityNotificationIdSchema.safeParse(req.params || {});
  if (!parsedId.success) return res.status(400).json({ ok: false, error: 'Invalid security notification id', issues: parsedId.error.flatten() });
  const parsedBody = securityNotificationTriageSchema.safeParse(req.body || {});
  if (!parsedBody.success) return res.status(400).json({ ok: false, error: 'Invalid triage payload', issues: parsedBody.error.flatten() });
  const access = assertSecurityNotificationAccess(parsedId.data.id, req.authUser.publicId, { requireManage: true });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const notification = triageSecurityNotification(access.notification.publicId, req.authUser.publicId, parsedBody.data);
  return res.json({ ok: true, notification: toSecurityNotificationView(notification) });
});

app.get('/dashboard/secure-health', requireAuth, (req, res) => {
  const groups = listActiveGroupsForUserPublicId(req.authUser.publicId);
  const counts = getSecureHealthSummaryForGroups(groups.map((group) => group.publicId));
  const recommendations = listRotationRecommendedSessionsForUser(req.authUser.publicId).slice(0, 25);
  const securityNotifications = summarizeSecurityNotificationsForUser(req.authUser.publicId, 200);
  return res.json({
    ok: true,
    dashboard: {
      counts,
      status: recommendations.length > 0 || securityNotifications.counts.open > 0 ? 'attention' : 'healthy',
      recommendations,
      securityNotifications: {
        status: securityNotifications.status,
        counts: securityNotifications.counts
      }
    },
    safeMetadataOnly: true
  });
});

app.get('/groups/invites/incoming', requireAuth, (req, res) => {
  const groupInvites = listIncomingGroupInvitesByUserPublicId.all(req.authUser.publicId)
    .map(normalizeGroupInviteRow)
    .map((invite) => toGroupInviteView(invite, req.authUser.publicId));
  return res.json({ ok: true, groupInvites });
});

app.get('/groups/:groupId/invites', requireAuth, (req, res) => {
  const parsed = groupIdSchema.safeParse(req.params || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: parsed.error.flatten() });
  const access = assertGroupAccess(parsed.data.groupId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  if (!canManageGroupInvites(access.membership)) return res.status(403).json({ ok: false, error: 'Only group owners or admins can list group invites' });
  const groupInvites = listGroupInvitesByGroupPublicId.all(access.group.publicId)
    .map(normalizeGroupInviteRow)
    .map((invite) => toGroupInviteView(invite, req.authUser.publicId));
  return res.json({ ok: true, groupId: access.group.publicId, viewerMembership: toGroupMemberView(access.membership), groupInvites });
});

app.get('/groups/:groupId/secure-health', requireAuth, (req, res) => {
  const parsed = groupIdSchema.safeParse(req.params || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: parsed.error.flatten() });
  const access = assertGroupAccess(parsed.data.groupId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  return res.json({
    ok: true,
    secureHealth: getGroupSecureHealthSummary(access.group.publicId, access.membership),
    safeMetadataOnly: true
  });
});

app.get('/groups/:groupId', requireAuth, (req, res) => {
  const parsed = groupIdSchema.safeParse(req.params || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: parsed.error.flatten() });
  const access = assertGroupAccess(parsed.data.groupId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  return res.json({ ok: true, group: toGroupView(access.group, req.authUser.publicId) });
});

app.get('/groups/:groupId/members', requireAuth, (req, res) => {
  const parsed = groupIdSchema.safeParse(req.params || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: parsed.error.flatten() });
  const access = assertGroupAccess(parsed.data.groupId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const members = getGroupMembers(access.group.publicId, { status: 'active' }).map(toGroupMemberView);
  return res.json({ ok: true, groupId: access.group.publicId, viewerMembership: toGroupMemberView(access.membership), members });
});

app.get('/groups/:groupId/conversation', requireAuth, (req, res) => {
  const parsed = groupIdSchema.safeParse(req.params || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: parsed.error.flatten() });
  const access = assertGroupAccess(parsed.data.groupId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const alignment = assertGroupConversationMembershipAligned(access.group.publicId, { repair: true });
  if (!alignment.ok) return res.status(alignment.status || 409).json({ ok: false, error: alignment.error });
  return res.json({ ok: true, viewerMembership: toGroupMemberView(access.membership), ...alignment });
});

app.post('/groups/:groupId/message/send', requireAuth, (req, res) => {
  const params = groupIdSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: params.error.flatten() });
  const parsed = groupMessageSendSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group message payload', issues: parsed.error.flatten() });
  const access = assertGroupMessagingAccess(params.data.groupId, req.authUser.publicId, { repairAlignment: true });
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error, alignment: access.alignment });
  const broadcast = assertCanBroadcastToGroupMembers(access.group.publicId, req.authUser.publicId, 'group_message_send');
  if (!broadcast.ok) return res.status(broadcast.status || 403).json({ ok: false, error: broadcast.error, blockedUserPublicId: broadcast.blockedUserPublicId });

  const ensured = ensureGroupConversation(access.group, { repair: true });
  if (!ensured.ok) return res.status(ensured.status || 409).json({ ok: false, error: ensured.error });
  const replyTarget = assertReplyTargetAccess(parsed.data.replyToMessagePublicId || null, ensured.conversation.publicId, req.authUser.publicId);
  if (!replyTarget.ok) return res.status(replyTarget.status || 400).json({ ok: false, error: replyTarget.error });
  const publicId = uuidv4();
  const metadata = {
    ...parsed.data.metadata,
    source: parsed.data.metadata?.source || 'group-api',
    groupPublicId: access.group.publicId,
    senderUserPublicId: req.authUser.publicId,
    secureMode: 'none'
  };
  const result = insertMessage.run(
    publicId,
    ensured.conversation.publicId,
    ensured.conversation.publicId,
    req.authUser.publicId,
    toGroupConversationProjectionDevicePublicId(access.group.publicId, req.authUser.publicId),
    access.group.publicId,
    null,
    parsed.data.body,
    parsed.data.messageType,
    'plaintext',
    JSON.stringify(metadata),
    null,
    null,
    null,
    null,
    null,
    null,
    parsed.data.secureMode,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    replyTarget.replyToMessage?.publicId || null,
    null,
    null,
    0,
    null,
    null,
    null
  );
  touchConversation.run(ensured.conversation.publicId);
  return res.status(201).json({
    ok: true,
    message: {
      id: Number(result.lastInsertRowid),
      publicId,
      conversationPublicId: ensured.conversation.publicId,
      groupPublicId: access.group.publicId,
      senderUserPublicId: req.authUser.publicId,
      messageType: parsed.data.messageType,
      secureMode: parsed.data.secureMode,
      body: parsed.data.body,
      replyToMessagePublicId: replyTarget.replyToMessage?.publicId || null
    }
  });
});

app.get('/groups/:groupId/messages', requireAuth, (req, res) => {
  const params = groupIdSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: params.error.flatten() });
  const query = groupMessagesQuerySchema.safeParse(req.query || {});
  if (!query.success) return res.status(400).json({ ok: false, error: 'Invalid group message query', issues: query.error.flatten() });
  const access = assertGroupMessagingAccess(params.data.groupId, req.authUser.publicId, { repairAlignment: true });
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error, alignment: access.alignment });
  const listed = listGroupMessages(access.group.publicId, query.data);
  if (!listed.ok) return res.status(listed.status || 409).json({ ok: false, error: listed.error });
  return res.json({
    ok: true,
    groupId: access.group.publicId,
    conversationPublicId: listed.conversation.publicId,
    viewerMembership: toGroupMemberView(access.membership),
    messages: listed.messages
      .filter((message) => isVisibleMessageForUser(message, req.authUser.publicId))
      .map((message) => toGroupMessageView(message, req.authUser.publicId))
  });
});

app.post('/groups/:groupId/secure-message/simulate', requireAuth, (req, res) => {
  const params = groupIdSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: params.error.flatten() });
  const parsed = groupSecureMessageSimSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure group message payload', issues: parsed.error.flatten() });
  const access = assertGroupMessagingAccess(params.data.groupId, req.authUser.publicId, { repairAlignment: true });
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error, alignment: access.alignment });
  const broadcast = assertCanBroadcastToGroupMembers(access.group.publicId, req.authUser.publicId, 'Secure group message send');
  if (!broadcast.ok) return res.status(broadcast.status || 403).json({ ok: false, error: broadcast.error, blockedUserPublicId: broadcast.blockedUserPublicId });

  const ensured = ensureGroupConversation(access.group, { repair: true });
  if (!ensured.ok) return res.status(ensured.status || 409).json({ ok: false, error: ensured.error });
  const resolved = resolveGroupSecureMessageSessionData({
    ...parsed.data,
    groupPublicId: access.group.publicId,
    conversationPublicId: ensured.conversation.publicId,
    senderUserPublicId: req.authUser.publicId
  });
  if (resolved.error) {
    return res.status(resolved.errorCode === 'secure_group_session_stale_rotation_required' ? 409 : 400).json({
      ok: false,
      error: resolved.error,
      errorCode: resolved.errorCode || null,
      driftReasons: resolved.driftReasons || []
    });
  }

  const publicId = uuidv4();
  const ttl = secureMessageTtlConfig(parsed.data.ttlMode);
  const expiresAt = computeSecureMessageExpiresAt(parsed.data.ttlMode);
  const safeMetadata = {
    ...parsed.data.metadata,
    source: parsed.data.metadata?.source || 'group-client-cli',
    simulationOnly: true,
    warning: 'GlowTalk Secure group simulation uses txHash as a public anchor only; confidentiality still depends on private session secret material plus message salt.',
    groupPublicId: access.group.publicId,
    senderUserPublicId: req.authUser.publicId,
    secureGroupSessionPublicId: resolved.secureGroupSession ? resolved.secureGroupSession.publicId : null,
    ttl_mode: ttl.ttlMode
  };
  const result = insertMessage.run(
    publicId,
    ensured.conversation.publicId,
    ensured.conversation.publicId,
    req.authUser.publicId,
    resolved.senderDevicePublicId,
    access.group.publicId,
    resolved.recipientDevicePublicId,
    '[glowtalk_secure_group_envelope]',
    'secure_group_text',
    'aes-256-gcm',
    JSON.stringify(safeMetadata),
    parsed.data.ciphertext,
    parsed.data.txHash,
    parsed.data.messageSalt,
    parsed.data.nonce,
    parsed.data.authTag,
    parsed.data.algorithm,
    parsed.data.secureMode,
    resolved.secureSession ? resolved.secureSession.publicId : null,
    resolved.secureGroupSession ? resolved.secureGroupSession.publicId : null,
    resolved.sessionMode,
    resolved.sessionVersion,
    resolved.algorithmSuite,
    resolved.keyAgreementMode,
    parsed.data.anchorType,
    null,
    expiresAt,
    ttl.ttlSeconds,
    ttl.deleteAfterDecrypt ? 1 : 0,
    null,
    null,
    null
  );
  if (resolved.secureGroupSession) {
    createSecureGroupMessageEnvelopeMetadata(resolved.secureGroupSession.publicId, publicId, resolved.algorithmSuite);
  }
  touchConversation.run(ensured.conversation.publicId);
  return res.status(201).json({
    ok: true,
    simulated: true,
    message: {
      id: Number(result.lastInsertRowid),
      publicId,
      conversationPublicId: ensured.conversation.publicId,
      groupPublicId: access.group.publicId,
      senderUserPublicId: req.authUser.publicId,
      senderDevicePublicId: resolved.senderDevicePublicId,
      secureSessionPublicId: resolved.secureSession ? resolved.secureSession.publicId : null,
      secureGroupSessionPublicId: resolved.secureGroupSession ? resolved.secureGroupSession.publicId : null,
      txHash: parsed.data.txHash,
      secureMode: parsed.data.secureMode,
      sessionMode: resolved.sessionMode,
      sessionVersion: resolved.sessionVersion,
      algorithmSuite: resolved.algorithmSuite,
      keyAgreementMode: resolved.keyAgreementMode,
      anchorType: parsed.data.anchorType,
      algorithm: parsed.data.algorithm
    }
  });
});

app.get('/groups/:groupId/secure-messages', requireAuth, (req, res) => {
  const params = groupIdSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: params.error.flatten() });
  const query = groupMessagesQuerySchema.safeParse(req.query || {});
  if (!query.success) return res.status(400).json({ ok: false, error: 'Invalid group secure message query', issues: query.error.flatten() });
  const access = assertGroupMessagingAccess(params.data.groupId, req.authUser.publicId, { repairAlignment: true });
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error, alignment: access.alignment });
  const listed = listGroupSecureMessages(access.group.publicId, query.data);
  if (!listed.ok) return res.status(listed.status || 409).json({ ok: false, error: listed.error });
  return res.json({
    ok: true,
    groupId: access.group.publicId,
    conversationPublicId: listed.conversation.publicId,
    viewerMembership: toGroupMemberView(access.membership),
    messages: listed.messages.filter((message) => !isMessageDeletedForUser(message.publicId, req.authUser.publicId))
  });
});

app.post('/groups/:groupId/secure-session/create-sim', requireAuth, (req, res) => {
  const params = groupIdSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: params.error.flatten() });
  const parsed = secureGroupSessionCreateSimSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure group session create payload', issues: parsed.error.flatten() });
  const access = assertGroupMessagingAccess(params.data.groupId, req.authUser.publicId, { repairAlignment: true });
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error, alignment: access.alignment });
  if (!canManageSecureGroupSessions(access.membership)) {
    return res.status(403).json({ ok: false, error: 'Only group owners or admins can create secure group sessions in this metadata-first milestone' });
  }
  const existingActive = normalizeSecureGroupSessionRow(findLatestActiveSecureGroupSessionByGroupId.get(access.group.publicId));
  if (existingActive) {
    return res.status(409).json({ ok: false, error: 'An active secure group session already exists for this group', secureGroupSession: toSecureGroupSessionView(existingActive, { viewerMembership: access.membership }) });
  }
  const created = createSecureGroupSessionMetadata(access.group.publicId, req.authUser.publicId, parsed.data);
  if (!created.ok) return res.status(created.status || 500).json({ ok: false, error: created.error });
  return res.status(201).json({ ok: true, secureGroupSession: toSecureGroupSessionView(created.secureGroupSession, { viewerMembership: access.membership }) });
});

app.get('/groups/:groupId/secure-sessions', requireAuth, (req, res) => {
  const params = groupIdSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid group id', issues: params.error.flatten() });
  const access = assertGroupMessagingAccess(params.data.groupId, req.authUser.publicId, { repairAlignment: true });
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error, alignment: access.alignment });
  const sessions = listSecureGroupSessionsByGroupId.all(access.group.publicId)
    .map(normalizeSecureGroupSessionRow)
    .map((session) => toSecureGroupSessionView(session, { viewerMembership: access.membership }));
  return res.json({
    ok: true,
    groupId: access.group.publicId,
    conversationPublicId: access.group.conversationPublicId,
    secureGroupSessions: sessions,
    summary: {
      staleSessionCount: sessions.filter((session) => session.staleMemberSnapshot).length,
      activeSessionCount: sessions.filter((session) => session.status === 'active').length,
      rotationRecommendedCount: sessions.filter((session) => session.rotationRecommended).length
    }
  });
});

app.get('/groups/:groupId/secure-session/:sessionPublicId', requireAuth, (req, res) => {
  const params = z.object({ groupId: z.string().uuid(), sessionPublicId: z.string().uuid() }).safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid secure group session path', issues: params.error.flatten() });
  const access = assertSecureGroupSessionAccess(params.data.groupId, params.data.sessionPublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error, alignment: access.alignment });
  return res.json({ ok: true, secureGroupSession: toSecureGroupSessionView(access.session, { viewerMembership: access.membership }) });
});

app.post('/groups/:groupId/secure-session/:sessionPublicId/rotate-sim', requireAuth, (req, res) => {
  const params = z.object({ groupId: z.string().uuid(), sessionPublicId: z.string().uuid() }).safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid secure group session path', issues: params.error.flatten() });
  const parsed = secureGroupSessionRotateSimSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure group session rotate payload', issues: parsed.error.flatten() });
  const access = assertSecureGroupSessionAccess(params.data.groupId, params.data.sessionPublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error, alignment: access.alignment });
  if (!canManageSecureGroupSessions(access.membership)) {
    return res.status(403).json({ ok: false, error: 'Only group owners or admins can rotate secure group sessions' });
  }
  if (access.session.status !== 'active') {
    return res.status(409).json({ ok: false, error: `Only active secure group sessions can be rotated (${access.session.status})` });
  }
  const created = createSecureGroupSessionMetadata(access.group.publicId, req.authUser.publicId, {
    sessionVersion: access.session.sessionVersion + 1,
    algorithmSuite: parsed.data.algorithmSuite || access.session.algorithmSuite,
    keyAgreementMode: parsed.data.keyAgreementMode || access.session.keyAgreementMode,
    status: 'active',
    rotationReason: parsed.data.rotationReason
  });
  if (!created.ok) return res.status(created.status || 500).json({ ok: false, error: created.error });
  markSecureGroupSessionRotated.run(parsed.data.rotationReason, access.session.publicId);
  return res.json({
    ok: true,
    oldSessionPublicId: access.session.publicId,
    newSessionPublicId: created.secureGroupSession.publicId,
    sessionVersion: created.secureGroupSession.sessionVersion,
    oldSession: toSecureGroupSessionView(normalizeSecureGroupSessionRow(findSecureGroupSessionByPublicId.get(access.session.publicId)), { viewerMembership: access.membership }),
    newSession: toSecureGroupSessionView(created.secureGroupSession, { viewerMembership: access.membership })
  });
});

app.post('/groups/:groupId/secure-session/:sessionPublicId/revoke', requireAuth, (req, res) => {
  const params = z.object({ groupId: z.string().uuid(), sessionPublicId: z.string().uuid() }).safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid secure group session path', issues: params.error.flatten() });
  const parsed = secureGroupSessionRevokeSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure group session revoke payload', issues: parsed.error.flatten() });
  const access = assertSecureGroupSessionAccess(params.data.groupId, params.data.sessionPublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error, alignment: access.alignment });
  if (!canManageSecureGroupSessions(access.membership)) {
    return res.status(403).json({ ok: false, error: 'Only group owners or admins can revoke secure group sessions' });
  }
  if (access.session.status === 'revoked') {
    return res.json({ ok: true, secureGroupSession: toSecureGroupSessionView(access.session, { viewerMembership: access.membership }) });
  }
  revokeSecureGroupSession.run(parsed.data.rotationReason, access.session.publicId);
  revokeSecureGroupSessionMembersBySessionPublicId.run(access.session.publicId);
  revokeSecureGroupEnvelopesBySessionPublicId.run(access.session.publicId);
  return res.json({ ok: true, secureGroupSession: toSecureGroupSessionView(normalizeSecureGroupSessionRow(findSecureGroupSessionByPublicId.get(access.session.publicId)), { viewerMembership: access.membership }) });
});

app.post('/groups/member/role', requireAuth, (req, res) => {
  const parsed = groupMemberRoleUpdateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group member role payload', issues: parsed.error.flatten() });
  const access = assertGroupAccess(parsed.data.groupId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const targetMembership = getActiveGroupMembership(access.group.publicId, parsed.data.userPublicId);
  if (!targetMembership) return res.status(404).json({ ok: false, error: 'Target group member not found' });
  const permission = canActorSetGroupRole(access.membership, targetMembership, parsed.data.role);
  if (!permission.ok) return res.status(permission.status).json({ ok: false, error: permission.error });
  if (targetMembership.userPublicId === req.authUser.publicId && isSoleGroupOwner(access.group.publicId, targetMembership)) {
    return res.status(409).json({ ok: false, error: 'Cannot demote the sole active group owner' });
  }
  if (targetMembership.role === 'owner' && isSoleGroupOwner(access.group.publicId, targetMembership)) {
    return res.status(409).json({ ok: false, error: 'Cannot demote the sole active group owner' });
  }
  const membership = updateGroupMembershipRole(access.group.publicId, parsed.data.userPublicId, parsed.data.role);
  const sync = syncGroupMemberConversationState(access.group.publicId, parsed.data.userPublicId);
  if (!sync.ok) return res.status(sync.status || 500).json({ ok: false, error: sync.error });
  touchGroupByPublicId.run(access.group.publicId);
  return res.json({ ok: true, membership: toGroupMemberView(membership), group: toGroupView(normalizeGroupRow(findGroupByPublicId.get(access.group.publicId)), req.authUser.publicId) });
});

app.post('/groups/member/remove', requireAuth, (req, res) => {
  const parsed = groupMemberRemoveSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group member remove payload', issues: parsed.error.flatten() });
  const access = assertGroupAccess(parsed.data.groupId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  if (parsed.data.userPublicId === req.authUser.publicId) {
    return res.status(400).json({ ok: false, error: 'Use group-leave to remove yourself from a group' });
  }
  const targetMembership = getActiveGroupMembership(access.group.publicId, parsed.data.userPublicId);
  if (!targetMembership) return res.status(404).json({ ok: false, error: 'Target group member not found' });
  const permission = canActorRemoveGroupMember(access.membership, targetMembership);
  if (!permission.ok) return res.status(permission.status).json({ ok: false, error: permission.error });
  if (targetMembership.role === 'owner' && isSoleGroupOwner(access.group.publicId, targetMembership)) {
    return res.status(409).json({ ok: false, error: 'Cannot remove the sole active group owner' });
  }
  const membership = removeGroupMembership(access.group.publicId, parsed.data.userPublicId);
  const sync = syncGroupMemberConversationState(access.group.publicId, parsed.data.userPublicId);
  if (!sync.ok) return res.status(sync.status || 500).json({ ok: false, error: sync.error });
  touchGroupByPublicId.run(access.group.publicId);
  syncSecurityNotificationMetadataForGroup(access.group.publicId);
  return res.json({ ok: true, removedUserPublicId: parsed.data.userPublicId, membership: toGroupMemberView(membership), group: toGroupView(normalizeGroupRow(findGroupByPublicId.get(access.group.publicId)), req.authUser.publicId) });
});

app.post('/groups/owner/transfer', requireAuth, (req, res) => {
  const parsed = groupOwnerTransferSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group owner transfer payload', issues: parsed.error.flatten() });
  const access = assertGroupAccess(parsed.data.groupId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  if (parsed.data.newOwnerUserPublicId === req.authUser.publicId) {
    return res.status(400).json({ ok: false, error: 'Cannot transfer ownership to the current owner' });
  }
  const targetMembership = getActiveGroupMembership(access.group.publicId, parsed.data.newOwnerUserPublicId);
  const permission = canTransferGroupOwnership(access.membership, targetMembership);
  if (!permission.ok) return res.status(permission.status).json({ ok: false, error: permission.error });
  const interaction = assertCanInteract(req.authUser.publicId, parsed.data.newOwnerUserPublicId, 'group_owner_transfer');
  if (!interaction.ok) return res.status(interaction.status).json({ ok: false, error: interaction.error });

  try {
    db.exec('BEGIN');
    updateGroupMembershipRole(access.group.publicId, parsed.data.newOwnerUserPublicId, 'owner');
    updateGroupMembershipRole(access.group.publicId, req.authUser.publicId, 'admin');
    const newOwnerSync = syncGroupMemberConversationState(access.group.publicId, parsed.data.newOwnerUserPublicId);
    if (!newOwnerSync.ok) throw new Error(newOwnerSync.error || 'Failed to sync new owner conversation membership');
    const previousOwnerSync = syncGroupMemberConversationState(access.group.publicId, req.authUser.publicId);
    if (!previousOwnerSync.ok) throw new Error(previousOwnerSync.error || 'Failed to sync previous owner conversation membership');
    updateGroupOwnerByPublicId.run(parsed.data.newOwnerUserPublicId, access.group.publicId);
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    return res.status(500).json({ ok: false, error: `Failed to transfer group ownership: ${error.message}` });
  }

  const group = normalizeGroupRow(findGroupByPublicId.get(access.group.publicId));
  return res.json({
    ok: true,
    transferredGroupId: access.group.publicId,
    previousOwnerUserPublicId: req.authUser.publicId,
    newOwnerUserPublicId: parsed.data.newOwnerUserPublicId,
    previousOwnerMembership: toGroupMemberView(getActiveGroupMembership(access.group.publicId, req.authUser.publicId)),
    newOwnerMembership: toGroupMemberView(getActiveGroupMembership(access.group.publicId, parsed.data.newOwnerUserPublicId)),
    group: toGroupView(group, req.authUser.publicId)
  });
});

app.post('/groups/invite', requireAuth, (req, res) => {
  const parsed = groupInviteCreateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group invite payload', issues: parsed.error.flatten() });

  const access = assertGroupAccess(parsed.data.groupId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  if (!canManageGroupInvites(access.membership)) return res.status(403).json({ ok: false, error: 'Only group owners or admins can invite members' });

  let invitee;
  try {
    invitee = resolveUserByProfileReference({ recipientUserPublicId: parsed.data.inviteeUserPublicId, recipientUsername: parsed.data.inviteeUsername });
  } catch (error) {
    return res.status(400).json({ ok: false, error: error.message });
  }

  if (!invitee?.user) return res.status(404).json({ ok: false, error: 'Invitee user not found' });
  if (invitee.user.publicId === req.authUser.publicId) return res.status(400).json({ ok: false, error: 'Cannot invite yourself to a group' });

  const interaction = assertCanInteract(req.authUser.publicId, invitee.user.publicId, 'group_invite');
  if (!interaction.ok) return res.status(interaction.status).json({ ok: false, error: interaction.error });

  if (getActiveGroupMembership(access.group.publicId, invitee.user.publicId)) return res.status(409).json({ ok: false, error: 'User is already an active group member' });
  if (normalizeGroupInviteRow(findPendingGroupInviteByGroupAndInvitee.get(access.group.publicId, invitee.user.publicId))) {
    return res.status(409).json({ ok: false, error: 'A pending group invite already exists for this user' });
  }

  const invitePublicId = uuidv4();
  insertGroupInvite.run(invitePublicId, access.group.publicId, req.authUser.publicId, invitee.user.publicId, 'pending');
  touchGroupByPublicId.run(access.group.publicId);
  return res.status(201).json({ ok: true, groupInvite: toGroupInviteView(normalizeGroupInviteRow(findPendingGroupInviteByGroupAndInvitee.get(access.group.publicId, invitee.user.publicId)), req.authUser.publicId) });
});

app.post('/groups/invite/cancel', requireAuth, (req, res) => {
  const parsed = groupInviteActionSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group invite cancel payload', issues: parsed.error.flatten() });
  const invite = normalizeGroupInviteRow(findGroupInviteById.get(parsed.data.inviteId));
  if (!invite) return res.status(404).json({ ok: false, error: 'Group invite not found' });
  const group = normalizeGroupRow(findGroupByPublicId.get(invite.groupPublicId));
  if (!group) return res.status(404).json({ ok: false, error: 'Group not found' });
  const actorMembership = getActiveGroupMembership(group.publicId, req.authUser.publicId);
  const actorCanManage = canManageGroupInvites(actorMembership);
  const actorIsCreator = invite.inviterUserPublicId === req.authUser.publicId;
  if (!actorCanManage && !actorIsCreator) {
    return res.status(403).json({ ok: false, error: 'Only the invite creator or a group owner/admin can cancel this invite' });
  }
  if (invite.status !== 'pending') {
    return res.json({ ok: true, cancelled: false, alreadyFinalized: true, groupInvite: toGroupInviteView(invite, req.authUser.publicId) });
  }
  updateGroupInviteStatusById.run('cancelled', new Date().toISOString(), invite.id);
  touchGroupByPublicId.run(group.publicId);
  return res.json({ ok: true, cancelled: true, groupInvite: toGroupInviteView(normalizeGroupInviteRow(findGroupInviteById.get(invite.id)), req.authUser.publicId) });
});

app.post('/groups/invite/accept', requireAuth, (req, res) => {
  const parsed = groupInviteActionSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group invite accept payload', issues: parsed.error.flatten() });
  const invite = normalizeGroupInviteRow(findGroupInviteById.get(parsed.data.inviteId));
  if (!invite) return res.status(404).json({ ok: false, error: 'Group invite not found' });
  if (invite.inviteeUserPublicId !== req.authUser.publicId) return res.status(403).json({ ok: false, error: 'Only the invitee can accept this group invite' });
  if (invite.status !== 'pending') return res.status(409).json({ ok: false, error: `Only pending group invites can be accepted (current: ${invite.status})` });
  const group = normalizeGroupRow(findGroupByPublicId.get(invite.groupPublicId));
  if (!group) return res.status(404).json({ ok: false, error: 'Group not found' });
  const interaction = assertCanInteract(invite.inviterUserPublicId, invite.inviteeUserPublicId, 'group_invite');
  if (!interaction.ok) return res.status(403).json({ ok: false, error: 'Cannot accept a group invite while either user has blocked the other' });
  if (getActiveGroupMembership(group.publicId, req.authUser.publicId)) return res.status(409).json({ ok: false, error: 'User is already an active group member' });

  try {
    db.exec('BEGIN');
    updateGroupInviteStatusById.run('accepted', new Date().toISOString(), invite.id);
    const admission = admitGroupMembership(group.publicId, req.authUser.publicId, {
      role: 'member',
      actorUserPublicId: invite.inviterUserPublicId,
      context: 'group_membership'
    });
    if (!admission.ok) throw new Error(admission.error || 'Group membership admission blocked');
    const sync = syncGroupMemberConversationState(group.publicId, req.authUser.publicId);
    if (!sync.ok) throw new Error(sync.error || 'Group conversation membership sync failed');
    touchGroupByPublicId.run(group.publicId);
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    return res.status(500).json({ ok: false, error: `Failed to accept group invite: ${error.message}` });
  }

  syncSecurityNotificationMetadataForGroup(group.publicId);
  return res.json({ ok: true, groupInvite: toGroupInviteView(normalizeGroupInviteRow(findGroupInviteById.get(invite.id)), req.authUser.publicId), group: toGroupView(normalizeGroupRow(findGroupByPublicId.get(group.publicId)), req.authUser.publicId) });
});

app.post('/groups/invite/reject', requireAuth, (req, res) => {
  const parsed = groupInviteActionSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group invite reject payload', issues: parsed.error.flatten() });
  const invite = normalizeGroupInviteRow(findGroupInviteById.get(parsed.data.inviteId));
  if (!invite) return res.status(404).json({ ok: false, error: 'Group invite not found' });
  if (invite.inviteeUserPublicId !== req.authUser.publicId) return res.status(403).json({ ok: false, error: 'Only the invitee can reject this group invite' });
  if (invite.status !== 'pending') return res.status(409).json({ ok: false, error: `Only pending group invites can be rejected (current: ${invite.status})` });
  updateGroupInviteStatusById.run('rejected', new Date().toISOString(), invite.id);
  return res.json({ ok: true, groupInvite: toGroupInviteView(normalizeGroupInviteRow(findGroupInviteById.get(invite.id)), req.authUser.publicId) });
});

app.post('/groups/leave', requireAuth, (req, res) => {
  const parsed = groupIdSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid group leave payload', issues: parsed.error.flatten() });
  const access = assertGroupAccess(parsed.data.groupId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  if (isSoleGroupOwner(access.group.publicId, access.membership)) {
    return res.status(409).json({ ok: false, error: 'Cannot leave group as the sole active owner' });
  }
  leaveGroupMembership(access.group.publicId, req.authUser.publicId);
  const sync = syncGroupMemberConversationState(access.group.publicId, req.authUser.publicId);
  if (!sync.ok) return res.status(sync.status || 500).json({ ok: false, error: sync.error });
  touchGroupByPublicId.run(access.group.publicId);
  syncSecurityNotificationMetadataForGroup(access.group.publicId);
  return res.json({ ok: true, leftGroupId: access.group.publicId, group: toGroupView(normalizeGroupRow(findGroupByPublicId.get(access.group.publicId)), req.authUser.publicId) });
});

app.post('/device/register', optionalAuth, (req, res) => {
  const parsed = deviceRegisterSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid device registration payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const resolvedUserId = data.userId || req.authUser?.username;
  if (!resolvedUserId) return res.status(400).json({ ok: false, error: 'userId is required when not authenticated' });
  const publicId = uuidv4();
  insertDevice.run(
    publicId,
    resolvedUserId,
    data.deviceLabel,
    data.deviceType,
    data.platform,
    data.publicIdentityKey,
    data.publicSigningKey,
    data.publicEncryptionKey,
    data.keyVersion,
    data.trustStatus
  );
  const device = normalizeDeviceRow(findDeviceByPublicId.get(publicId));
  logger.info({ publicId, userId: resolvedUserId }, 'device registered');
  const deviceUserPublicId = resolveUserPublicId(resolvedUserId);
  if (deviceUserPublicId) syncSecurityNotificationMetadataForUser(deviceUserPublicId);
  return res.status(201).json({ ok: true, device });
});

app.get('/device/user/:userId', optionalAuth, (req, res) => {
  const ownerUserPublicId = resolveUserPublicId(req.params.userId);
  if (!ownerUserPublicId) return res.status(404).json({ ok: false, error: 'User not found for device list' });
  const access = assertUserScopedAccess(req, ownerUserPublicId, { allowInternalService: true, label: 'device list access' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const devices = listDevicesByUserId.all(req.params.userId).map(normalizeDeviceRow);
  return res.json({ ok: true, devices, authMode: access.mode, lifecycle: 'legacy_simulation_route' });
});

app.get('/device/:publicId', optionalAuth, (req, res) => {
  const device = normalizeDeviceRow(findDeviceByPublicId.get(req.params.publicId));
  if (!device) return res.status(404).json({ ok: false, error: 'Device not found' });
  const access = assertLegacyDeviceAccess(req, device, { label: 'device access' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  return res.json({ ok: true, device, authMode: access.mode, lifecycle: 'legacy_simulation_route' });
});

app.post('/device/:publicId/revoke', optionalAuth, (req, res) => {
  const existing = normalizeDeviceRow(findDeviceByPublicId.get(req.params.publicId));
  if (!existing) return res.status(404).json({ ok: false, error: 'Device not found' });
  const access = assertLegacyDeviceAccess(req, existing, { label: 'device revoke access' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  revokeDeviceByPublicId.run(req.params.publicId);
  const device = normalizeDeviceRow(findDeviceByPublicId.get(req.params.publicId));
  const deviceUserPublicId = resolveUserPublicId(existing.userId);
  if (deviceUserPublicId) syncSecurityNotificationMetadataForUser(deviceUserPublicId);
  return res.json({ ok: true, device, authMode: access.mode, lifecycle: 'legacy_simulation_route' });
});

app.post('/device/:publicId/rotate-keys-sim', optionalAuth, (req, res) => {
  const existing = normalizeDeviceRow(findDeviceByPublicId.get(req.params.publicId));
  if (!existing) return res.status(404).json({ ok: false, error: 'Device not found' });
  const access = assertLegacyDeviceAccess(req, existing, { label: 'device rotation access' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const parsed = deviceRotateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid device rotation payload', issues: parsed.error.flatten() });
  revokeDeviceByPublicId.run(req.params.publicId);
  const data = parsed.data;
  const newPublicId = uuidv4();
  insertDevice.run(
    newPublicId,
    existing.userId,
    data.deviceLabel || existing.deviceLabel,
    data.deviceType || existing.deviceType,
    data.platform || existing.platform,
    data.publicIdentityKey,
    data.publicSigningKey,
    data.publicEncryptionKey,
    data.keyVersion || (Number(existing.keyVersion) + 1),
    'trusted'
  );
  const deviceUserPublicId = resolveUserPublicId(existing.userId);
  if (deviceUserPublicId) syncSecurityNotificationMetadataForUser(deviceUserPublicId);
  return res.json({ ok: true, oldDevicePublicId: req.params.publicId, newDevicePublicId: newPublicId, oldDevice: normalizeDeviceRow(findDeviceByPublicId.get(req.params.publicId)), newDevice: normalizeDeviceRow(findDeviceByPublicId.get(newPublicId)), authMode: access.mode, lifecycle: 'legacy_simulation_route' });
});

app.post('/conversation/create', optionalAuth, (req, res) => {
  const parsed = conversationCreateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid conversation payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const creatorId = resolveUserPublicId(data.createdByUserId);
  const access = assertUserScopedAccess(req, creatorId, {
    allowInternalService: legacyConversationInternalAccess, allowDevFallback: false, label: 'conversation creation'
  });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  if (!creatorId) return res.status(400).json({ ok: false, error: 'Conversation creator must be a registered user' });
  if (data.recipientUserPublicId) {
    if (data.type !== 'direct' || data.recipientUserPublicId === creatorId) {
      return res.status(400).json({ ok: false, error: 'Ordinary direct conversations require a different recipient' });
    }
    const recipient = normalizeUserRow(findUserByPublicId.get(data.recipientUserPublicId));
    if (!recipient || recipient.status !== 'active' || recipient.disabledAt) {
      return res.status(404).json({ ok: false, error: 'Conversation recipient is unavailable' });
    }
    const canInteract = assertCanInteract(creatorId, recipient.publicId, 'Conversation creation');
    if (!canInteract.ok) return res.status(canInteract.status).json({ ok: false, error: canInteract.error });
    let result;
    db.exec('BEGIN IMMEDIATE');
    try {
      const existing = listConversationsByUserId.all(creatorId).map(normalizeConversationRow)
        .find((conversation) => {
          if (conversation.type !== 'direct') return false;
          const participants = getUniqueConversationUsers(conversation.publicId, { activeOnly: false });
          return participants.length === 2
            && getActiveConversationMembership(conversation.publicId, creatorId)
            && getActiveConversationMembership(conversation.publicId, recipient.publicId);
        });
      if (!existing) {
        const publicId = uuidv4();
        insertConversation.run(publicId, 'direct', data.title || null, creatorId);
        insertConversationMember.run(uuidv4(), publicId, creatorId, `direct-member:${creatorId}`, 'owner', 'active');
        insertConversationMember.run(uuidv4(), publicId, recipient.publicId, `direct-member:${recipient.publicId}`, 'member', 'active');
        result = normalizeConversationRow(findConversationByPublicId.get(publicId));
      }
      result = { ok: true, created: !existing, conversation: existing || result };
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return res.status(result.created ? 201 : 200).json(result);
  }
  const publicId = uuidv4();
  insertConversation.run(publicId, data.type, data.title || null, creatorId);
  return res.status(201).json({ ok: true, created: true, conversation: normalizeConversationRow(findConversationByPublicId.get(publicId)) });
});

app.get('/conversation/user/:userId', optionalAuth, (req, res) => {
  const userId = resolveUserPublicId(req.params.userId);
  const access = assertUserScopedAccess(req, userId, {
    allowInternalService: legacyConversationInternalAccess, allowDevFallback: false, label: 'conversation listing'
  });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const conversations = userId ? listConversationsByUserId.all(userId).map(normalizeConversationRow)
    .filter((conversation) => getActiveConversationMembership(conversation.publicId, userId)) : [];
  return res.json({ ok: true, conversations });
});

app.get('/conversations', requireAuth, (req, res) => {
  const parsed = conversationListQuerySchema.safeParse(req.query || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid conversation query', issues: parsed.error.flatten() });
  const conversations = listConversationViewsForUser(req.authUser.publicId, parsed.data);
  return res.json({
    ok: true,
    conversations,
    filters: parsed.data,
    previewSafety: 'Secure conversation previews are redacted. No plaintext secure content, envelopes, keys, or secrets are returned.'
  });
});

app.get('/search/conversations', requireAuth, (req, res) => {
  const parsed = searchConversationsQuerySchema.safeParse(req.query || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid conversation search query', issues: parsed.error.flatten() });
  const conversations = searchConversationsForUser(req.authUser.publicId, parsed.data);
  return res.json({
    ok: true,
    conversations,
    filters: parsed.data,
    searchSafety: 'Conversation search matches titles, group metadata, and participant profile metadata only. Secure message plaintext is never searched.'
  });
});

app.get('/search/messages', requireAuth, (req, res) => {
  const parsed = searchMessagesQuerySchema.safeParse(req.query || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid message search query', issues: parsed.error.flatten() });
  if (parsed.data.conversationPublicId) {
    const access = assertConversationAccess(parsed.data.conversationPublicId, req.authUser.publicId);
    if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  }
  if (parsed.data.groupPublicId) {
    const access = assertGroupAccess(parsed.data.groupPublicId, req.authUser.publicId);
    if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  }
  const { messages } = searchMessagesForUser(req.authUser.publicId, parsed.data);
  return res.json({
    ok: true,
    messages,
    filters: parsed.data,
    searchSafety: 'Plain messages may match body text. Secure messages are discoverable by safe metadata only: ids, conversation scope, sender/recipient ids, timestamps, txHash, payment linkage, and attachment presence.'
  });
});

app.get('/search/attachments', requireAuth, (req, res) => {
  const parsed = searchAttachmentsQuerySchema.safeParse(req.query || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid attachment search query', issues: parsed.error.flatten() });
  if (parsed.data.conversationPublicId) {
    const access = assertConversationAccess(parsed.data.conversationPublicId, req.authUser.publicId);
    if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  }
  if (parsed.data.groupPublicId) {
    const access = assertGroupAccess(parsed.data.groupPublicId, req.authUser.publicId);
    if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  }
  if (parsed.data.messagePublicId) {
    const access = getMessageConversationAccess(parsed.data.messagePublicId, req.authUser.publicId);
    if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  }
  const attachments = searchAttachmentsForUser(req.authUser.publicId, parsed.data);
  return res.json({
    ok: true,
    attachments,
    filters: parsed.data,
    searchSafety: 'Attachment search uses metadata only: filename, MIME type, attachment type, parent message id, conversation scope, and dates. No file content or secure plaintext is indexed.'
  });
});

app.get('/conversation/:publicId', requireAuth, (req, res) => {
  const parsed = conversationPublicIdSchema.safeParse(req.params || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid conversation reference', issues: parsed.error.flatten() });
  const access = assertConversationAccess(parsed.data.publicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  return res.json({
    ok: true,
    conversation: toConversationView(access.conversation, req.authUser.publicId, { includeMembers: true })
  });
});

app.get('/conversation/:publicId/messages', requireAuth, (req, res) => {
  const params = conversationPublicIdSchema.safeParse(req.params || {});
  const query = directMessagePageSchema.safeParse(req.query || {});
  if (!params.success || !query.success) return res.status(400).json({ ok: false, error: 'Invalid direct message page request' });
  const userId = req.authUser.publicId;
  const access = assertConversationAccess(params.data.publicId, userId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const participants = getUniqueConversationUsers(access.conversation.publicId, { activeOnly: false });
  if (access.group || access.conversation.type !== 'direct' || participants.length !== 2 ||
      participants.some((member) => !getActiveConversationMembership(access.conversation.publicId, member.userId))) {
    return res.status(409).json({ ok: false, error: 'Ordinary direct message history requires two active participants' });
  }
  const peerId = participants.find((member) => member.userId !== userId).userId;
  const { sinceId, limit } = query.data;
  const messages = listDirectMessagePage.all(params.data.publicId, sinceId, userId, peerId, peerId, userId, userId, limit)
    .map((message) => toMessageReadView(message, userId));
  return res.json({ ok: true, messages });
});

app.post('/conversation/:publicId/read', requireAuth, (req, res) => {
  const parsedParams = conversationPublicIdSchema.safeParse(req.params || {});
  if (!parsedParams.success) return res.status(400).json({ ok: false, error: 'Invalid conversation reference', issues: parsedParams.error.flatten() });
  const access = assertConversationAccess(parsedParams.data.publicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const parsedBody = conversationReadSchema.safeParse(req.body || {});
  if (!parsedBody.success) return res.status(400).json({ ok: false, error: 'Invalid conversation read payload', issues: parsedBody.error.flatten() });
  const result = markConversationRead(access.conversation.publicId, req.authUser.publicId, parsedBody.data.lastReadMessagePublicId || null);
  if (!result.ok) return res.status(result.status).json({ ok: false, error: result.error });
  return res.json({
    ok: true,
    conversation: toConversationView(access.conversation, req.authUser.publicId, { includeMembers: true })
  });
});

for (const [action, patch] of [
  ['pin', { isPinned: true }],
  ['unpin', { isPinned: false }],
  ['mute', { isMuted: true }],
  ['unmute', { isMuted: false }],
  ['archive', { isArchived: true }],
  ['unarchive', { isArchived: false }]
]) {
  app.post(`/conversation/:publicId/${action}`, requireAuth, (req, res) => {
    const parsed = conversationPublicIdSchema.safeParse(req.params || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid conversation reference', issues: parsed.error.flatten() });
    const access = assertConversationAccess(parsed.data.publicId, req.authUser.publicId);
    if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
    updateConversationOwnState(access.conversation.publicId, req.authUser.publicId, patch);
    return res.json({
      ok: true,
      conversation: toConversationView(access.conversation, req.authUser.publicId, { includeMembers: true })
    });
  });
}

app.post('/conversation/:publicId/member/add', optionalAuth, (req, res) => {
  const auth = assertProtectedReadAccess(req, { allowInternalService: legacyConversationInternalAccess, allowDevFallback: false, label: 'conversation membership' });
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
  const conversation = normalizeConversationRow(findConversationByPublicId.get(req.params.publicId));
  if (!conversation) return res.status(404).json({ ok: false, error: 'Conversation not found' });
  const access = assertUserScopedAccess(req, resolveUserPublicId(conversation.createdByUserId), {
    allowInternalService: legacyConversationInternalAccess, allowDevFallback: false, label: 'conversation membership'
  });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  if (normalizeGroupRow(findGroupByConversationPublicId.get(conversation.publicId))) {
    return res.status(409).json({ ok: false, error: 'Group-backed conversations are synchronized through group membership APIs' });
  }
  const parsed = conversationMemberAddSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid conversation member payload', issues: parsed.error.flatten() });
  if (conversation.type === 'direct' || conversation.type === 'secure_direct') {
    const participants = new Set(getUniqueConversationUsers(conversation.publicId, { activeOnly: false }).map((member) => member.userId));
    participants.add(resolveUserPublicId(conversation.createdByUserId));
    participants.add(parsed.data.userId);
    if (participants.size > 2) return res.status(409).json({ ok: false, error: 'Direct conversation participants cannot be replaced or expanded' });
  }
  const deviceCheck = assertTrustedDevice(parsed.data.devicePublicId, parsed.data.userId);
  if (deviceCheck.error) return res.status(400).json({ ok: false, error: deviceCheck.error });
  const existing = normalizeConversationMemberRow(findConversationMemberLatest.get(req.params.publicId, parsed.data.userId, parsed.data.devicePublicId));
  if (existing) {
    updateConversationMemberState.run(parsed.data.role, parsed.data.status, existing.publicId);
    touchConversation.run(req.params.publicId);
    return res.json({ ok: true, created: false, member: normalizeConversationMemberRow(findConversationMemberLatest.get(req.params.publicId, parsed.data.userId, parsed.data.devicePublicId)), conversation: normalizeConversationRow(findConversationByPublicId.get(req.params.publicId)) });
  }
  const publicId = uuidv4();
  insertConversationMember.run(publicId, req.params.publicId, parsed.data.userId, parsed.data.devicePublicId, parsed.data.role, parsed.data.status);
  touchConversation.run(req.params.publicId);
  return res.status(201).json({ ok: true, created: true, member: normalizeConversationMemberRow(findConversationMemberLatest.get(req.params.publicId, parsed.data.userId, parsed.data.devicePublicId)), conversation: normalizeConversationRow(findConversationByPublicId.get(req.params.publicId)) });
});

app.post('/conversation/:publicId/member/remove', optionalAuth, (req, res) => {
  const auth = assertProtectedReadAccess(req, { allowInternalService: legacyConversationInternalAccess, allowDevFallback: false, label: 'conversation membership' });
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
  const conversation = normalizeConversationRow(findConversationByPublicId.get(req.params.publicId));
  if (!conversation) return res.status(404).json({ ok: false, error: 'Conversation not found' });
  const access = assertUserScopedAccess(req, resolveUserPublicId(conversation.createdByUserId), {
    allowInternalService: legacyConversationInternalAccess, allowDevFallback: false, label: 'conversation membership'
  });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  if (normalizeGroupRow(findGroupByConversationPublicId.get(conversation.publicId))) {
    return res.status(409).json({ ok: false, error: 'Group-backed conversations are synchronized through group membership APIs' });
  }
  const parsed = conversationMemberRemoveSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid conversation member removal payload', issues: parsed.error.flatten() });
  if (parsed.data.devicePublicId.startsWith('direct-member:')) {
    return res.status(409).json({ ok: false, error: 'Ordinary direct conversation members cannot be removed through device membership' });
  }
  const member = normalizeConversationMemberRow(findConversationMemberLatest.get(req.params.publicId, parsed.data.userId, parsed.data.devicePublicId));
  if (!member) return res.status(404).json({ ok: false, error: 'Conversation member not found' });
  removeConversationMember.run(member.publicId);
  touchConversation.run(req.params.publicId);
  return res.json({ ok: true, conversation: normalizeConversationRow(findConversationByPublicId.get(req.params.publicId)) });
});

app.post('/secure-session/create', optionalAuth, (req, res) => {
  const parsed = secureSessionCreateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure session payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const access = assertUserScopedAccess(req, resolveUserPublicId(data.senderUserId) || data.senderUserId, { allowInternalService: true, allowDevFallback: false, label: 'legacy secure-session creation' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const blockCheck = assertCanInteract(data.senderUserId, data.recipientUserId, 'Secure session creation');
  if (!blockCheck.ok) return res.status(blockCheck.status).json({ ok: false, error: blockCheck.error });
  const identity = validateSessionIdentity(data);
  if (identity.error) return res.status(400).json({ ok: false, error: identity.error });
  const keyAgreementCheck = validateSecureSessionKeyAgreementMode(data, identity);
  if (keyAgreementCheck.error) return res.status(400).json({ ok: false, error: keyAgreementCheck.error });
  const publicId = uuidv4();
  const rotationDueAt = data.rotationIntervalHours ? addHoursIso(data.rotationIntervalHours) : null;
  insertSecureSession.run(
    publicId,
    data.conversationPublicId,
    data.conversationPublicId,
    data.senderUserId,
    data.recipientUserId,
    data.senderDevicePublicId,
    data.recipientDevicePublicId,
    data.sessionMode,
    data.sessionVersion,
    data.algorithmSuite,
    data.keyAgreementMode,
    data.status,
    publicId,
    data.senderDevicePublicId,
    data.keyAgreementMode,
    data.rotationIntervalHours || null,
    data.rotationMessageLimit,
    null,
    data.status === 'active' ? 'healthy' : deriveSecureSessionHealthState({ status: data.status, expires_at: data.expiresAt || null }),
    0,
    0,
    0,
    null,
    rotationDueAt,
    null,
    null,
    null,
    null,
    data.expiresAt || null
  );
  return res.status(201).json({ ok: true, secureSession: toSecureSessionResponse(hydrateSecureSession(publicId)), authMode: access.mode, lifecycle: 'legacy_simulation_route' });
});

app.post('/secure-session/establish', requireAuth, (req, res) => {
  const parsed = secureSessionEstablishSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure session establishment payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  if (req.authUser.publicId !== data.senderUserId) return res.status(403).json({ ok: false, error: 'Authenticated sender mismatch for device-originated secure session establishment' });
  const blockCheck = assertCanInteract(data.senderUserId, data.recipientUserId, 'Secure session establishment');
  if (!blockCheck.ok) return res.status(blockCheck.status).json({ ok: false, error: blockCheck.error });
  const identity = validateSessionIdentity(data);
  if (identity.error) return res.status(400).json({ ok: false, error: identity.error });
  const keyAgreementCheck = validateSecureSessionKeyAgreementMode(data, identity);
  if (keyAgreementCheck.error) return res.status(400).json({ ok: false, error: keyAgreementCheck.error });
  const publicId = uuidv4();
  const rotationDueAt = data.rotationIntervalHours ? addHoursIso(data.rotationIntervalHours) : null;
  insertSecureSession.run(
    publicId,
    data.conversationPublicId,
    data.conversationPublicId,
    data.senderUserId,
    data.recipientUserId,
    data.senderDevicePublicId,
    data.recipientDevicePublicId,
    data.sessionMode,
    data.sessionVersion,
    data.algorithmSuite,
    data.keyAgreementMode,
    'active',
    publicId,
    data.establishedByDevicePublicId || data.senderDevicePublicId,
    data.establishmentMethod,
    data.rotationIntervalHours,
    data.rotationMessageLimit,
    null,
    'healthy',
    0,
    0,
    0,
    null,
    rotationDueAt,
    null,
    null,
    null,
    null,
    data.expiresAt || null
  );
  return res.status(201).json({ ok: true, secureSession: toSecureSessionResponse(hydrateSecureSession(publicId)), authMode: 'auth_user', lifecycle: 'device_originated_secure_session_v1' });
});

app.get('/secure-session/conversation/:conversationPublicId', optionalAuth, (req, res) => {
  const conversation = normalizeConversationRow(findConversationByPublicId.get(req.params.conversationPublicId));
  if (!conversation) return res.status(404).json({ ok: false, error: 'Conversation not found' });
  const access = req.authUser?.publicId
    ? assertConversationAccess(req.params.conversationPublicId, req.authUser.publicId)
    : assertProtectedReadAccess(req, { allowInternalService: true, allowDevFallback: false, label: 'legacy secure-session reads' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const sessions = hydrateSecureSessionList(req.params.conversationPublicId);
  return res.json({ ok: true, sessions: sessions.map(toSecureSessionResponse), authMode: access.mode || 'auth_user', lifecycle: 'legacy_simulation_route' });
});

app.get('/secure-session/:publicId', optionalAuth, (req, res) => {
  const secureSession = hydrateSecureSession(req.params.publicId);
  if (!secureSession) return res.status(404).json({ ok: false, error: 'Secure session not found' });
  const access = assertLegacySecureSessionAccess(req, secureSession, { label: 'legacy secure-session access', allowDevFallback: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  return res.json({ ok: true, secureSession: toSecureSessionResponse(secureSession), authMode: access.mode, lifecycle: 'legacy_simulation_route' });
});

app.post('/secure-session/:publicId/revoke', optionalAuth, (req, res) => {
  const existing = hydrateSecureSession(req.params.publicId);
  if (!existing) return res.status(404).json({ ok: false, error: 'Secure session not found' });
  const access = assertLegacySecureSessionAccess(req, existing, { label: 'legacy secure-session revoke', allowDevFallback: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const parsed = secureSessionRevokeSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure session revoke payload', issues: parsed.error.flatten() });
  const revokeReason = parsed.data.revokedReason || 'manual revoke';
  revokeSecureSession.run(revokeReason, revokeReason, req.params.publicId);
  return res.json({ ok: true, secureSession: toSecureSessionResponse(hydrateSecureSession(req.params.publicId)), authMode: access.mode, lifecycle: 'legacy_simulation_route' });
});

app.post('/secure-session/:publicId/rotate-sim', optionalAuth, (req, res) => {
  const existing = hydrateSecureSession(req.params.publicId);
  if (!existing) return res.status(404).json({ ok: false, error: 'Secure session not found' });
  const access = assertLegacySecureSessionAccess(req, existing, { label: 'legacy secure-session rotation', allowDevFallback: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const usability = assertUsableSecureSessionForSend(existing, 'legacy secure-session rotation');
  if (usability.error) return res.status(400).json({ ok: false, error: usability.error });
  const parsed = secureSessionRotateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure session rotation payload', issues: parsed.error.flatten() });
  const identity = validateSessionIdentity(existing);
  if (identity.error) return res.status(400).json({ ok: false, error: identity.error });
  const keyAgreementCheck = validateSecureSessionKeyAgreementMode(existing, identity);
  if (keyAgreementCheck.error) return res.status(400).json({ ok: false, error: keyAgreementCheck.error });
  const rotation = rotateSecureSessionLifecycle(existing, {
    rotationType: 'manual',
    rotationReason: parsed.data.revokedReason || 'rotated',
    expiresAt: parsed.data.expiresAt || existing.expiresAt || null,
    rotationIntervalHours: existing.rotationIntervalHours,
    rotationMessageLimit: existing.rotationMessageLimit
  });
  return res.json({ ok: true, ...rotation, oldSession: toSecureSessionResponse(rotation.oldSession), newSession: toSecureSessionResponse(rotation.newSession), authMode: access.mode, lifecycle: 'legacy_simulation_route' });
});

app.post('/secure-session/:publicId/rotate', requireAuth, (req, res) => {
  const existing = hydrateSecureSession(req.params.publicId);
  if (!existing) return res.status(404).json({ ok: false, error: 'Secure session not found' });
  const access = assertLegacySecureSessionAccess(req, existing, { label: 'secure-session rotation', allowInternalService: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const usability = assertUsableSecureSessionForSend(existing, 'secure-session rotation');
  if (usability.error) return res.status(400).json({ ok: false, error: usability.error });
  const parsed = secureSessionRotateRealSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure session rotation payload', issues: parsed.error.flatten() });
  const nextPayload = {
    conversationPublicId: existing.conversationPublicId,
    senderUserId: existing.senderUserId,
    recipientUserId: existing.recipientUserId,
    senderDevicePublicId: parsed.data.senderDevicePublicId || existing.senderDevicePublicId,
    recipientDevicePublicId: parsed.data.recipientDevicePublicId || existing.recipientDevicePublicId,
    sessionMode: existing.sessionMode,
    sessionVersion: Number(existing.sessionVersion) + 1,
    algorithmSuite: existing.algorithmSuite,
    keyAgreementMode: existing.keyAgreementMode,
    status: 'active'
  };
  const identity = validateSessionIdentity(nextPayload);
  if (identity.error) return res.status(400).json({ ok: false, error: identity.error });
  const keyAgreementCheck = validateSecureSessionKeyAgreementMode(nextPayload, identity);
  if (keyAgreementCheck.error) return res.status(400).json({ ok: false, error: keyAgreementCheck.error });
  const rotation = rotateSecureSessionLifecycle(existing, {
    rotationType: parsed.data.rotationType,
    rotationReason: parsed.data.rotationReason,
    senderDevicePublicId: nextPayload.senderDevicePublicId,
    recipientDevicePublicId: nextPayload.recipientDevicePublicId,
    expiresAt: parsed.data.expiresAt || existing.expiresAt || null,
    rotationIntervalHours: parsed.data.rotationIntervalHours || existing.rotationIntervalHours || null,
    rotationMessageLimit: parsed.data.rotationMessageLimit ?? existing.rotationMessageLimit
  });
  return res.json({ ok: true, ...rotation, oldSession: toSecureSessionResponse(rotation.oldSession), newSession: toSecureSessionResponse(rotation.newSession), authMode: 'auth_user', lifecycle: 'device_originated_secure_session_v1' });
});

app.post('/message/send', requireAuth, messageSendLimiter, (req, res) => {
  const parsed = messageSendSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid message payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const senderId = req.authUser.publicId;
  if (senderId !== data.sender && req.authUser.username !== data.sender) {
    return res.status(403).json({ ok: false, error: 'Authenticated sender mismatch for message send' });
  }
  const recipientId = resolveUserPublicId(data.recipient);
  if (!recipientId || recipientId === senderId) return res.status(400).json({ ok: false, error: 'A different registered recipient is required' });
  const senderAccess = assertConversationAccess(data.conversationId, senderId);
  if (!senderAccess.ok) return res.status(senderAccess.status).json({ ok: false, error: senderAccess.error });
  const recipientAccess = assertConversationAccess(data.conversationId, recipientId);
  if (!recipientAccess.ok) return res.status(403).json({ ok: false, error: 'Message recipient is not an active conversation participant' });
  if ((senderAccess.conversation.type === 'direct' || senderAccess.conversation.type === 'secure_direct')
      && getUniqueConversationUsers(data.conversationId, { activeOnly: false }).length !== 2) {
    return res.status(409).json({ ok: false, error: 'Direct messaging requires exactly two participants' });
  }
  const blockCheck = assertCanInteract(senderId, recipientId, 'Message send');
  if (!blockCheck.ok) return res.status(blockCheck.status).json({ ok: false, error: blockCheck.error });
  if (data.replyToMessagePublicId && data.conversationId) {
    const replyTarget = assertReplyTargetAccess(data.replyToMessagePublicId, data.conversationId, req.authUser.publicId);
    if (!replyTarget.ok) return res.status(replyTarget.status || 400).json({ ok: false, error: replyTarget.error });
  }
  const publicId = uuidv4();
  const result = insertMessage.run(
    publicId,
    data.conversationId,
    data.conversationId,
    senderId,
    null,
    recipientId,
    null,
    data.body,
    data.messageType,
    data.encryptionMode,
    JSON.stringify(data.metadata),
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    data.replyToMessagePublicId || null,
    null,
    null,
    0,
    null,
    null,
    null
  );
  return res.status(201).json({ ok: true, message: { id: Number(result.lastInsertRowid), publicId } });
});

app.post('/message/:messagePublicId/edit', requireAuth, (req, res) => {
  const params = messageActionParamsSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid message reference', issues: params.error.flatten() });
  const parsed = messageEditSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid edit payload', issues: parsed.error.flatten() });
  const access = getMessageConversationAccess(params.data.messagePublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  if (access.message.sender !== req.authUser.publicId) return res.status(403).json({ ok: false, error: 'Only the sender can edit this message' });
  if (access.message.deletedForEveryone) return res.status(409).json({ ok: false, error: 'Deleted-for-everyone messages cannot be edited' });
  if (access.message.secureMode === 'glowtalk_secure' || access.message.secureMode === 'glowtalk_secure_group' || access.message.encryption_mode !== 'plaintext') {
    return res.status(409).json({ ok: false, error: 'Secure messages cannot be edited server-side' });
  }
  const nextMetadata = { ...access.message.metadata, lastAction: 'edit' };
  const editedAt = new Date().toISOString();
  const nextEditCount = Number(access.message.editCount || 0) + 1;
  updateMessageEditByPublicId.run(parsed.data.body, JSON.stringify(nextMetadata), editedAt, req.authUser.publicId, nextEditCount, access.message.publicId);
  touchConversation.run(access.message.conversationPublicId);
  const updated = normalizeMessageRow(findMessageByPublicId.get(access.message.publicId));
  insertMessageAuditEvent('message_edited', updated, req.authUser.publicId, { editedAt, editCount: nextEditCount });
  return res.json({ ok: true, message: toMessageReadView(updated, req.authUser.publicId) });
});

app.post('/message/:messagePublicId/delete-for-me', requireAuth, (req, res) => {
  const params = messageActionParamsSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid message reference', issues: params.error.flatten() });
  const access = getMessageConversationAccess(params.data.messagePublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  const existingState = ensureMessageUserState(access.message.publicId, req.authUser.publicId);
  const deletedForMeAt = existingState.deletedForMeAt || new Date().toISOString();
  updateMessageUserStateDeleteForMe.run(1, deletedForMeAt, access.message.publicId, req.authUser.publicId);
  insertMessageAuditEvent('message_deleted_for_me', access.message, req.authUser.publicId, { deletedForMeAt, viewerOnly: true });
  return res.json({ ok: true, messagePublicId: access.message.publicId, ownState: ensureMessageUserState(access.message.publicId, req.authUser.publicId), visibility: 'hidden_for_current_user_only' });
});

app.post('/message/:messagePublicId/delete-for-everyone', requireAuth, (req, res) => {
  const params = messageActionParamsSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid message reference', issues: params.error.flatten() });
  const access = getMessageConversationAccess(params.data.messagePublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  if (!canDeleteMessageForEveryone(access, req.authUser.publicId)) {
    return res.status(403).json({ ok: false, error: 'Delete-for-everyone denied for this user' });
  }
  if (!access.message.deletedForEveryone) {
    const deletedAt = new Date().toISOString();
    const nextMetadata = { ...access.message.metadata, lastAction: 'delete_for_everyone' };
    markMessageDeletedForEveryoneByPublicId.run(deletedAt, req.authUser.publicId, MESSAGE_DELETED_PREVIEW, JSON.stringify(nextMetadata), access.message.publicId);
    touchConversation.run(access.message.conversationPublicId);
    const updated = normalizeMessageRow(findMessageByPublicId.get(access.message.publicId));
    insertMessageAuditEvent('message_deleted_for_everyone', updated, req.authUser.publicId, { deletedForEveryoneAt: deletedAt });
  }
  return res.json({ ok: true, message: toMessageReadView(findMessageByPublicId.get(access.message.publicId), req.authUser.publicId), visibility: 'redacted_for_all_authorized_viewers' });
});

app.post('/message/:messagePublicId/reaction', requireAuth, (req, res) => {
  const params = messageActionParamsSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid message reference', issues: params.error.flatten() });
  const parsed = messageReactionSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid reaction payload', issues: parsed.error.flatten() });
  if (!isSafeReactionValue(parsed.data.reaction)) return res.status(400).json({ ok: false, error: 'reaction must be a safe short emoji/string without control characters' });
  const access = getMessageConversationAccess(params.data.messagePublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  if (access.message.deletedForEveryone) return res.status(409).json({ ok: false, error: 'Cannot react to a deleted message' });
  upsertMessageReaction.run(access.message.publicId, req.authUser.publicId, parsed.data.reaction.trim());
  touchConversation.run(access.message.conversationPublicId);
  const updated = normalizeMessageRow(findMessageByPublicId.get(access.message.publicId));
  insertMessageAuditEvent('message_reaction_upserted', updated, req.authUser.publicId, { reaction: parsed.data.reaction.trim() });
  return res.json({ ok: true, message: toMessageReadView(updated, req.authUser.publicId), viewerReaction: normalizeMessageReactionRow(findMessageReactionByMessageAndUser.get(access.message.publicId, req.authUser.publicId)) });
});

app.delete('/message/:messagePublicId/reaction', requireAuth, (req, res) => {
  const params = messageActionParamsSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid message reference', issues: params.error.flatten() });
  const access = getMessageConversationAccess(params.data.messagePublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  deleteMessageReaction.run(access.message.publicId, req.authUser.publicId);
  touchConversation.run(access.message.conversationPublicId);
  const updated = normalizeMessageRow(findMessageByPublicId.get(access.message.publicId));
  insertMessageAuditEvent('message_reaction_removed', updated, req.authUser.publicId, {});
  return res.json({ ok: true, message: toMessageReadView(updated, req.authUser.publicId), viewerReaction: null });
});

app.post('/message/:messagePublicId/attachments/metadata', requireAuth, (req, res) => {
  if ((req.headers['content-type'] || '').includes('multipart/form-data')) {
    return res.status(415).json({ ok: false, error: 'Binary upload is not supported in Phase 3D Step 2. Metadata only.' });
  }
  const params = messageAttachmentParamsSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid message reference', issues: params.error.flatten() });
  const parsed = messageAttachmentMetadataCreateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid attachment metadata payload', issues: parsed.error.flatten() });
  const access = getMessageConversationAccess(params.data.messagePublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  if ((access.message.secureMode === 'glowtalk_secure' || access.message.secureMode === 'glowtalk_secure_group') && parsed.data.encryptionMode !== 'secure_envelope_future') {
    return res.status(400).json({ ok: false, error: 'Secure message attachments are metadata-only for now and must use encryptionMode secure_envelope_future' });
  }
  const publicId = uuidv4();
  insertMessageAttachment.run(
    publicId,
    access.message.publicId,
    access.message.conversationPublicId,
    access.message.metadata?.groupPublicId || null,
    req.authUser.publicId,
    parsed.data.attachmentType,
    parsed.data.fileName,
    parsed.data.mimeType,
    parsed.data.fileSizeBytes,
    parsed.data.storageStatus,
    null,
    null,
    parsed.data.encryptionMode
  );
  touchConversation.run(access.message.conversationPublicId);
  return res.status(201).json({
    ok: true,
    attachment: toMessageAttachmentReadView(listMessageAttachmentsByMessagePublicId.all(access.message.publicId).slice(-1)[0]),
    messagePublicId: access.message.publicId,
    conversationPublicId: access.message.conversationPublicId,
    metadataOnly: true,
    storagePolicy: 'No upload/storage implementation yet. storageRef and thumbnailRef remain null in Step 2.'
  });
});

app.get('/message/:messagePublicId/attachments', requireAuth, (req, res) => {
  const params = messageAttachmentParamsSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid message reference', issues: params.error.flatten() });
  const access = getMessageConversationAccess(params.data.messagePublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  return res.json({
    ok: true,
    messagePublicId: access.message.publicId,
    conversationPublicId: access.message.conversationPublicId,
    attachments: listMessageAttachmentsByMessagePublicId.all(access.message.publicId).map(toMessageAttachmentReadView),
    metadataOnly: true
  });
});

app.get('/conversation/:publicId/attachments', requireAuth, (req, res) => {
  const params = conversationPublicIdSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid conversation reference', issues: params.error.flatten() });
  const query = conversationAttachmentQuerySchema.safeParse(req.query || {});
  if (!query.success) return res.status(400).json({ ok: false, error: 'Invalid conversation attachment query', issues: query.error.flatten() });
  const access = assertConversationAccess(params.data.publicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  return res.json({
    ok: true,
    conversationPublicId: access.conversation.publicId,
    filters: query.data,
    attachments: listConversationAttachmentsView(access.conversation.publicId, query.data),
    metadataOnly: true
  });
});

app.get('/attachment/:attachmentPublicId', requireAuth, (req, res) => {
  const params = attachmentPublicIdParamsSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid attachment reference', issues: params.error.flatten() });
  const access = getAttachmentAccess(params.data.attachmentPublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  return res.json({
    ok: true,
    attachment: toMessageAttachmentReadView(findAttachmentByPublicId.get(access.attachment.publicId)),
    metadataOnly: true
  });
});

app.post('/attachment/:attachmentPublicId/state', requireAuth, (req, res) => {
  if ((req.headers['content-type'] || '').includes('multipart/form-data')) {
    return res.status(415).json({ ok: false, error: 'Binary upload is not supported in Phase 3D Step 3. Metadata only.' });
  }
  const params = attachmentPublicIdParamsSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid attachment reference', issues: params.error.flatten() });
  const parsed = attachmentStateUpdateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid attachment state payload', issues: parsed.error.flatten() });
  const access = getAttachmentAccess(params.data.attachmentPublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  if (!canUpdateAttachmentState(access, req.authUser.publicId)) {
    return res.status(403).json({ ok: false, error: 'Attachment state update denied for this user' });
  }
  if (!canTransitionAttachmentState(access.attachment.storageStatus, parsed.data.storageStatus)) {
    return res.status(409).json({ ok: false, error: `Invalid attachment state transition ${access.attachment.storageStatus} -> ${parsed.data.storageStatus}` });
  }
  const nextStorageRef = parsed.data.storageRef || null;
  const nextThumbnailRef = parsed.data.thumbnailRef || null;
  updateAttachmentStateByPublicId.run(parsed.data.storageStatus, nextStorageRef, nextThumbnailRef, access.attachment.publicId);
  insertAttachmentStateEvent.run(
    access.attachment.publicId,
    access.attachment.storageStatus,
    parsed.data.storageStatus,
    req.authUser.publicId,
    parsed.data.storageStatus === 'failed' ? (parsed.data.failureReason || null) : null
  );
  touchConversation.run(access.attachment.conversationPublicId);
  return res.json({
    ok: true,
    attachment: toMessageAttachmentReadView(findAttachmentByPublicId.get(access.attachment.publicId)),
    transition: {
      fromStatus: access.attachment.storageStatus,
      toStatus: parsed.data.storageStatus,
      failureReason: parsed.data.storageStatus === 'failed' ? (parsed.data.failureReason || null) : null
    },
    metadataOnly: true,
    storagePolicy: 'State changes are metadata-only in Step 3. No file upload or storage integration exists yet.'
  });
});

app.get('/attachment/:attachmentPublicId/state-history', requireAuth, (req, res) => {
  const params = attachmentPublicIdParamsSchema.safeParse(req.params || {});
  if (!params.success) return res.status(400).json({ ok: false, error: 'Invalid attachment reference', issues: params.error.flatten() });
  const access = getAttachmentAccess(params.data.attachmentPublicId, req.authUser.publicId);
  if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error });
  return res.json({
    ok: true,
    attachmentPublicId: access.attachment.publicId,
    history: listAttachmentStateEventsByAttachmentPublicId.all(access.attachment.publicId).map(normalizeAttachmentStateEventRow),
    metadataOnly: true
  });
});

app.post('/secure-message/simulate', requireAuth, secureSendLimiter, (req, res) => {
  const parsed = secureMessageSimSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure message simulation payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  if (req.authUser.publicId !== data.sender && req.authUser.username !== data.sender) {
    return res.status(403).json({ ok: false, error: 'Authenticated sender mismatch for secure message send' });
  }
  const bindingError = validateSecureBindingMetadata(data.metadata || {});
  if (bindingError) return res.status(400).json({ ok: false, error: bindingError });
  const blockCheck = assertCanInteract(data.sender, data.recipient, 'Secure message send');
  if (!blockCheck.ok) return res.status(blockCheck.status).json({ ok: false, error: blockCheck.error });
  const resolved = resolveSecureMessageSessionData(data);
  if (resolved.error) return res.status(400).json({ ok: false, error: resolved.error });
  if (data.messagePublicId && findMessageByPublicId.get(data.messagePublicId)) {
    return res.status(409).json({ ok: false, error: 'Secure message publicId already exists' });
  }
  const publicId = data.messagePublicId || uuidv4();
  const ttl = secureMessageTtlConfig(data.ttlMode);
  const expiresAt = computeSecureMessageExpiresAt(data.ttlMode);
  const safeMetadata = {
    ...data.metadata,
    simulated: true,
    ttl_mode: ttl.ttlMode,
    warning: 'GlowTalk Secure uses txHash as a public anchor only; confidentiality depends on private session secret material plus message salt.'
  };
  const result = insertMessage.run(
    publicId,
    data.conversationId,
    resolved.conversationPublicId,
    data.sender,
    resolved.senderDevicePublicId,
    data.recipient,
    resolved.recipientDevicePublicId,
    '[glowtalk_secure_envelope]',
    'secure_text',
    'aes-256-gcm',
    JSON.stringify(safeMetadata),
    data.ciphertext,
    data.txHash,
    data.messageSalt,
    data.nonce,
    data.authTag,
    data.algorithm,
    data.secureMode,
    resolved.secureSession ? resolved.secureSession.publicId : null,
    null,
    resolved.sessionMode,
    resolved.sessionVersion,
    resolved.algorithmSuite,
    resolved.keyAgreementMode,
    data.anchorType,
    null,
    expiresAt,
    ttl.ttlSeconds,
    ttl.deleteAfterDecrypt ? 1 : 0,
    null,
    null,
    null
  );
  const sessionUsage = resolved.secureSession ? recordSecureSessionUsage(resolved.secureSession.publicId, { sentIncrement: 1 }) : null;
  const autoRotation = resolved.secureSession ? maybeAutoRotateSecureSession(resolved.secureSession.publicId) : null;
  return res.status(201).json({ ok: true, simulated: true, message: { id: Number(result.lastInsertRowid), publicId, conversationPublicId: resolved.conversationPublicId, senderDevicePublicId: resolved.senderDevicePublicId, recipientDevicePublicId: resolved.recipientDevicePublicId, secureSessionPublicId: resolved.secureSession ? resolved.secureSession.publicId : null, txHash: data.txHash, secureMode: data.secureMode, sessionMode: resolved.sessionMode, sessionVersion: resolved.sessionVersion, algorithmSuite: resolved.algorithmSuite, keyAgreementMode: resolved.keyAgreementMode, anchorType: data.anchorType, algorithm: data.algorithm, ttlMode: ttl.ttlMode, ttlSeconds: ttl.ttlSeconds, deleteAfterDecrypt: ttl.deleteAfterDecrypt, expiresAt }, secureSession: sessionUsage ? toSecureSessionResponse(sessionUsage) : null, autoRotation: autoRotation ? { ...autoRotation, oldSession: toSecureSessionResponse(autoRotation.oldSession), newSession: toSecureSessionResponse(autoRotation.newSession) } : null });
});

app.get('/secure-message/:publicId', requireAuth, (req, res) => {
  const envelope = normalizeSecureEnvelopeRow(refreshSecureMessageLifecycleByPublicId(req.params.publicId));
  if (!envelope) return res.status(404).json({ ok: false, error: 'Secure message not found' });
  if (isMessageDeletedForUser(req.params.publicId, req.authUser.publicId)) {
    return res.status(404).json({ ok: false, error: 'Secure message not found for this user' });
  }
  if (envelope.secureMode === 'glowtalk_secure_group') {
    if (!envelope.groupPublicId) return res.status(409).json({ ok: false, error: 'Group secure envelope is missing group metadata' });
    const access = assertGroupMessagingAccess(envelope.groupPublicId, req.authUser.publicId, { repairAlignment: true });
    if (!access.ok) return res.status(access.status || 403).json({ ok: false, error: access.error, alignment: access.alignment });
  } else {
    const messageRow = findMessageByPublicId.get(req.params.publicId);
    if (!messageIncludesUser(messageRow, req.authUser.publicId)) {
      return res.status(403).json({ ok: false, error: 'Secure message access denied for this user' });
    }
  }
  return res.json({ ok: true, secureMessage: envelope });
});

app.post('/secure-message/:publicId/decrypt-ack', requireAuth, secureDecryptLimiter, (req, res) => {
  const messageRow = refreshSecureMessageLifecycleByPublicId(req.params.publicId);
  const secureMessage = normalizeSecureEnvelopeRow(messageRow);
  if (!secureMessage) return res.status(404).json({ ok: false, error: 'Secure message not found' });
  if (!messageIncludesUser(messageRow, req.authUser.publicId)) {
    return res.status(403).json({ ok: false, error: 'Secure message access denied for this user' });
  }
  if (secureMessage.recipient !== req.authUser.publicId) {
    return res.status(403).json({ ok: false, error: 'Only the intended recipient can acknowledge secure decrypt' });
  }
  if (secureMessage.lifecycleStatus === 'expired') {
    return res.status(410).json({ ok: false, error: 'Secure message expired before decrypt completed' });
  }
  if (secureMessage.lifecycleStatus !== 'active') {
    return res.status(410).json({ ok: false, error: `Secure message is no longer available (${secureMessage.deletionReason || secureMessage.lifecycleStatus})` });
  }
  markSecureMessageDecryptedByPublicId.run(req.params.publicId);
  if (secureMessage.secureSessionPublicId) {
    recordSecureSessionUsage(secureMessage.secureSessionPublicId, { decryptedIncrement: 1 });
  }
  if (secureMessage.deleteAfterDecrypt) {
    markSecureMessageDeletedByPublicId.run('deleted_after_decrypt', req.params.publicId);
  }
  const updated = normalizeSecureEnvelopeRow(refreshSecureMessageLifecycleByPublicId(req.params.publicId));
  const autoRotation = secureMessage.secureSessionPublicId ? maybeAutoRotateSecureSession(secureMessage.secureSessionPublicId) : null;
  return res.json({ ok: true, secureMessage: updated, autoRotation: autoRotation ? { ...autoRotation, oldSession: toSecureSessionResponse(autoRotation.oldSession), newSession: toSecureSessionResponse(autoRotation.newSession) } : null });
});

app.post('/messages/secure/cleanup-expired', optionalAuth, (req, res) => {
  const access = assertInternalWriteAccess(req, { label: 'secure-message cleanup', allowDevFallback: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const expiredCount = cleanupExpiredSecureMessages();
  return res.json({ ok: true, cleaned: expiredCount, mode: access.mode });
});

app.post('/secure-message/:publicId/fee/simulate-send', optionalAuth, (req, res) => {
  const parsed = secureMessageFeeSimSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure send fee payload', issues: parsed.error.flatten() });
  const messageRow = findMessageByPublicId.get(req.params.publicId);
  const secureMessage = normalizeSecureEnvelopeRow(messageRow);
  if (!secureMessage) return res.status(404).json({ ok: false, error: 'Secure message not found' });
  const access = assertUserScopedAccess(req, secureMessage.sender, { allowInternalService: true, label: 'secure fee simulation' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const event = createSecureMessageFeeEvent({
    messagePublicId: secureMessage.publicId,
    secureSessionPublicId: secureMessage.secureSessionPublicId,
    conversationPublicId: secureMessage.conversationPublicId,
    payerUserId: secureMessage.sender,
    payerRole: 'sender',
    feeType: 'secure_send_fee',
    amountUsd: secureMessageSenderFeeUsd,
    assetCode: parsed.data.assetCode,
    xlmEquivalentEstimate: parsed.data.xlmEquivalentEstimate,
    treasuryWallet: parsed.data.treasuryWallet,
    paymentIntentPublicId: parsed.data.paymentIntentPublicId,
    txHash: parsed.data.txHash || secureMessage.txHash,
    status: parsed.data.status
  });
  return res.status(201).json({ ok: true, feeEvent: event, authMode: access.mode, commercial: getCommercialConfig() });
});

app.post('/secure-message/:publicId/fee/simulate-unlock', optionalAuth, (req, res) => {
  const parsed = secureMessageFeeSimSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid secure unlock fee payload', issues: parsed.error.flatten() });
  const messageRow = findMessageByPublicId.get(req.params.publicId);
  const secureMessage = normalizeSecureEnvelopeRow(messageRow);
  if (!secureMessage) return res.status(404).json({ ok: false, error: 'Secure message not found' });
  const access = assertUserScopedAccess(req, secureMessage.recipient, { allowInternalService: true, label: 'secure unlock fee simulation' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const event = createSecureMessageFeeEvent({
    messagePublicId: secureMessage.publicId,
    secureSessionPublicId: secureMessage.secureSessionPublicId,
    conversationPublicId: secureMessage.conversationPublicId,
    payerUserId: secureMessage.recipient,
    payerRole: 'receiver',
    feeType: 'secure_unlock_fee',
    amountUsd: secureMessageReceiverUnlockFeeUsd,
    assetCode: parsed.data.assetCode,
    xlmEquivalentEstimate: parsed.data.xlmEquivalentEstimate,
    treasuryWallet: parsed.data.treasuryWallet,
    paymentIntentPublicId: parsed.data.paymentIntentPublicId,
    txHash: parsed.data.txHash || secureMessage.txHash,
    status: parsed.data.status
  });
  return res.status(201).json({ ok: true, feeEvent: event, authMode: access.mode, commercial: getCommercialConfig() });
});

app.get('/secure-message/:publicId/fees', optionalAuth, (req, res) => {
  const access = assertProtectedReadAccess(req, { allowInternalService: true, label: 'secure fee reads' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const messageRow = findMessageByPublicId.get(req.params.publicId);
  const secureMessage = normalizeSecureEnvelopeRow(messageRow);
  if (!secureMessage) return res.status(404).json({ ok: false, error: 'Secure message not found' });
  if (access.mode === 'auth_user' && !messageIncludesUser(messageRow, req.authUser.publicId)) {
    return res.status(403).json({ ok: false, error: 'Secure fee access denied for this user' });
  }
  const feeEvents = listSecureMessageFeeEventsByMessagePublicId.all(req.params.publicId).map(normalizeSecureMessageFeeEventRow);
  return res.json({ ok: true, feeEvents, authMode: access.mode, commercial: getCommercialConfig() });
});

app.get('/treasury/fee-events', optionalAuth, (req, res) => {
  const access = assertProtectedReadAccess(req, { allowInternalService: true, label: 'treasury fee-event reads' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const userId = String(req.query.userId || '').trim() || null;
  let feeEvents = userId
    ? listSecureMessageFeeEventsByUserId.all(userId, limit).map(normalizeSecureMessageFeeEventRow)
    : listSecureMessageFeeEvents.all(limit).map(normalizeSecureMessageFeeEventRow);

  if (access.mode === 'auth_user') {
    feeEvents = feeEvents.filter((event) => secureMessageFeeEventIncludesUser(event, req.authUser.publicId));
  }

  return res.json({ ok: true, feeEvents, authMode: access.mode, commercial: getCommercialConfig() });
});

app.post('/subscription/simulate', optionalAuth, (req, res) => {
  const parsed = secureSubscriptionSimCreateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid subscription simulation payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const access = assertUserScopedAccess(req, data.userId, { allowInternalService: true, label: 'subscription simulation' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });

  const amountUsd = data.amountUsd
    || (data.feeType === 'subscription_intro' ? secureSubIntroPriceUsd : (data.feeType === 'subscription_standard' ? secureSubStandardPriceUsd : '0.00'));
  const currentPeriodStart = data.currentPeriodStart || new Date().toISOString();
  const currentPeriodEnd = data.currentPeriodEnd || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const feeEvent = createSecureMessageFeeEvent({
    payerUserId: data.userId,
    payerRole: 'sender',
    feeType: data.feeType,
    amountUsd,
    assetCode: data.assetCode,
    xlmEquivalentEstimate: data.xlmEquivalentEstimate,
    treasuryWallet: data.treasuryWallet,
    status: 'simulated'
  });

  let subscription = normalizeSecureSubscriptionRow(findSecureSubscriptionByUserId.get(data.userId));
  if (subscription) {
    updateSecureSubscriptionByPublicId.run(
      data.planCode,
      data.status,
      secureSubIntroPriceUsd,
      secureSubIntroMonths,
      secureSubStandardPriceUsd,
      currentPeriodStart,
      currentPeriodEnd,
      feeEvent.publicId,
      subscription.publicId
    );
    subscription = normalizeSecureSubscriptionRow(findSecureSubscriptionByUserId.get(data.userId));
  } else {
    const publicId = uuidv4();
    insertSecureSubscription.run(
      publicId,
      data.userId,
      data.planCode,
      data.status,
      secureSubIntroPriceUsd,
      secureSubIntroMonths,
      secureSubStandardPriceUsd,
      currentPeriodStart,
      currentPeriodEnd,
      feeEvent.publicId
    );
    subscription = normalizeSecureSubscriptionRow(findSecureSubscriptionByUserId.get(data.userId));
  }

  return res.status(201).json({ ok: true, subscription, feeEvent, authMode: access.mode, commercial: getCommercialConfig() });
});

app.get('/subscription/:userId/status', optionalAuth, (req, res) => {
  const access = assertUserScopedAccess(req, req.params.userId, { allowInternalService: true, label: 'subscription status reads' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const subscription = normalizeSecureSubscriptionRow(findSecureSubscriptionByUserId.get(req.params.userId));
  const feeEvents = listSecureMessageFeeEventsByUserId.all(req.params.userId, 50)
    .map(normalizeSecureMessageFeeEventRow)
    .filter((event) => ['subscription_intro', 'subscription_standard', 'enterprise_plan'].includes(event.feeType));
  return res.json({ ok: true, subscription, feeEvents, authMode: access.mode, commercial: getCommercialConfig() });
});

app.get('/message/poll', requireAuth, (req, res) => {
  const recipient = req.query.recipient;
  if (!recipient) return res.status(400).json({ ok: false, error: 'recipient is required' });
  const { publicId, username } = req.authUser;
  if (recipient !== publicId && recipient !== username) {
    return res.status(403).json({ ok: false, error: 'Message poll access denied for this recipient' });
  }
  const page = directMessagePageSchema.safeParse(req.query || {});
  if (!page.success) return res.status(400).json({ ok: false, error: 'Invalid message page request' });
  const { sinceId, limit } = page.data;
  // Hide rows before paging so a deleted-for-me item cannot stall the client's cursor.
  const messages = pollMessages.all(publicId, recipient, sinceId, publicId, limit)
    .filter((row) => messageIncludesUser(row, publicId))
    .map((message) => toMessageReadView(message, publicId));
  return res.json({ ok: true, messages });
});

app.post('/wallet/register', optionalAuth, (req, res) => {
  const parsed = walletRegisterSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid wallet registration payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const access = assertWalletAccess(req, data.userId, { allowDevFallback: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const existing = getWalletByUserId.get(data.userId);
  if (existing) {
    updateWallet.run(data.stellarPublicKey, data.label || null, data.custodyModel, data.network || null, data.userId);
    return res.json({ ok: true, created: false, wallet: normalizeWalletRow(getWalletByUserId.get(data.userId)), authMode: access.mode });
  }
  const publicId = uuidv4();
  insertWallet.run(publicId, data.userId, data.stellarPublicKey, data.label || null, data.custodyModel, data.network || null, null, null, 'registered', null);
  return res.status(201).json({ ok: true, created: true, wallet: normalizeWalletRow(getWalletByPublicId.get(publicId)), authMode: access.mode });
});

app.post('/wallet/sync-result', optionalAuth, (req, res) => {
  const parsed = walletSyncResultSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid wallet sync result payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const access = assertWalletAccess(req, data.userId, { allowInternalService: true, allowDevFallback: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  let wallet = data.walletPublicId ? normalizeWalletRow(getWalletByPublicId.get(data.walletPublicId)) : null;
  if (!wallet) {
    wallet = normalizeWalletRow(getWalletByUserId.get(data.userId));
  }
  if (!wallet) return res.status(404).json({ ok: false, error: 'Wallet not found for sync result' });
  if (wallet.userId !== data.userId) return res.status(403).json({ ok: false, error: 'Wallet sync user mismatch' });

  const nextBalance = data.lastKnownBalance == null ? wallet.lastKnownBalance || null : data.lastKnownBalance;

  if (wallet.publicId) {
    updateWalletSyncByPublicId.run(data.stellarPublicKey, data.network, nextBalance, data.lastSyncedAt, data.syncStatus, data.syncError || null, wallet.publicId);
    wallet = normalizeWalletRow(getWalletByPublicId.get(wallet.publicId));
  } else {
    updateWalletSyncByUserId.run(data.stellarPublicKey, data.network, nextBalance, data.lastSyncedAt, data.syncStatus, data.syncError || null, wallet.userId);
    wallet = normalizeWalletRow(getWalletByUserId.get(wallet.userId));
  }

  return res.json({ ok: true, wallet, authMode: access.mode });
});

app.get('/wallet/public/:publicId', optionalAuth, (req, res) => {
  const wallet = normalizeWalletRow(getWalletByPublicId.get(req.params.publicId));
  if (!wallet) return res.status(404).json({ ok: false, error: 'Wallet not found' });
  const access = assertWalletAccess(req, wallet.userId, { allowDevFallback: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  return res.json({ ok: true, wallet, authMode: access.mode });
});

app.get('/wallet/:userId', optionalAuth, (req, res) => {
  const access = assertWalletAccess(req, req.params.userId, { allowDevFallback: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const wallet = normalizeWalletRow(getWalletByUserId.get(req.params.userId));
  if (!wallet) return res.status(404).json({ ok: false, error: 'Wallet not found' });
  return res.json({ ok: true, wallet, authMode: access.mode });
});

app.post('/payment-intent/create', optionalAuth, paymentIntentLimiter, (req, res) => {
  const parsed = paymentIntentCreateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid payment intent payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  const access = assertUserScopedAccess(req, data.senderUserId, { allowInternalService: true, allowDevFallback: false, label: 'payment intent creation' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  if (data.senderUserId === data.recipientUserId) return res.status(400).json({ ok: false, error: 'senderUserId and recipientUserId must differ' });
  if (data.status === 'cancelled') return res.status(400).json({ ok: false, error: 'New payment intents cannot start as cancelled' });
  const blockCheck = assertCanInteract(data.senderUserId, data.recipientUserId, 'Payment intent creation');
  if (!blockCheck.ok) return res.status(blockCheck.status).json({ ok: false, error: blockCheck.error });

  const senderWallet = normalizeWalletRow(getWalletByUserId.get(data.senderUserId));
  if (!senderWallet) return res.status(400).json({ ok: false, error: 'Sender wallet is not registered' });
  if (senderWallet.stellarPublicKey !== data.senderWalletPublicKey) {
    return res.status(400).json({ ok: false, error: 'senderWalletPublicKey does not match the registered sender wallet' });
  }

  const recipientWallet = normalizeWalletRow(getWalletByUserId.get(data.recipientUserId));
  if (!recipientWallet) return res.status(400).json({ ok: false, error: 'Recipient wallet is not registered' });
  if (recipientWallet.stellarPublicKey !== data.recipientWalletPublicKey) {
    return res.status(400).json({ ok: false, error: 'recipientWalletPublicKey does not match the registered recipient wallet' });
  }

  if (data.relatedConversationPublicId && !findConversationByPublicId.get(data.relatedConversationPublicId)) {
    return res.status(400).json({ ok: false, error: 'relatedConversationPublicId not found' });
  }
  if (data.relatedMessagePublicId && !findMessageByPublicId.get(data.relatedMessagePublicId)) {
    return res.status(400).json({ ok: false, error: 'relatedMessagePublicId not found' });
  }

  const publicId = uuidv4();
  insertPaymentIntent.run(
    publicId,
    data.senderUserId,
    data.recipientUserId,
    data.senderWalletPublicKey,
    data.recipientWalletPublicKey,
    data.amount,
    data.assetCode,
    data.memo || null,
    data.status,
    null,
    data.relatedConversationPublicId || null,
    data.relatedMessagePublicId || null
  );
  return res.status(201).json({ ok: true, paymentIntent: normalizePaymentIntentRow(findPaymentIntentByPublicId.get(publicId)), authMode: access.mode });
});

app.get('/payment-intent/user/:userId', optionalAuth, (req, res) => {
  const access = assertUserScopedAccess(req, req.params.userId, { allowInternalService: true, allowDevFallback: false, label: 'payment intent reads' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const paymentIntents = listPaymentIntentsByUserId.all(req.params.userId, req.params.userId).map(normalizePaymentIntentRow);
  return res.json({ ok: true, paymentIntents, authMode: access.mode });
});

app.get('/payment-intent/:publicId', optionalAuth, (req, res) => {
  const access = assertProtectedReadAccess(req, { allowInternalService: true, allowDevFallback: false, label: 'payment intent reads' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const paymentIntent = normalizePaymentIntentRow(findPaymentIntentByPublicId.get(req.params.publicId));
  if (!paymentIntent) return res.status(404).json({ ok: false, error: 'Payment intent not found' });
  if (access.mode === 'auth_user' && !paymentIntentIncludesUser(paymentIntent, req.authUser.publicId)) {
    return res.status(403).json({ ok: false, error: 'Payment intent access denied for this user' });
  }
  return res.json({ ok: true, paymentIntent, authMode: access.mode });
});

app.post('/payment-intent/:publicId/cancel', optionalAuth, (req, res) => {
  const parsed = paymentIntentCancelSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid payment intent cancel payload', issues: parsed.error.flatten() });
  const paymentIntent = normalizePaymentIntentRow(findPaymentIntentByPublicId.get(req.params.publicId));
  if (!paymentIntent) return res.status(404).json({ ok: false, error: 'Payment intent not found' });
  const access = assertUserScopedAccess(req, paymentIntent.senderUserId, { allowInternalService: true, allowDevFallback: false, label: 'payment intent cancellation' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  if (paymentIntent.status === 'cancelled') return res.json({ ok: true, paymentIntent, authMode: access.mode });
  if (['submitted', 'confirmed'].includes(paymentIntent.status)) {
    return res.status(409).json({ ok: false, error: `Cannot cancel payment intent in status ${paymentIntent.status}` });
  }
  cancelPaymentIntentByPublicId.run(paymentIntent.publicId);
  const cancelled = normalizePaymentIntentRow(findPaymentIntentByPublicId.get(paymentIntent.publicId));
  return res.json({ ok: true, paymentIntent: cancelled, authMode: access.mode, note: parsed.data.reason || null });
});

app.post('/payment-intent/:publicId/status', optionalAuth, (req, res) => {
  const parsed = paymentIntentStatusUpdateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid payment intent status payload', issues: parsed.error.flatten() });
  const paymentIntent = normalizePaymentIntentRow(findPaymentIntentByPublicId.get(req.params.publicId));
  if (!paymentIntent) return res.status(404).json({ ok: false, error: 'Payment intent not found' });
  const access = assertUserScopedAccess(req, paymentIntent.senderUserId, { allowInternalService: true, allowDevFallback: false, label: 'payment intent status update' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });

  const data = parsed.data;
  if (!assertPaymentIntentStatusTransition(paymentIntent.status, data.status)) {
    return res.status(409).json({ ok: false, error: `Invalid payment intent transition from ${paymentIntent.status} to ${data.status}` });
  }
  if (data.status === 'submitted' && !data.txHash) {
    return res.status(400).json({ ok: false, error: 'txHash is required when marking submitted' });
  }
  if (data.status === 'confirmed' && !data.txHash && !paymentIntent.txHash) {
    return res.status(400).json({ ok: false, error: 'txHash is required when marking confirmed' });
  }
  if (data.status === 'failed' && !data.failureReason) {
    return res.status(400).json({ ok: false, error: 'failureReason is required when marking failed' });
  }

  const submittedAt = data.status === 'submitted'
    ? (data.submittedAt || new Date().toISOString())
    : data.submittedAt || null;
  const confirmedAt = data.status === 'confirmed'
    ? (data.confirmedAt || new Date().toISOString())
    : data.confirmedAt || null;

  updatePaymentIntentStatusByPublicId.run(
    data.status,
    data.txHash || paymentIntent.txHash || null,
    submittedAt,
    confirmedAt,
    data.failureReason || null,
    data.status,
    paymentIntent.publicId
  );

  return res.json({ ok: true, paymentIntent: normalizePaymentIntentRow(findPaymentIntentByPublicId.get(paymentIntent.publicId)), authMode: access.mode });
});

app.post('/transactions/record', optionalAuth, (req, res) => {
  const access = assertInternalWriteAccess(req, { label: 'transaction recording', allowDevFallback: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const parsed = transactionRecordSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid transaction record payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  if (data.relatedMessagePublicId && !findMessageByPublicId.get(data.relatedMessagePublicId)) return res.status(400).json({ ok: false, error: 'relatedMessagePublicId not found' });
  const stored = upsertTransaction(data);
  return res.status(stored.created ? 201 : 200).json({ ok: true, created: stored.created, transaction: normalizeTransactionRow(stored.row), authMode: access.mode });
});

app.get('/transactions', optionalAuth, (req, res) => {
  const access = assertProtectedReadAccess(req, { allowInternalService: true, allowDevFallback: false, label: 'transaction reads' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const transactions = listTransactions.all(limit).map(normalizeTransactionRow);
  const visibleTransactions = access.mode === 'auth_user'
    ? transactions.filter((transaction) => transactionIncludesUser(transaction, req.authUser.publicId))
    : transactions;
  return res.json({ ok: true, transactions: visibleTransactions, authMode: access.mode });
});

app.get('/transactions/:publicId', optionalAuth, (req, res) => {
  const access = assertProtectedReadAccess(req, { allowInternalService: true, allowDevFallback: false, label: 'transaction reads' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const row = normalizeTransactionRow(findTransactionByPublicId.get(req.params.publicId));
  if (!row) return res.status(404).json({ ok: false, error: 'Transaction not found' });
  if (access.mode === 'auth_user' && !transactionIncludesUser(row, req.authUser.publicId)) {
    return res.status(403).json({ ok: false, error: 'Transaction access denied for this user' });
  }
  return res.json({ ok: true, transaction: row, authMode: access.mode });
});

app.post('/audit/relay', optionalAuth, (req, res) => {
  const access = assertInternalWriteAccess(req, { label: 'audit relay', allowDevFallback: false });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const parsed = auditRelaySchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid audit relay payload', issues: parsed.error.flatten() });
  const data = parsed.data;
  if (data.relatedMessagePublicId && !findMessageByPublicId.get(data.relatedMessagePublicId)) return res.status(400).json({ ok: false, error: 'relatedMessagePublicId not found' });
  const publicId = uuidv4();
  const result = insertAudit.run(publicId, data.eventType, data.sender || null, data.recipient || null, data.amount || null, data.assetCode, data.transactionHash || null, data.conversationId || null, data.relatedMessageId || null, data.relatedMessagePublicId || null, data.relatedTransactionPublicId || null, data.confirmationState, JSON.stringify(data.payload || {}));
  if (data.relatedTransactionPublicId) updateTransactionAuditLink.run(publicId, data.relatedMessagePublicId || null, data.relatedTransactionPublicId);
  return res.status(201).json({ ok: true, auditEvent: { id: Number(result.lastInsertRowid), publicId }, authMode: access.mode });
});

app.get('/audit/events', optionalAuth, (req, res) => {
  const access = assertProtectedReadAccess(req, { allowInternalService: true, allowDevFallback: false, label: 'audit reads' });
  if (!access.ok) return res.status(access.status).json({ ok: false, error: access.error });
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const events = recentAudit.all(limit).map(normalizeAuditRow);
  const visibleEvents = access.mode === 'auth_user'
    ? events.filter((event) => auditEventIncludesUser(event, req.authUser.publicId))
    : events;
  return res.json({ ok: true, events: visibleEvents, authMode: access.mode });
});

function backfillGroupConversationAlignment() {
  const groups = listGroups.all().map(normalizeGroupRow);
  let misaligned = 0;
  for (const group of groups) {
    try {
      const alignment = assertGroupConversationMembershipAligned(group, { repair: true });
      if (!alignment.ok) {
        misaligned += 1;
        logger.warn({ groupId: group.publicId, error: alignment.error }, 'group conversation alignment bootstrap failed');
        continue;
      }
      if (!alignment.aligned) {
        misaligned += 1;
        logger.warn({ groupId: group.publicId, alignment }, 'group conversation alignment requires manual review');
      }
    } catch (error) {
      misaligned += 1;
      logger.warn({ groupId: group.publicId, error: error.message }, 'group conversation alignment bootstrap threw');
    }
  }
  logger.info({ groupsChecked: groups.length, misaligned }, 'group conversation alignment bootstrap complete');
}

backfillGroupConversationAlignment();

if (require.main === module) {
  app.listen(port, host, () => logger.info({ host, port, dbFile: path.basename(dbPath), internalServiceTokenConfigured: Boolean(internalServiceToken), jwtConfigured: Boolean(configuredJwtSecret) }, 'glowtalk-micro listening'));
}

module.exports = { app, closeDatabase: () => db.close() };
