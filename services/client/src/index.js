require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Command } = require('commander');
const { z } = require('zod');
const StellarSdk = require('../../heavy/node_modules/@stellar/stellar-sdk');

const program = new Command();
const microBaseUrl = process.env.MICRO_BASE_URL || 'http://127.0.0.1:3100';
const heavyApiBase = process.env.HEAVY_API_BASE || 'http://127.0.0.1:4100';
const heavyWatcherBase = process.env.HEAVY_WATCHER_BASE || 'http://127.0.0.1:4160';
const sender = process.env.CLIENT_SENDER || 'alice';
const recipient = process.env.CLIENT_RECIPIENT || 'bob';
const conversationId = process.env.CLIENT_CONVERSATION_ID || 'conv-001';
const defaultWalletLabel = process.env.CLIENT_WALLET_LABEL || 'Primary Wallet';
const defaultWalletKey = process.env.CLIENT_WALLET_PUBLIC_KEY || 'GTESTPUBLICKEYPLACEHOLDER1234567890';
const defaultSimulatedSessionSecret = process.env.CLIENT_SECURE_SIM_SESSION_SECRET || 'glowtalk-dev-shared-secret';
const sessionFilePath = path.resolve(process.cwd(), process.env.CLIENT_SESSION_FILE || '.glowtalk-cli-session.json');
const deviceKeyStorePath = path.resolve(process.cwd(), process.env.CLIENT_DEVICE_KEYSTORE_FILE || '.glowtalk-device-keystore.json');
const testnetFriendbotUrl = process.env.STELLAR_FRIENDBOT_URL || 'https://friendbot.stellar.org';
const testnetHorizonUrl = process.env.STELLAR_TESTNET_HORIZON_URL || process.env.HEAVY_API_STELLAR_HORIZON_URL || 'https://horizon-testnet.stellar.org';
const publicHorizonUrl = process.env.STELLAR_PUBLIC_HORIZON_URL || 'https://horizon.stellar.org';
const internalServiceToken = process.env.INTERNAL_SERVICE_TOKEN || (process.env.NODE_ENV !== 'production' ? 'dev-internal-token-change-me' : null);
const SUPPORTED_ALGORITHM_SUITES = ['AES-256-GCM-HKDF-SHA256', 'AES-256-GCM-HKDF-SHA256-SIM'];
const SESSION_MODES = ['standard', 'glowtalk_secure', 'premium_hybrid_simulated'];
const MESSAGE_SESSION_MODES = ['standard-session-simulated', 'premium-hybrid-simulated'];
const ALGORITHM_SUITES = ['AES-256-GCM-HKDF-SHA256', 'FUTURE_X25519_MLKEM768_AES256GCM'];
const KEY_AGREEMENT_MODES = ['dev_shared_secret_sim', 'device_x25519_hkdf_v1', 'x25519_future', 'hybrid_x25519_mlkem768_future'];
const SECURE_GROUP_ALGORITHM_SUITES = ['AES-256-GCM-HKDF-SHA256-SIM', 'FUTURE_X25519_MLKEM768_AES256GCM'];
const SECURE_GROUP_KEY_AGREEMENT_MODES = ['dev_shared_secret_group_sim', 'future_per_device_fanout', 'future_hybrid_pqc'];
const DEVICE_TRUST_STATUSES = ['trusted', 'untrusted', 'revoked'];
const CONVERSATION_TYPES = ['direct', 'group', 'secure_direct', 'secure_group'];
const MEMBER_ROLES = ['owner', 'admin', 'member'];
const GROUP_MEMBER_ROLES = ['admin', 'moderator', 'member'];
const PROFILE_DISCOVERABILITY = ['public', 'contacts_only', 'private', 'nobody'];
const PROFILE_WALLET_VISIBILITY = ['hidden', 'payment_only', 'contacts', 'public'];
const PROFILE_LAST_SEEN_VISIBILITY = ['everyone', 'contacts', 'nobody'];
const SECURITY_NOTIFICATION_TRIAGE_STATUSES = ['new', 'acknowledged', 'investigating', 'resolved'];
const SECURITY_NOTIFICATION_SEVERITIES = ['low', 'medium', 'high'];
const ATTACHMENT_TYPES = ['image', 'video', 'audio', 'document', 'file'];
const ATTACHMENT_STORAGE_STATUSES = ['metadata_only', 'pending_upload', 'uploaded', 'failed', 'deleted'];
const SECURE_BINDING_MODES = ['hkdf_tx_hash_v1'];
const SECURE_MESSAGE_TTL_MODES = ['24h', '3h', '1h', '10m', 'after_decrypt'];
const SECURE_BINDING_VERSION = 1;

const sendSchema = z.object({ body: z.string().min(1) });
const messageActionCliSchema = z.object({ messagePublicId: z.string().uuid() });
const messageEditCliSchema = z.object({ messagePublicId: z.string().uuid(), body: z.string().min(1).max(4000) });
const messageReactionCliSchema = z.object({ messagePublicId: z.string().uuid(), reaction: z.string().trim().min(1).max(32) });
const attachmentMetadataCliSchema = z.object({
  messagePublicId: z.string().uuid(),
  attachmentType: z.enum(ATTACHMENT_TYPES),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  fileSizeBytes: z.coerce.number().int().min(0),
  storageStatus: z.enum(ATTACHMENT_STORAGE_STATUSES).default('metadata_only'),
  encryptionMode: z.enum(['none', 'secure_envelope_future']).default('none')
});
const messageAttachmentListSchema = z.object({ messagePublicId: z.string().uuid() });
const conversationAttachmentListSchema = z.object({ conversationPublicId: z.string().uuid(), type: z.enum(ATTACHMENT_TYPES).optional(), limit: z.coerce.number().int().min(1).max(200).default(100) });
const searchConversationsCliSchema = z.object({ q: z.string().optional(), participant: z.string().optional(), group: z.string().optional(), type: z.enum(['direct', 'group', 'all']).default('all'), archived: z.boolean().optional(), pinned: z.boolean().optional(), limit: z.coerce.number().int().min(1).max(200).default(50) });
const searchMessagesCliSchema = z.object({ q: z.string().optional(), conversationPublicId: z.string().uuid().optional(), groupPublicId: z.string().uuid().optional(), senderUserPublicId: z.string().uuid().optional(), recipientUserPublicId: z.string().uuid().optional(), txHash: z.string().optional(), paymentIntentPublicId: z.string().uuid().optional(), secure: z.boolean().optional(), hasAttachments: z.boolean().optional(), dateFrom: z.string().optional(), dateTo: z.string().optional(), limit: z.coerce.number().int().min(1).max(200).default(50) });
const searchAttachmentsCliSchema = z.object({ q: z.string().optional(), conversationPublicId: z.string().uuid().optional(), groupPublicId: z.string().uuid().optional(), messagePublicId: z.string().uuid().optional(), attachmentType: z.enum(ATTACHMENT_TYPES).optional(), mimeType: z.string().optional(), fileName: z.string().optional(), dateFrom: z.string().optional(), dateTo: z.string().optional(), limit: z.coerce.number().int().min(1).max(200).default(50) });
const attachmentIdSchema = z.object({ attachmentPublicId: z.string().uuid() });
const attachmentStateCliSchema = z.object({ attachmentPublicId: z.string().uuid(), storageStatus: z.enum(ATTACHMENT_STORAGE_STATUSES), failureReason: z.string().trim().max(500).optional(), storageRef: z.string().trim().max(120).optional(), thumbnailRef: z.string().trim().max(120).optional() });
const profileUsernameSchema = z.string().min(3).max(32).regex(/^[A-Za-z0-9_]+$/).refine((value) => !value.startsWith('_') && !value.endsWith('_'), { message: 'Username cannot start or end with underscore' });
const authRegisterSchema = z.object({ email: z.string().email(), username: profileUsernameSchema, displayName: z.string().min(1), password: z.string().min(8) });
const authLoginSchema = z.object({ emailOrUsername: z.string().min(1), password: z.string().min(1), devicePublicId: z.string().optional() });
const walletRegisterSchema = z.object({ userId: z.string().min(1), stellarPublicKey: z.string().min(1), label: z.string().min(1).optional(), custodyModel: z.enum(['self-custody', 'managed-custody', 'hybrid', 'development']).default('self-custody'), network: z.string().optional() });
const txGetSchema = z.object({ publicId: z.string().min(1) });
const profileUpdateSchema = z.object({ username: profileUsernameSchema.optional(), displayName: z.string().min(1).max(120).optional(), profilePhotoUrl: z.string().url().max(2048).optional().nullable(), bio: z.string().max(280).optional().nullable(), statusText: z.string().max(140).optional().nullable(), discoverability: z.enum(PROFILE_DISCOVERABILITY).optional(), walletVisibility: z.enum(PROFILE_WALLET_VISIBILITY).optional(), lastSeenVisibility: z.enum(PROFILE_LAST_SEEN_VISIBILITY).optional() }).refine((data) => Object.keys(data).length > 0, { message: 'At least one profile field must be provided' });
const contactRequestCreateSchema = z.object({ recipientUsername: profileUsernameSchema });
const contactRequestActionSchema = z.object({ id: z.coerce.number().int().positive() });
const contactUserActionSchema = z.object({ userPublicId: z.string().uuid() });
const contactBlockSchema = z.object({ targetUsername: profileUsernameSchema, reason: z.string().trim().max(280).optional() });
const contactNicknameSchema = z.object({ userPublicId: z.string().uuid(), nickname: z.string().trim().min(1).max(120) });
const groupCreateSchema = z.object({ name: z.string().trim().min(1).max(120), description: z.string().trim().max(500).optional(), avatarUrl: z.string().url().max(2048).optional(), privacy: z.literal('invite_only').default('invite_only'), groupType: z.literal('standard').default('standard') });
const groupIdSchema = z.object({ groupId: z.string().uuid() });
const groupMessageSendSchema = z.object({ groupId: z.string().uuid(), body: z.string().trim().min(1).max(4000), replyToMessagePublicId: z.string().uuid().optional() });
const groupSecureSendSchema = z.object({ groupId: z.string().uuid(), plaintext: z.string().min(1), secureSessionPublicId: z.string().optional(), secureGroupSessionPublicId: z.string().uuid().optional(), allowStaleSession: z.boolean().default(false), sessionSecret: z.string().min(1), sessionMode: z.enum(MESSAGE_SESSION_MODES).default('standard-session-simulated'), anchorType: z.enum(['micro-payment-recipient', 'micro-payment-anchor-wallet', 'fee-sponsored-future', 'memo-hash-future']).default('micro-payment-anchor-wallet'), txHash: z.string().min(1).optional() });
const groupSecureDecryptSchema = z.object({ groupId: z.string().uuid(), publicId: z.string().min(1), sessionSecret: z.string().min(1) });
const groupSecureSessionCreateSchema = z.object({ groupId: z.string().uuid(), algorithmSuite: z.enum(SECURE_GROUP_ALGORITHM_SUITES).default('AES-256-GCM-HKDF-SHA256-SIM'), keyAgreementMode: z.enum(SECURE_GROUP_KEY_AGREEMENT_MODES).default('dev_shared_secret_group_sim') });
const groupSecureSessionGetSchema = z.object({ groupId: z.string().uuid(), sessionPublicId: z.string().uuid() });
const groupSecureSessionRotateSchema = z.object({ groupId: z.string().uuid(), sessionPublicId: z.string().uuid(), reason: z.string().min(1).max(280) });
const groupSecureSessionRevokeSchema = z.object({ groupId: z.string().uuid(), sessionPublicId: z.string().uuid(), reason: z.string().min(1).max(280) });
const securityNotificationIdSchema = z.object({ id: z.string().min(1) });
const securityNotificationAcknowledgeSchema = z.object({ id: z.string().min(1), triageNotes: z.string().trim().max(1000).optional() });
const securityNotificationTriageSchema = z.object({ id: z.string().min(1), triageStatus: z.enum(SECURITY_NOTIFICATION_TRIAGE_STATUSES), triageNotes: z.string().trim().max(1000).optional(), severity: z.enum(SECURITY_NOTIFICATION_SEVERITIES).optional() });
const securityNotificationFilterSchema = z.object({
  status: z.enum(SECURITY_NOTIFICATION_TRIAGE_STATUSES).optional(),
  severity: z.enum(SECURITY_NOTIFICATION_SEVERITIES).optional(),
  groupPublicId: z.string().uuid().optional(),
  sessionPublicId: z.string().uuid().optional(),
  eventType: z.enum(['member_added_after_session', 'member_removed_after_session', 'member_left_after_session', 'device_changed_after_session']).optional(),
  dateFrom: z.string().min(1).optional(),
  dateTo: z.string().min(1).optional()
}).refine((data) => !data.dateFrom || !Number.isNaN(Date.parse(data.dateFrom)), { message: 'dateFrom must be a valid date/time', path: ['dateFrom'] })
  .refine((data) => !data.dateTo || !Number.isNaN(Date.parse(data.dateTo)), { message: 'dateTo must be a valid date/time', path: ['dateTo'] })
  .refine((data) => {
    if (!data.dateFrom || !data.dateTo) return true;
    return Date.parse(data.dateFrom) <= Date.parse(data.dateTo);
  }, { message: 'dateFrom must be earlier than or equal to dateTo', path: ['dateFrom'] });
const groupInviteCreateSchema = z.object({ groupId: z.string().uuid(), inviteeUsername: profileUsernameSchema });
const groupInviteActionSchema = z.object({ inviteId: z.coerce.number().int().positive() });
const groupOwnerTransferSchema = z.object({ groupId: z.string().uuid(), newOwnerUserPublicId: z.string().uuid() });
const groupMemberRoleSchema = z.object({ groupId: z.string().uuid(), userPublicId: z.string().uuid(), role: z.enum(GROUP_MEMBER_ROLES) });
const groupMemberRemoveSchema = z.object({ groupId: z.string().uuid(), userPublicId: z.string().uuid() });
const paymentSimSchema = z.object({ amount: z.string().default('1.0000000'), fromWallet: z.string().min(1), toWallet: z.string().min(1), memo: z.string().default('client-cli simulated payment'), relatedMessagePublicId: z.string().optional() });
const paymentIntentCreateSchema = z.object({ senderUserId: z.string().min(1), recipientUserId: z.string().min(1), senderWalletPublicKey: z.string().min(1), recipientWalletPublicKey: z.string().min(1), amount: z.string().min(1), assetCode: z.string().min(1).default('XLM'), memo: z.string().max(28).optional(), status: z.enum(['draft', 'pending_signature', 'submitted', 'confirmed', 'failed', 'cancelled']).default('draft'), relatedConversationPublicId: z.string().optional(), relatedMessagePublicId: z.string().optional() });
const preparePaymentSchema = z.object({ sourcePublicKey: z.string().min(1), destinationPublicKey: z.string().min(1), amount: z.string().min(1), memo: z.string().max(28).optional(), network: z.enum(['TESTNET', 'PUBLIC']).default('TESTNET') });
const paymentIntentStatusSchema = z.object({ publicId: z.string().min(1), status: z.enum(['pending_signature', 'submitted', 'confirmed', 'failed']), txHash: z.string().optional(), submittedAt: z.string().optional(), confirmedAt: z.string().optional(), failureReason: z.string().optional() });
const submitPaymentSchema = z.object({ xdr: z.string().min(1), secret: z.string().min(1), network: z.enum(['TESTNET', 'PUBLIC']).default('TESTNET'), paymentIntentPublicId: z.string().optional() });
const secureFeeSimSchema = z.object({ messagePublicId: z.string().min(1), xlmEquivalentEstimate: z.string().optional(), assetCode: z.string().default('XLM'), treasuryWallet: z.string().optional(), paymentIntentPublicId: z.string().optional(), txHash: z.string().optional(), status: z.enum(['simulated', 'pending', 'paid', 'waived', 'failed']).default('simulated') });
const subscriptionSimCreateSchema = z.object({ userId: z.string().min(1), planCode: z.enum(['glowtalk_secure_unlimited', 'glowtalk_secure_enterprise']).default('glowtalk_secure_unlimited'), feeType: z.enum(['subscription_intro', 'subscription_standard', 'enterprise_plan']).default('subscription_intro'), status: z.enum(['simulated_active', 'simulated_cancelled', 'expired']).default('simulated_active'), amountUsd: z.string().optional(), currentPeriodStart: z.string().optional(), currentPeriodEnd: z.string().optional(), treasuryWallet: z.string().optional(), xlmEquivalentEstimate: z.string().optional(), assetCode: z.string().default('XLM') });
const deviceRegisterSchema = z.object({ userId: z.string().optional(), deviceLabel: z.string().min(1), deviceType: z.string().min(1), platform: z.string().min(1), trustStatus: z.enum(DEVICE_TRUST_STATUSES).default('trusted') });
const conversationCreateSchema = z.object({ type: z.enum(CONVERSATION_TYPES), title: z.string().optional(), createdByUserId: z.string().min(1), recipientUserPublicId: z.string().uuid().optional() });
const conversationMemberSchema = z.object({ conversationPublicId: z.string().min(1), userId: z.string().min(1), devicePublicId: z.string().min(1), role: z.enum(MEMBER_ROLES).default('member') });
const conversationPublicIdSchema = z.object({ publicId: z.string().uuid() });
const conversationListSchema = z.object({ includeArchived: z.boolean().optional(), type: z.enum(['direct', 'group', 'all']).default('all') });
const conversationReadSchema = z.object({ publicId: z.string().uuid(), lastReadMessagePublicId: z.string().uuid().optional() });
const secureSessionCreateSchema = z.object({ conversationPublicId: z.string().min(1), senderUserId: z.string().min(1), recipientUserId: z.string().min(1), senderDevicePublicId: z.string().min(1), recipientDevicePublicId: z.string().min(1), sessionMode: z.enum(SESSION_MODES).default('glowtalk_secure'), algorithmSuite: z.enum(ALGORITHM_SUITES).default('AES-256-GCM-HKDF-SHA256'), keyAgreementMode: z.enum(KEY_AGREEMENT_MODES).default('dev_shared_secret_sim'), rotationIntervalHours: z.coerce.number().positive().optional(), rotationMessageLimit: z.coerce.number().int().positive().optional(), expiresHours: z.coerce.number().positive().default(24) });
const secureSessionEstablishSchema = z.object({ conversationPublicId: z.string().min(1), senderUserId: z.string().min(1), recipientUserId: z.string().min(1), senderDevicePublicId: z.string().min(1), recipientDevicePublicId: z.string().min(1), sessionMode: z.enum(SESSION_MODES).default('glowtalk_secure'), algorithmSuite: z.enum(ALGORITHM_SUITES).default('AES-256-GCM-HKDF-SHA256'), rotationIntervalHours: z.coerce.number().positive().default(24), rotationMessageLimit: z.coerce.number().int().positive().optional(), expiresHours: z.coerce.number().positive().default(24) });
const secureSessionRotateSchema = z.object({ publicId: z.string().uuid(), senderDevicePublicId: z.string().optional(), recipientDevicePublicId: z.string().optional(), rotationReason: z.string().min(1).max(280), rotationType: z.enum(['manual', 'security_event', 'device_change', 'message_count', 'time_based']).default('manual'), rotationIntervalHours: z.coerce.number().positive().optional(), rotationMessageLimit: z.coerce.number().int().positive().optional(), expiresHours: z.coerce.number().positive().default(24) });
const secureSendSchema = z.object({ plaintext: z.string().min(1), sessionMode: z.enum(MESSAGE_SESSION_MODES).default('standard-session-simulated'), anchorType: z.enum(['micro-payment-recipient', 'micro-payment-anchor-wallet', 'fee-sponsored-future', 'memo-hash-future']).default('micro-payment-anchor-wallet'), txHash: z.string().min(1).optional(), secureSessionPublicId: z.string().min(1).optional(), sessionSecret: z.string().min(1).optional(), bindingMode: z.enum(SECURE_BINDING_MODES).optional(), paymentIntentPublicId: z.string().uuid().optional(), transactionPublicId: z.string().uuid().optional(), ttlMode: z.enum(SECURE_MESSAGE_TTL_MODES).default('24h') });
const secureDecryptSchema = z.object({ publicId: z.string().min(1), sessionSecret: z.string().min(1).optional(), txHash: z.string().min(1).optional(), paymentIntentPublicId: z.string().uuid().optional(), transactionPublicId: z.string().uuid().optional(), sessionOverridePublicId: z.string().uuid().optional() });

async function getChalk() { return (await import('chalk')).default; }
function loadSession() {
  try { return JSON.parse(fs.readFileSync(sessionFilePath, 'utf8')); } catch { return null; }
}
function saveSession(data) {
  fs.writeFileSync(sessionFilePath, JSON.stringify(data, null, 2));
}
function clearSession() {
  try { fs.unlinkSync(sessionFilePath); } catch {}
}
function loadDeviceKeyStore() {
  try { return JSON.parse(fs.readFileSync(deviceKeyStorePath, 'utf8')); } catch { return { devices: {} }; }
}
function saveDeviceKeyStore(data) {
  fs.writeFileSync(deviceKeyStorePath, JSON.stringify(data, null, 2));
}
function authHeaders() {
  const session = loadSession();
  return session?.accessToken ? { authorization: `Bearer ${session.accessToken}` } : {};
}
function internalServiceHeaders() {
  return internalServiceToken ? { 'x-internal-service-token': internalServiceToken } : {};
}
function currentSessionUserId() {
  const session = loadSession();
  return session?.user?.publicId || null;
}
function currentAuthSession() {
  return loadSession()?.authSession || null;
}
function currentSessionDevicePublicId() {
  return currentAuthSession()?.devicePublicId || null;
}
function walletAuthMode() {
  return currentSessionUserId() ? 'jwt' : (process.env.NODE_ENV === 'production' ? 'blocked' : 'dev_fallback');
}
async function printWalletAuthWarningIfNeeded() {
  if (!currentSessionUserId()) {
    await printResult('Wallet auth warning', {
      warning: 'No stored JWT session found. Wallet access will only work if Micro is running in non-production dev-fallback mode.',
      productionBehavior: 'Production Micro rejects unauthenticated wallet access.'
    });
  }
}
async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let json;
  try { json = JSON.parse(text); } catch { throw new Error(`Non-JSON response from ${url}: ${text}`); }
  if (!response.ok) throw new Error(`${url} -> ${response.status}: ${JSON.stringify(json)}`);
  return json;
}
async function fetchJsonAllowError(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let json;
  try { json = JSON.parse(text); } catch { throw new Error(`Non-JSON response from ${url}: ${text}`); }
  return { status: response.status, ok: response.ok, body: json };
}
async function printResult(label, payload) {
  const chalk = await getChalk();
  console.log(chalk.cyan(label));
  console.log(JSON.stringify(payload, null, 2));
}
function randomKey(prefix) { return `${prefix}-${crypto.randomBytes(16).toString('hex')}`; }
function isDeviceDerivedKeyAgreementMode(value) { return value === 'device_x25519_hkdf_v1'; }
function encodeX25519PublicKey(publicKey) {
  return `x25519-spki-base64:${publicKey.export({ type: 'spki', format: 'der' }).toString('base64')}`;
}
function encodeX25519PrivateKey(privateKey) {
  return `x25519-pkcs8-base64:${privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64')}`;
}
function decodeX25519PublicKey(value) {
  if (typeof value !== 'string' || !value.startsWith('x25519-spki-base64:')) throw new Error('Device public encryption key is not an x25519-spki-base64 key');
  return crypto.createPublicKey({ key: Buffer.from(value.slice('x25519-spki-base64:'.length), 'base64'), type: 'spki', format: 'der' });
}
function decodeX25519PrivateKey(value) {
  if (typeof value !== 'string' || !value.startsWith('x25519-pkcs8-base64:')) throw new Error('Local device private key is not an x25519-pkcs8-base64 key');
  return crypto.createPrivateKey({ key: Buffer.from(value.slice('x25519-pkcs8-base64:'.length), 'base64'), type: 'pkcs8', format: 'der' });
}
function generateDeviceKeyMaterial() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519');
  return {
    publicIdentityKey: randomKey('idpk'),
    publicSigningKey: randomKey('signpk'),
    publicEncryptionKey: encodeX25519PublicKey(publicKey),
    privateEncryptionKey: encodeX25519PrivateKey(privateKey),
    keyAlgorithm: 'x25519'
  };
}
function registerLocalDeviceMaterial(devicePublicId, payload) {
  const store = loadDeviceKeyStore();
  store.devices ||= {};
  store.devices[devicePublicId] = {
    devicePublicId,
    publicEncryptionKey: payload.publicEncryptionKey,
    privateEncryptionKey: payload.privateEncryptionKey,
    keyAlgorithm: payload.keyAlgorithm || 'x25519',
    storedAt: new Date().toISOString()
  };
  saveDeviceKeyStore(store);
}
function getLocalDeviceMaterial(devicePublicId) {
  return loadDeviceKeyStore().devices?.[devicePublicId] || null;
}
function assertUsableSecureSessionForSend(secureSession, purpose) {
  const effectiveStatus = secureSession.effectiveStatus || secureSession.status;
  const recoveryState = secureSession.recoveryState || (effectiveStatus === 'active' ? 'valid' : effectiveStatus);
  if (secureSession.healthState === 'compromised') throw new Error(`Secure ${purpose} blocked: session ${secureSession.publicId} is compromised`);
  if (effectiveStatus !== 'active') throw new Error(`Secure ${purpose} blocked: session ${secureSession.publicId} is ${effectiveStatus}`);
  if (recoveryState === 'revoked_device') throw new Error(`Secure ${purpose} blocked: session ${secureSession.publicId} has a revoked or untrusted participant device`);
}
function assertUsableSecureSessionForDecrypt(secureSession, purpose) {
  const effectiveStatus = secureSession.effectiveStatus || secureSession.status;
  const recoveryState = secureSession.recoveryState || (effectiveStatus === 'active' ? 'valid' : effectiveStatus);
  if (secureSession.healthState === 'compromised') throw new Error(`Secure ${purpose} blocked: session ${secureSession.publicId} is compromised`);
  if (effectiveStatus === 'revoked') throw new Error(`Secure ${purpose} blocked: session ${secureSession.publicId} is revoked`);
  if (effectiveStatus === 'expired' || secureSession.healthState === 'expired') throw new Error(`Secure ${purpose} blocked: session ${secureSession.publicId} is expired`);
  if (recoveryState === 'revoked_device') throw new Error(`Secure ${purpose} blocked: session ${secureSession.publicId} has a revoked or untrusted participant device`);
}
async function deriveDeviceBoundSessionSecret(secureSession, roleHint) {
  const localDevicePublicId = currentSessionDevicePublicId();
  if (!localDevicePublicId) throw new Error('Secure device-derived mode requires auth-login --device <devicePublicId> so the active CLI session is bound to one trusted device');
  const role = roleHint || (localDevicePublicId === secureSession.senderDevicePublicId ? 'sender' : (localDevicePublicId === secureSession.recipientDevicePublicId ? 'recipient' : null));
  if (!role) throw new Error(`Current CLI device ${localDevicePublicId} is not a participant device in secure session ${secureSession.publicId}`);
  if (role === 'sender' && localDevicePublicId !== secureSession.senderDevicePublicId) throw new Error(`Secure send blocked: active CLI device ${localDevicePublicId} does not match secure-session sender device ${secureSession.senderDevicePublicId}`);
  if (role === 'recipient' && localDevicePublicId !== secureSession.recipientDevicePublicId) throw new Error(`Secure decrypt blocked: active CLI device ${localDevicePublicId} does not match secure-session recipient device ${secureSession.recipientDevicePublicId}`);
  const localMaterial = getLocalDeviceMaterial(localDevicePublicId);
  if (!localMaterial?.privateEncryptionKey) throw new Error(`No local private device key stored for ${localDevicePublicId} at ${deviceKeyStorePath}`);
  const localPrivateKey = decodeX25519PrivateKey(localMaterial.privateEncryptionKey);
  const remoteDevicePublicId = role === 'sender' ? secureSession.recipientDevicePublicId : secureSession.senderDevicePublicId;
  const remoteDevice = role === 'sender'
    ? (secureSession.recipientDevice || await fetchDevice(remoteDevicePublicId))
    : (secureSession.senderDevice || await fetchDevice(remoteDevicePublicId));
  const remotePublicKey = decodeX25519PublicKey(remoteDevice.publicEncryptionKey);
  const sharedSecret = crypto.diffieHellman({ privateKey: localPrivateKey, publicKey: remotePublicKey });
  const context = JSON.stringify({
    version: 1,
    mode: 'device_x25519_hkdf_v1',
    secureSessionPublicId: secureSession.publicId,
    conversationPublicId: secureSession.conversationPublicId,
    sessionVersion: secureSession.sessionVersion,
    senderUserId: secureSession.senderUserId,
    recipientUserId: secureSession.recipientUserId,
    senderDevicePublicId: secureSession.senderDevicePublicId,
    recipientDevicePublicId: secureSession.recipientDevicePublicId,
    algorithmSuite: secureSession.algorithmSuite,
    sessionMode: secureSession.sessionMode
  });
  const derived = crypto.hkdfSync('sha256', sharedSecret, Buffer.from('glowtalk-device-derived-session-secret-v1', 'utf8'), Buffer.from(context, 'utf8'), 32);
  return Buffer.from(derived).toString('base64');
}
function mapSessionModeToMessageMode(sessionMode) { return sessionMode === 'premium_hybrid_simulated' ? 'premium-hybrid-simulated' : 'standard-session-simulated'; }
function assertSupportedAlgorithmSuite(algorithmSuite) { if (!SUPPORTED_ALGORITHM_SUITES.includes(algorithmSuite)) throw new Error(`Unsupported algorithmSuite for current simulation: ${algorithmSuite}`); }
function normalizeSimulationAlgorithmSuite(algorithmSuite) {
  return algorithmSuite === 'AES-256-GCM-HKDF-SHA256-SIM' ? 'AES-256-GCM-HKDF-SHA256' : algorithmSuite;
}
function buildSecureBindingContext({
  bindingMode,
  txHash,
  conversationPublicId,
  messagePublicId,
  paymentIntentPublicId,
  transactionPublicId,
  senderUserPublicId,
  recipientUserPublicId,
  secureSessionPublicId,
  sessionVersion,
  algorithmSuite,
  keyAgreementMode,
  anchorType
}) {
  if (bindingMode !== 'hkdf_tx_hash_v1') throw new Error(`Unsupported secure binding mode: ${bindingMode}`);
  const normalizedAlgorithmSuite = normalizeSimulationAlgorithmSuite(algorithmSuite);
  const context = {
    bindingVersion: SECURE_BINDING_VERSION,
    bindingMode,
    txHash,
    conversationPublicId,
    messagePublicId,
    paymentIntentPublicId: paymentIntentPublicId || null,
    transactionPublicId: transactionPublicId || null,
    senderUserPublicId,
    recipientUserPublicId,
    secureSessionPublicId,
    sessionVersion,
    algorithmSuite: normalizedAlgorithmSuite,
    keyAgreementMode,
    anchorType
  };
  const json = JSON.stringify(context);
  const hash = crypto.createHash('sha256').update(json, 'utf8').digest('hex');
  return { context, json, hash };
}
function readSecureBindingMetadata(metadata = {}) {
  return {
    bindingMode: metadata.binding_mode || metadata.bindingMode || null,
    secureBindingVersion: metadata.secure_binding_version || metadata.secureBindingVersion || null,
    bindingContextHash: metadata.binding_context_hash || metadata.bindingContextHash || null,
    paymentIntentPublicId: metadata.payment_intent_public_id || metadata.paymentIntentPublicId || null,
    transactionPublicId: metadata.transaction_public_id || metadata.transactionPublicId || null,
    messagePublicId: metadata.message_public_id || metadata.messagePublicId || null
  };
}
function fingerprintSecret(secret) {
  return crypto.createHash('sha256').update(secret, 'utf8').digest('hex').slice(0, 16);
}
function deriveMessageKey({ sessionSecret, txHash, messageSalt, sessionMode, algorithmSuite, bindingMode, bindingContextHash, secureBindingVersion = SECURE_BINDING_VERSION }) {
  assertSupportedAlgorithmSuite(algorithmSuite);
  const normalizedAlgorithmSuite = normalizeSimulationAlgorithmSuite(algorithmSuite);
  if (bindingMode === 'hkdf_tx_hash_v1') {
    if (!bindingContextHash) throw new Error('Missing bindingContextHash for hkdf_tx_hash_v1 secure binding');
    return crypto.hkdfSync(
      'sha256',
      Buffer.from(sessionSecret, 'utf8'),
      Buffer.from(txHash, 'utf8'),
      Buffer.concat([
        Buffer.from(`glowtalk-secure:${bindingMode}:v${secureBindingVersion}:${sessionMode}:${normalizedAlgorithmSuite}`, 'utf8'),
        Buffer.from(bindingContextHash, 'hex'),
        Buffer.from(messageSalt, 'base64')
      ]),
      32
    );
  }
  const ikm = Buffer.concat([Buffer.from(sessionSecret, 'utf8'), Buffer.from(txHash, 'utf8'), Buffer.from(messageSalt, 'base64')]);
  return crypto.hkdfSync('sha256', ikm, Buffer.from('glowtalk-secure-hkdf-v1', 'utf8'), Buffer.from(`glowtalk-secure:${sessionMode}:${normalizedAlgorithmSuite}`, 'utf8'), 32);
}
function buildQueryString(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}
function deriveSecureEnvelope({ plaintext, sessionMode, anchorType, txHash, sessionSecret, algorithmSuite, secureMode = 'glowtalk_secure', bindingMode, bindingContextHash, secureBindingVersion }) {
  const chosenTxHash = txHash || crypto.randomBytes(32).toString('hex');
  const messageSalt = crypto.randomBytes(32).toString('base64');
  const nonce = crypto.randomBytes(12);
  const key = deriveMessageKey({ sessionSecret, txHash: chosenTxHash, messageSalt, sessionMode, algorithmSuite, bindingMode, bindingContextHash, secureBindingVersion });
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return { ciphertext: ciphertext.toString('base64'), txHash: chosenTxHash, messageSalt, nonce: nonce.toString('base64'), authTag: cipher.getAuthTag().toString('base64'), algorithm: 'aes-256-gcm', secureMode, sessionMode, anchorType, algorithmSuite, bindingMode: bindingMode || null, secureBindingVersion: bindingMode ? (secureBindingVersion || SECURE_BINDING_VERSION) : null, bindingContextHash: bindingContextHash || null, sessionSecretFingerprint: crypto.createHash('sha256').update(sessionSecret).digest('hex').slice(0, 16) };
}
function decryptSecureEnvelope({ ciphertext, txHash, messageSalt, nonce, authTag, sessionMode, sessionSecret, algorithmSuite, bindingMode, bindingContextHash, secureBindingVersion }) {
  const key = deriveMessageKey({ sessionSecret, txHash, messageSalt, sessionMode, algorithmSuite, bindingMode, bindingContextHash, secureBindingVersion });
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'base64'));
  decipher.setAuthTag(Buffer.from(authTag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]).toString('utf8');
}
function futureIso(hours) { return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString(); }
async function fetchDevice(publicId) { return (await fetchJson(`${microBaseUrl}/device/${encodeURIComponent(publicId)}`, { headers: { ...authHeaders() } })).device; }
async function fetchConversation(publicId) { return (await fetchJson(`${microBaseUrl}/conversation/${encodeURIComponent(publicId)}`, { headers: { ...authHeaders() } })).conversation; }
async function fetchConversations(filters = {}) { return (await fetchJson(`${microBaseUrl}/conversations${buildQueryString(filters)}`, { headers: { ...authHeaders() } })).conversations; }
async function editMessage(payload) {
  return fetchJson(`${microBaseUrl}/message/${encodeURIComponent(payload.messagePublicId)}/edit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ body: payload.body })
  });
}
async function deleteMessageForMe(messagePublicId) {
  return fetchJson(`${microBaseUrl}/message/${encodeURIComponent(messagePublicId)}/delete-for-me`, {
    method: 'POST',
    headers: { ...authHeaders() }
  });
}
async function deleteMessageForEveryone(messagePublicId) {
  return fetchJson(`${microBaseUrl}/message/${encodeURIComponent(messagePublicId)}/delete-for-everyone`, {
    method: 'POST',
    headers: { ...authHeaders() }
  });
}
async function reactToMessage(payload) {
  return fetchJson(`${microBaseUrl}/message/${encodeURIComponent(payload.messagePublicId)}/reaction`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ reaction: payload.reaction })
  });
}
async function unreactToMessage(messagePublicId) {
  return fetchJson(`${microBaseUrl}/message/${encodeURIComponent(messagePublicId)}/reaction`, {
    method: 'DELETE',
    headers: { ...authHeaders() }
  });
}
async function addAttachmentMetadata(payload) {
  return fetchJson(`${microBaseUrl}/message/${encodeURIComponent(payload.messagePublicId)}/attachments/metadata`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({
      attachmentType: payload.attachmentType,
      fileName: payload.fileName,
      mimeType: payload.mimeType,
      fileSizeBytes: payload.fileSizeBytes,
      storageStatus: payload.storageStatus,
      encryptionMode: payload.encryptionMode
    })
  });
}
async function fetchAttachment(attachmentPublicId) { return fetchJson(`${microBaseUrl}/attachment/${encodeURIComponent(attachmentPublicId)}`, { headers: { ...authHeaders() } }); }
async function updateAttachmentState(payload) {
  return fetchJson(`${microBaseUrl}/attachment/${encodeURIComponent(payload.attachmentPublicId)}/state`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({
      storageStatus: payload.storageStatus,
      failureReason: payload.failureReason ?? null,
      storageRef: payload.storageRef ?? null,
      thumbnailRef: payload.thumbnailRef ?? null
    })
  });
}
async function fetchAttachmentStateHistory(attachmentPublicId) { return fetchJson(`${microBaseUrl}/attachment/${encodeURIComponent(attachmentPublicId)}/state-history`, { headers: { ...authHeaders() } }); }
async function fetchMessageAttachments(messagePublicId) { return fetchJson(`${microBaseUrl}/message/${encodeURIComponent(messagePublicId)}/attachments`, { headers: { ...authHeaders() } }); }
async function fetchConversationAttachments(conversationPublicId, filters = {}) { return fetchJson(`${microBaseUrl}/conversation/${encodeURIComponent(conversationPublicId)}/attachments${buildQueryString(filters)}`, { headers: { ...authHeaders() } }); }
async function searchConversations(filters = {}) { return fetchJson(`${microBaseUrl}/search/conversations${buildQueryString(filters)}`, { headers: { ...authHeaders() } }); }
async function searchMessages(filters = {}) { return fetchJson(`${microBaseUrl}/search/messages${buildQueryString(filters)}`, { headers: { ...authHeaders() } }); }
async function searchAttachments(filters = {}) { return fetchJson(`${microBaseUrl}/search/attachments${buildQueryString(filters)}`, { headers: { ...authHeaders() } }); }
async function mutateConversationState(publicId, action, payload = {}) {
  return fetchJson(`${microBaseUrl}/conversation/${encodeURIComponent(publicId)}/${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function fetchSecureSession(publicId) { return (await fetchJson(`${microBaseUrl}/secure-session/${encodeURIComponent(publicId)}`, { headers: { ...authHeaders() } })).secureSession; }
async function fetchSecureMessage(publicId) { return (await fetchJson(`${microBaseUrl}/secure-message/${encodeURIComponent(publicId)}`, { headers: { ...authHeaders() } })).secureMessage; }
async function acknowledgeSecureDecrypt(publicId) {
  return fetchJson(`${microBaseUrl}/secure-message/${encodeURIComponent(publicId)}/decrypt-ack`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({}) });
}
async function fetchWalletByPublicId(publicId) { return (await fetchJson(`${microBaseUrl}/wallet/public/${encodeURIComponent(publicId)}`, { headers: { ...authHeaders() } })).wallet; }
async function fetchWalletByUserId(userId) { return (await fetchJson(`${microBaseUrl}/wallet/${encodeURIComponent(userId)}`, { headers: { ...authHeaders() } })).wallet; }
async function fetchProfileByUsername(username) { return (await fetchJson(`${microBaseUrl}/profile/${encodeURIComponent(username)}`, { headers: { ...authHeaders() } })).profile; }
async function fetchProfileByUserId(userId) { return (await fetchJson(`${microBaseUrl}/profile/user/${encodeURIComponent(userId)}`, { headers: { ...authHeaders() } })).profile; }
async function createContactRequest(payload) {
  return fetchJson(`${microBaseUrl}/contacts/request`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function fetchIncomingContactRequests() { return (await fetchJson(`${microBaseUrl}/contacts/requests/incoming`, { headers: { ...authHeaders() } })).contactRequests; }
async function fetchOutgoingContactRequests() { return (await fetchJson(`${microBaseUrl}/contacts/requests/outgoing`, { headers: { ...authHeaders() } })).contactRequests; }
async function respondToContactRequest(action, payload) {
  return fetchJson(`${microBaseUrl}/contacts/request/${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function fetchContacts() { return (await fetchJson(`${microBaseUrl}/contacts`, { headers: { ...authHeaders() } })).contacts; }
async function fetchContact(userPublicId) { return (await fetchJson(`${microBaseUrl}/contacts/${encodeURIComponent(userPublicId)}`, { headers: { ...authHeaders() } })).contact; }
async function fetchBlockedContacts() { return (await fetchJson(`${microBaseUrl}/contacts/blocked`, { headers: { ...authHeaders() } })).blockedUsers; }
async function createGroup(payload) {
  return fetchJson(`${microBaseUrl}/groups/create`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function fetchMyGroups() { return (await fetchJson(`${microBaseUrl}/groups/mine`, { headers: { ...authHeaders() } })).groups; }
async function fetchGroup(groupId) { return (await fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(groupId)}`, { headers: { ...authHeaders() } })).group; }
async function fetchGroupConversation(groupId) { return fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(groupId)}/conversation`, { headers: { ...authHeaders() } }); }
async function sendGroupMessage(payload) {
  return fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(payload.groupId)}/message/send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ body: payload.body, messageType: 'group_plain', secureMode: 'none', replyToMessagePublicId: payload.replyToMessagePublicId || null, metadata: { source: 'client-cli' } })
  });
}
async function fetchGroupMessages(groupId) { return (await fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(groupId)}/messages`, { headers: { ...authHeaders() } })).messages; }
async function sendGroupSecureMessageSim(groupId, payload) {
  return fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(groupId)}/secure-message/simulate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function fetchGroupSecureMessages(groupId) { return (await fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(groupId)}/secure-messages`, { headers: { ...authHeaders() } })).messages; }
async function createGroupSecureSessionSim(payload) {
  return fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(payload.groupId)}/secure-session/create-sim`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ algorithmSuite: payload.algorithmSuite, keyAgreementMode: payload.keyAgreementMode })
  });
}
async function fetchGlobalGroupSecureHealth() { return fetchJson(`${microBaseUrl}/groups/secure-health`, { headers: { ...authHeaders() } }); }
async function fetchGroupSecureHealth(groupId) { return (await fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(groupId)}/secure-health`, { headers: { ...authHeaders() } })).secureHealth; }
async function fetchGroupSecureSessions(groupId) { return fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(groupId)}/secure-sessions`, { headers: { ...authHeaders() } }); }
async function fetchGroupSecureSession(groupId, sessionPublicId) { return (await fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(groupId)}/secure-session/${encodeURIComponent(sessionPublicId)}`, { headers: { ...authHeaders() } })).secureGroupSession; }
async function fetchGroupSecureSessionsNeedingRotation() { return (await fetchJson(`${microBaseUrl}/groups/secure-sessions-needing-rotation`, { headers: { ...authHeaders() } })).secureSessionsNeedingRotation; }
async function fetchSecurityNotifications(filters = {}) { return (await fetchJson(`${microBaseUrl}/notifications/security${buildQueryString(filters)}`, { headers: { ...authHeaders() } })).notifications; }
async function fetchOpenSecurityNotifications() { return (await fetchJson(`${microBaseUrl}/notifications/security/open`, { headers: { ...authHeaders() } })).notifications; }
async function fetchResolvedSecurityNotifications() { return (await fetchJson(`${microBaseUrl}/notifications/security/resolved`, { headers: { ...authHeaders() } })).notifications; }
async function fetchInvestigatingSecurityNotifications() { return (await fetchJson(`${microBaseUrl}/notifications/security/investigating`, { headers: { ...authHeaders() } })).notifications; }
async function fetchSecurityNotification(id) { return (await fetchJson(`${microBaseUrl}/notifications/security/${encodeURIComponent(id)}`, { headers: { ...authHeaders() } })).notification; }
async function fetchSecurityNotificationsSummary() { return (await fetchJson(`${microBaseUrl}/notifications/security/summary`, { headers: { ...authHeaders() } })).summary; }
async function acknowledgeSecurityNotification(payload) {
  return (await fetchJson(`${microBaseUrl}/notifications/security/${encodeURIComponent(payload.id)}/acknowledge`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ triageNotes: payload.triageNotes })
  })).notification;
}
async function triageSecurityNotification(payload) {
  return (await fetchJson(`${microBaseUrl}/notifications/security/${encodeURIComponent(payload.id)}/triage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ triageStatus: payload.triageStatus, triageNotes: payload.triageNotes, severity: payload.severity })
  })).notification;
}
async function fetchDashboardSecureHealth() { return (await fetchJson(`${microBaseUrl}/dashboard/secure-health`, { headers: { ...authHeaders() } })).dashboard; }
async function rotateGroupSecureSessionSim(payload) {
  return fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(payload.groupId)}/secure-session/${encodeURIComponent(payload.sessionPublicId)}/rotate-sim`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ rotationReason: payload.reason })
  });
}
async function revokeGroupSecureSession(payload) {
  return fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(payload.groupId)}/secure-session/${encodeURIComponent(payload.sessionPublicId)}/revoke`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ rotationReason: payload.reason })
  });
}
function summarizeSecureGroupSession(session) {
  return {
    publicId: session.publicId,
    status: session.status,
    sessionVersion: session.sessionVersion,
    staleMemberSnapshot: session.staleMemberSnapshot,
    driftReasons: session.driftReasons || [],
    warningCodes: session.warningCodes || [],
    warnings: session.warnings || [],
    rotationRecommended: Boolean(session.rotationRecommended),
    recommendedAction: session.recommendedAction || null,
    viewerCanRotate: Boolean(session.viewerCanRotate),
    viewerPromptCode: session.viewerPromptCode || null,
    viewerPrompt: session.viewerPrompt || null
  };
}
function summarizeGroupSecureHealth(secureHealth) {
  return {
    groupPublicId: secureHealth.groupPublicId,
    activeSessionCount: secureHealth.activeSessionCount,
    healthySessionCount: secureHealth.healthySessionCount,
    staleSessionCount: secureHealth.staleSessionCount,
    revokedSessionCount: secureHealth.revokedSessionCount,
    rotationRecommended: Boolean(secureHealth.rotationRecommended),
    latestSessionVersion: secureHealth.latestSessionVersion,
    healthLabel: secureHealth.rotationRecommended
      ? 'rotation recommended'
      : secureHealth.staleSessionCount > 0
        ? 'stale'
        : secureHealth.revokedSessionCount > 0 && secureHealth.activeSessionCount === 0
          ? 'revoked'
          : 'healthy'
  };
}
function summarizeGlobalSecureHealth(secureSessionHealth) {
  return {
    ...secureSessionHealth,
    healthLabel: secureSessionHealth.rotationRecommendedSessions > 0
      ? 'rotation recommended'
      : secureSessionHealth.staleSessions > 0
        ? 'stale'
        : secureSessionHealth.revokedSessions > 0 && secureSessionHealth.activeSessions === 0
          ? 'revoked'
          : 'healthy'
  };
}
function summarizeSecurityNotification(notification) {
  return {
    id: notification.id,
    eventType: notification.eventType,
    groupPublicId: notification.groupPublicId,
    sessionPublicId: notification.sessionPublicId,
    group: notification.group || null,
    secureSession: notification.secureSession || null,
    driftReasons: notification.driftReasons || [],
    severity: notification.severity,
    triageStatus: notification.triageStatus,
    currentStatus: notification.currentStatus || notification.triageStatus,
    acknowledgedAt: notification.acknowledgedAt || null,
    acknowledgedBy: notification.acknowledgedBy || null,
    triageNotes: notification.triageNotes || null,
    recommendedAction: notification.recommendedAction || null,
    metadataOnly: notification.metadataOnly !== false,
    history: notification.history || [],
    auditTimeline: notification.auditTimeline || notification.history || []
  };
}
function summarizeConversation(conversation) {
  return {
    publicId: conversation.publicId,
    type: conversation.type,
    title: conversation.title,
    activeMemberCount: conversation.activeMemberCount,
    group: conversation.group || null,
    direct: conversation.direct || null,
    ux: conversation.ux || null,
    ownState: conversation.ownState || null,
    members: conversation.members || undefined,
    metadataOnly: conversation.metadataOnly !== false,
    previewSafety: conversation.previewSafety || 'Secure previews are redacted.'
  };
}
async function fetchGroupMembers(groupId) { return (await fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(groupId)}/members`, { headers: { ...authHeaders() } })).members; }
async function fetchGroupInvites(groupId) { return (await fetchJson(`${microBaseUrl}/groups/${encodeURIComponent(groupId)}/invites`, { headers: { ...authHeaders() } })).groupInvites; }
async function updateGroupMemberRole(payload) {
  return fetchJson(`${microBaseUrl}/groups/member/role`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function transferGroupOwner(payload) {
  return fetchJson(`${microBaseUrl}/groups/owner/transfer`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function removeGroupMember(payload) {
  return fetchJson(`${microBaseUrl}/groups/member/remove`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function createGroupInvite(payload) {
  return fetchJson(`${microBaseUrl}/groups/invite`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function fetchIncomingGroupInvites() { return (await fetchJson(`${microBaseUrl}/groups/invites/incoming`, { headers: { ...authHeaders() } })).groupInvites; }
async function respondToGroupInvite(action, payload) {
  return fetchJson(`${microBaseUrl}/groups/invite/${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function cancelGroupInvite(payload) {
  return fetchJson(`${microBaseUrl}/groups/invite/cancel`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function leaveGroup(payload) {
  return fetchJson(`${microBaseUrl}/groups/leave`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function mutateBlock(action, payload) {
  return fetchJson(`${microBaseUrl}/contacts/${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function mutateContact(action, userPublicId, payload) {
  return fetchJson(`${microBaseUrl}/contacts/${encodeURIComponent(userPublicId)}/${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload || {})
  });
}
async function fetchPaymentIntent(publicId) { return (await fetchJson(`${microBaseUrl}/payment-intent/${encodeURIComponent(publicId)}`, { headers: { ...authHeaders() } })).paymentIntent; }
async function fetchSecureMessageFees(publicId) { return (await fetchJson(`${microBaseUrl}/secure-message/${encodeURIComponent(publicId)}/fees`, { headers: { ...authHeaders() } })).feeEvents; }
async function updateProfile(payload) {
  return fetchJson(`${microBaseUrl}/profile/update`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
async function updatePaymentIntentStatus(publicId, payload) {
  return fetchJson(`${microBaseUrl}/payment-intent/${encodeURIComponent(publicId)}/status`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
}
function looksLikeUuid(value) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
async function resolveWalletRef(ref) { return looksLikeUuid(ref) ? fetchWalletByPublicId(ref) : fetchWalletByUserId(ref); }
function getNetworkConfig(network) {
  if (network === 'TESTNET') {
    return {
      network,
      horizonUrl: testnetHorizonUrl,
      networkPassphrase: StellarSdk.Networks.TESTNET,
      server: new StellarSdk.Horizon.Server(testnetHorizonUrl)
    };
  }
  if (network === 'PUBLIC') {
    return {
      network,
      horizonUrl: publicHorizonUrl,
      networkPassphrase: StellarSdk.Networks.PUBLIC,
      server: new StellarSdk.Horizon.Server(publicHorizonUrl)
    };
  }
  throw new Error(`Unsupported network ${network}`);
}
async function printSigningWarning(network) {
  const chalk = await getChalk();
  console.log(chalk.red('LOCAL SIGNING ONLY. SECRET KEY IS NOT STORED.'));
  console.log(chalk.yellow(`${network} local signing only. Secret key is used in-memory by the CLI and is not stored on Micro or Heavy.`));
}

program.name('glowtalk-client').description('GlowTalk one-machine client CLI').version('0.1.0');
program.command('status').description('Check micro, heavy-api, and heavy-watcher status endpoints').action(async () => {
  await printResult('Micro status', await fetchJson(`${microBaseUrl}/status`));
  await printResult('Heavy API status', await fetchJson(`${heavyApiBase}/status`));
  await printResult('Heavy watcher status', await fetchJson(`${heavyWatcherBase}/status`));
});
program.command('auth-register').description('Register a local auth user').requiredOption('--email <email>').requiredOption('--username <username>').requiredOption('--display-name <displayName>').requiredOption('--password <password>').action(async (options) => {
  const parsed = authRegisterSchema.parse({ email: options.email, username: options.username, displayName: options.displayName, password: options.password });
  const result = await fetchJson(`${microBaseUrl}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parsed) });
  saveSession({ accessToken: result.accessToken, refreshToken: result.refreshToken, authSession: result.authSession || null, user: result.user });
  await printResult('Auth register result', { ...result, sessionFilePath });
});
program.command('auth-login').description('Login and persist CLI tokens').requiredOption('--email-or-username <value>').requiredOption('--password <password>').option('--device <devicePublicId>').action(async (options) => {
  const parsed = authLoginSchema.parse({ emailOrUsername: options.emailOrUsername, password: options.password, devicePublicId: options.device });
  const result = await fetchJson(`${microBaseUrl}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parsed) });
  saveSession({ accessToken: result.accessToken, refreshToken: result.refreshToken, authSession: result.authSession || null, user: result.user });
  await printResult('Auth login result', { ...result, sessionFilePath });
});
program.command('auth-me').description('Show authenticated CLI user').action(async () => {
  await printResult('Auth me result', await fetchJson(`${microBaseUrl}/auth/me`, { headers: { ...authHeaders() } }));
});
program.command('profile-get').description('Fetch a public-safe profile by username').argument('<username>').action(async (username) => {
  await printResult('Profile get result', { ok: true, profile: await fetchProfileByUsername(username) });
});
program.command('profile-me').description('Fetch the current user profile').action(async () => {
  const userId = currentSessionUserId();
  if (!userId) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  await printResult('Profile me result', { ok: true, profile: await fetchProfileByUserId(userId) });
});
program.command('profile-update').description('Update the current user profile').option('--username <username>').option('--display-name <displayName>').option('--profile-photo-url <url>').option('--bio <bio>').option('--status-text <statusText>').option('--discoverability <discoverability>', PROFILE_DISCOVERABILITY.join(' | ')).option('--wallet-visibility <walletVisibility>', PROFILE_WALLET_VISIBILITY.join(' | ')).option('--last-seen-visibility <lastSeenVisibility>', PROFILE_LAST_SEEN_VISIBILITY.join(' | ')).action(async (options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = profileUpdateSchema.parse({ username: options.username, displayName: options.displayName, profilePhotoUrl: options.profilePhotoUrl, bio: options.bio, statusText: options.statusText, discoverability: options.discoverability, walletVisibility: options.walletVisibility, lastSeenVisibility: options.lastSeenVisibility });
  await printResult('Profile update result', await updateProfile(parsed));
});
program.command('contact-request').description('Send a contact request to a user by username').argument('<username>').action(async (username) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactRequestCreateSchema.parse({ recipientUsername: username });
  await printResult('Contact request result', await createContactRequest(parsed));
});
program.command('contact-requests-incoming').description('List incoming contact requests for the current user').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  await printResult('Incoming contact requests result', { ok: true, contactRequests: await fetchIncomingContactRequests() });
});
program.command('contact-requests-outgoing').description('List outgoing contact requests for the current user').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  await printResult('Outgoing contact requests result', { ok: true, contactRequests: await fetchOutgoingContactRequests() });
});
program.command('contact-request-accept').description('Accept an incoming contact request by id').argument('<id>').action(async (id) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactRequestActionSchema.parse({ id });
  await printResult('Contact request accept result', await respondToContactRequest('accept', parsed));
});
program.command('contact-request-reject').description('Reject an incoming contact request by id').argument('<id>').action(async (id) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactRequestActionSchema.parse({ id });
  await printResult('Contact request reject result', await respondToContactRequest('reject', parsed));
});
program.command('contact-request-cancel').description('Cancel an outgoing contact request by id').argument('<id>').action(async (id) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactRequestActionSchema.parse({ id });
  await printResult('Contact request cancel result', await respondToContactRequest('cancel', parsed));
});
program.command('contact-block').description('Block a user by username').argument('<username>').option('--reason <reason>').action(async (username, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactBlockSchema.parse({ targetUsername: username, reason: options.reason });
  await printResult('Contact block result', await mutateBlock('block', parsed));
});
program.command('contact-unblock').description('Unblock a user by username').argument('<username>').action(async (username) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactBlockSchema.parse({ targetUsername: username });
  await printResult('Contact unblock result', await mutateBlock('unblock', parsed));
});
program.command('contacts-blocked').description('List blocked users for the current user').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  await printResult('Blocked contacts result', { ok: true, blockedUsers: await fetchBlockedContacts() });
});
program.command('contacts-list').description('List active contacts for the current user').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  await printResult('Contacts list result', { ok: true, contacts: await fetchContacts() });
});
program.command('contact-get').description('Get one active contact by user public id').argument('<userPublicId>').action(async (userPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactUserActionSchema.parse({ userPublicId });
  await printResult('Contact get result', { ok: true, contact: await fetchContact(parsed.userPublicId) });
});
program.command('contact-remove').description('Mark one active contact as removed').argument('<userPublicId>').action(async (userPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactUserActionSchema.parse({ userPublicId });
  await printResult('Contact remove result', await mutateContact('remove', parsed.userPublicId));
});
program.command('contact-mute').description('Mute one active contact for the current user').argument('<userPublicId>').action(async (userPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactUserActionSchema.parse({ userPublicId });
  await printResult('Contact mute result', await mutateContact('mute', parsed.userPublicId));
});
program.command('contact-unmute').description('Unmute one active contact for the current user').argument('<userPublicId>').action(async (userPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactUserActionSchema.parse({ userPublicId });
  await printResult('Contact unmute result', await mutateContact('unmute', parsed.userPublicId));
});
program.command('contact-favourite').description('Mark one active contact as favourite for the current user').argument('<userPublicId>').action(async (userPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactUserActionSchema.parse({ userPublicId });
  await printResult('Contact favourite result', await mutateContact('favourite', parsed.userPublicId));
});
program.command('contact-unfavourite').description('Unset favourite on one active contact for the current user').argument('<userPublicId>').action(async (userPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactUserActionSchema.parse({ userPublicId });
  await printResult('Contact unfavourite result', await mutateContact('unfavourite', parsed.userPublicId));
});
program.command('contact-nickname').description('Set an owner-local nickname on one active contact').argument('<userPublicId>').requiredOption('--nickname <nickname>').action(async (userPublicId, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = contactNicknameSchema.parse({ userPublicId, nickname: options.nickname });
  await printResult('Contact nickname result', await mutateContact('nickname', parsed.userPublicId, { nickname: parsed.nickname }));
});
program.command('group-create').description('Create a new invite-only standard group').argument('<name>').option('--description <description>').option('--avatar-url <url>').action(async (name, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupCreateSchema.parse({ name, description: options.description, avatarUrl: options.avatarUrl });
  await printResult('Group create result', await createGroup(parsed));
});
program.command('groups-mine').description('List groups where the current user is an active member').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  await printResult('Groups mine result', { ok: true, groups: await fetchMyGroups() });
});
program.command('group-get').description('Fetch one group by group public id').argument('<groupId>').action(async (groupId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupIdSchema.parse({ groupId });
  await printResult('Group get result', { ok: true, group: await fetchGroup(parsed.groupId) });
});
program.command('group-conversation').description('Inspect backing conversation alignment for one group').argument('<groupId>').action(async (groupId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupIdSchema.parse({ groupId });
  await printResult('Group conversation result', await fetchGroupConversation(parsed.groupId));
});
program.command('group-message-send').description('Send one non-secure group message through the backing conversation').argument('<groupId>').argument('<body...>').option('--reply-to <messagePublicId>').action(async (groupId, bodyParts, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupMessageSendSchema.parse({ groupId, body: bodyParts.join(' '), replyToMessagePublicId: options.replyTo });
  await printResult('Group message send result', await sendGroupMessage(parsed));
});
program.command('group-messages').description('List messages for one group via its backing conversation').argument('<groupId>').action(async (groupId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupIdSchema.parse({ groupId });
  await printResult('Group messages result', { ok: true, messages: await fetchGroupMessages(parsed.groupId) });
});
program.command('group-secure-session-create-sim').description('Create secure group-session metadata only').argument('<groupId>').option('--algorithm-suite <suite>', SECURE_GROUP_ALGORITHM_SUITES.join(' | '), 'AES-256-GCM-HKDF-SHA256-SIM').option('--key-agreement-mode <mode>', SECURE_GROUP_KEY_AGREEMENT_MODES.join(' | '), 'dev_shared_secret_group_sim').action(async (groupId, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupSecureSessionCreateSchema.parse({ groupId, algorithmSuite: options.algorithmSuite, keyAgreementMode: options.keyAgreementMode });
  await printResult('Group secure session create result', await createGroupSecureSessionSim(parsed));
});
program.command('group-secure-sessions').description('List secure group-session metadata for one group').argument('<groupId>').action(async (groupId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupIdSchema.parse({ groupId });
  const result = await fetchGroupSecureSessions(parsed.groupId);
  await printResult('Group secure sessions result', {
    ok: true,
    groupId: result.groupId,
    conversationPublicId: result.conversationPublicId,
    summary: result.summary || null,
    secureGroupSessions: result.secureGroupSessions,
    staleSessions: (result.secureGroupSessions || []).filter((session) => session.staleMemberSnapshot).map(summarizeSecureGroupSession)
  });
});
program.command('group-secure-health').description('Show secure group-session health globally or for one group').argument('[groupId]').action(async (groupId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  if (groupId) {
    const parsed = groupIdSchema.parse({ groupId });
    const secureHealth = await fetchGroupSecureHealth(parsed.groupId);
    await printResult('Group secure health result', { ok: true, scope: 'group', secureHealth: summarizeGroupSecureHealth(secureHealth) });
    return;
  }
  const result = await fetchGlobalGroupSecureHealth();
  await printResult('Group secure health result', { ok: true, scope: 'global', secureSessionHealth: summarizeGlobalSecureHealth(result.secureSessionHealth) });
});
program.command('group-secure-session-get').description('Get secure group-session metadata').argument('<groupId>').argument('<sessionPublicId>').action(async (groupId, sessionPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupSecureSessionGetSchema.parse({ groupId, sessionPublicId });
  const secureGroupSession = await fetchGroupSecureSession(parsed.groupId, parsed.sessionPublicId);
  await printResult('Group secure session get result', { ok: true, secureGroupSession, warningSummary: summarizeSecureGroupSession(secureGroupSession) });
});
program.command('group-secure-sessions-needing-rotation').description('List secure group sessions that currently recommend rotation').argument('[groupId]').action(async (groupId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupId ? groupIdSchema.parse({ groupId }) : null;
  const needingRotation = (await fetchGroupSecureSessionsNeedingRotation())
    .filter((session) => !parsed || session.groupPublicId === parsed.groupId)
    .map((session) => ({ ...session, statusLabel: 'rotation recommended' }));
  await printResult('Group secure sessions needing rotation', {
    ok: true,
    scope: parsed ? 'group' : 'global',
    groupId: parsed?.groupId || null,
    secureGroupSessions: needingRotation
  });
});
program.command('security-notifications').description('List stored metadata-only security notifications').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const notifications = await fetchSecurityNotifications();
  await printResult('Security notifications result', {
    ok: true,
    notifications: notifications.map(summarizeSecurityNotification)
  });
});
program.command('security-notification-get').description('Get one metadata-only security notification with audit timeline').argument('<id>').action(async (id) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = securityNotificationIdSchema.parse({ id });
  await printResult('Security notification get result', { ok: true, notification: summarizeSecurityNotification(await fetchSecurityNotification(parsed.id)) });
});
program.command('security-notifications-open').description('List open security notifications only').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const notifications = await fetchOpenSecurityNotifications();
  await printResult('Open security notifications result', { ok: true, notifications: notifications.map(summarizeSecurityNotification) });
});
program.command('security-notifications-resolved').description('List resolved security notifications only').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const notifications = await fetchResolvedSecurityNotifications();
  await printResult('Resolved security notifications result', { ok: true, notifications: notifications.map(summarizeSecurityNotification) });
});
program.command('security-notifications-investigating').description('List investigating security notifications only').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const notifications = await fetchInvestigatingSecurityNotifications();
  await printResult('Investigating security notifications result', { ok: true, notifications: notifications.map(summarizeSecurityNotification) });
});
program.command('security-notifications-high').description('List high-severity security notifications only').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const notifications = await fetchSecurityNotifications({ severity: 'high' });
  await printResult('High severity security notifications result', { ok: true, notifications: notifications.map(summarizeSecurityNotification) });
});
program.command('security-notifications-medium').description('List medium-severity security notifications only').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const notifications = await fetchSecurityNotifications({ severity: 'medium' });
  await printResult('Medium severity security notifications result', { ok: true, notifications: notifications.map(summarizeSecurityNotification) });
});
program.command('security-notifications-low').description('List low-severity security notifications only').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const notifications = await fetchSecurityNotifications({ severity: 'low' });
  await printResult('Low severity security notifications result', { ok: true, notifications: notifications.map(summarizeSecurityNotification) });
});
program.command('security-notifications-filter').description('Filter metadata-only security notifications').option('--status <status>', SECURITY_NOTIFICATION_TRIAGE_STATUSES.join(' | ')).option('--severity <severity>', SECURITY_NOTIFICATION_SEVERITIES.join(' | ')).option('--group <groupPublicId>').option('--session <sessionPublicId>').option('--event-type <eventType>', 'member_added_after_session | member_removed_after_session | member_left_after_session | device_changed_after_session').option('--date-from <dateFrom>').option('--date-to <dateTo>').action(async (options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = securityNotificationFilterSchema.parse({ status: options.status, severity: options.severity, groupPublicId: options.group, sessionPublicId: options.session, eventType: options.eventType, dateFrom: options.dateFrom, dateTo: options.dateTo });
  const notifications = await fetchSecurityNotifications(parsed);
  await printResult('Filtered security notifications result', { ok: true, filters: parsed, notifications: notifications.map(summarizeSecurityNotification) });
});
program.command('security-notifications-summary').description('Fetch dashboard-safe security notification summary counts').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  await printResult('Security notifications summary result', { ok: true, summary: await fetchSecurityNotificationsSummary() });
});
program.command('security-notification-ack').description('Acknowledge one security notification').argument('<id>').option('--notes <triageNotes>').action(async (id, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = securityNotificationAcknowledgeSchema.parse({ id, triageNotes: options.notes });
  await printResult('Security notification acknowledge result', { ok: true, notification: summarizeSecurityNotification(await acknowledgeSecurityNotification(parsed)) });
});
program.command('security-notification-triage').description('Set triage status/severity on one security notification').argument('<id>').requiredOption('--status <triageStatus>', SECURITY_NOTIFICATION_TRIAGE_STATUSES.join(' | ')).option('--severity <severity>', SECURITY_NOTIFICATION_SEVERITIES.join(' | ')).option('--notes <triageNotes>').action(async (id, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = securityNotificationTriageSchema.parse({ id, triageStatus: options.status, triageNotes: options.notes, severity: options.severity });
  await printResult('Security notification triage result', { ok: true, notification: summarizeSecurityNotification(await triageSecurityNotification(parsed)) });
});
program.command('dashboard-secure-health').description('Fetch dashboard-safe secure health reporting').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  await printResult('Dashboard secure health result', { ok: true, dashboard: await fetchDashboardSecureHealth() });
});
program.command('group-secure-session-rotate-sim').description('Rotate secure group-session metadata only').argument('<groupId>').argument('<sessionPublicId>').requiredOption('--reason <reason>').action(async (groupId, sessionPublicId, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupSecureSessionRotateSchema.parse({ groupId, sessionPublicId, reason: options.reason });
  await printResult('Group secure session rotate result', await rotateGroupSecureSessionSim(parsed));
});
program.command('group-secure-session-revoke').description('Revoke secure group-session metadata').argument('<groupId>').argument('<sessionPublicId>').option('--reason <reason>', 'reason', 'manual revoke').action(async (groupId, sessionPublicId, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupSecureSessionRevokeSchema.parse({ groupId, sessionPublicId, reason: options.reason || 'manual revoke' });
  await printResult('Group secure session revoke result', await revokeGroupSecureSession(parsed));
});
program.command('group-secure-send-sim').description('Simulate one secure group message on the backing conversation').argument('<groupId>').argument('<plaintext...>').option('--session-mode <mode>', MESSAGE_SESSION_MODES.join(' | '), 'standard-session-simulated').option('--anchor-type <type>', 'anchor type', 'micro-payment-anchor-wallet').option('--tx-hash <txHash>').option('--secure-session <publicId>').option('--secure-group-session <publicId>').option('--allow-stale-session', 'dev-only: allow linked send against a stale group session snapshot', false).option('--session-secret <secret>', 'dev-only shared secret', defaultSimulatedSessionSecret).action(async (groupId, plaintextParts, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  let sessionMode = options.sessionMode;
  let algorithmSuite = 'AES-256-GCM-HKDF-SHA256';
  let keyAgreementMode = 'dev_shared_secret_sim';
  let secureSession = null;
  let secureGroupSession = null;
  if (options.secureSession) {
    secureSession = await fetchSecureSession(options.secureSession);
    if (secureSession.status !== 'active') throw new Error(`Secure session ${secureSession.publicId} is not active (${secureSession.status})`);
    const senderDevice = await fetchDevice(secureSession.senderDevicePublicId);
    if (senderDevice.trustStatus !== 'trusted') throw new Error('Secure group send blocked: linked sender device is not trusted');
    sessionMode = mapSessionModeToMessageMode(secureSession.sessionMode);
    algorithmSuite = secureSession.algorithmSuite;
    keyAgreementMode = secureSession.keyAgreementMode;
  }
  if (options.secureGroupSession) {
    secureGroupSession = await fetchGroupSecureSession(groupId, options.secureGroupSession);
    if (secureGroupSession.status !== 'active') throw new Error(`Secure group session ${secureGroupSession.publicId} is not active (${secureGroupSession.status})`);
    if (secureGroupSession.staleMemberSnapshot && !options.allowStaleSession) {
      throw new Error(`secure_group_session_stale_rotation_required: Secure group session membership has changed. Rotate the session before sending new linked secure messages. Drift reasons: ${(secureGroupSession.driftReasons || []).join(', ') || 'unknown'}`);
    }
    algorithmSuite = secureGroupSession.algorithmSuite === 'AES-256-GCM-HKDF-SHA256-SIM' ? 'AES-256-GCM-HKDF-SHA256' : secureGroupSession.algorithmSuite;
    keyAgreementMode = secureGroupSession.keyAgreementMode === 'dev_shared_secret_group_sim' ? 'dev_shared_secret_sim' : secureGroupSession.keyAgreementMode;
  }
  const parsed = groupSecureSendSchema.parse({ groupId, plaintext: plaintextParts.join(' '), sessionMode, anchorType: options.anchorType, txHash: options.txHash, secureSessionPublicId: options.secureSession, secureGroupSessionPublicId: options.secureGroupSession, allowStaleSession: Boolean(options.allowStaleSession), sessionSecret: options.sessionSecret || defaultSimulatedSessionSecret });
  const envelope = deriveSecureEnvelope({ plaintext: parsed.plaintext, sessionMode: parsed.sessionMode, anchorType: parsed.anchorType, txHash: parsed.txHash, sessionSecret: parsed.sessionSecret, algorithmSuite, secureMode: 'glowtalk_secure_group' });
  const result = await sendGroupSecureMessageSim(parsed.groupId, { ciphertext: envelope.ciphertext, txHash: envelope.txHash, messageSalt: envelope.messageSalt, nonce: envelope.nonce, authTag: envelope.authTag, algorithm: envelope.algorithm, secureMode: envelope.secureMode, secureSessionPublicId: parsed.secureSessionPublicId, secureGroupSessionPublicId: parsed.secureGroupSessionPublicId, allowStaleSession: parsed.allowStaleSession, sessionMode: envelope.sessionMode, algorithmSuite, keyAgreementMode, anchorType: envelope.anchorType, metadata: { source: 'client-cli', warning: 'GlowTalk Secure group simulation is envelope-only. txHash is a public anchor, not the only secret.', sessionSecretFingerprint: envelope.sessionSecretFingerprint, simulationOnly: true } });
  await printResult('Group secure send simulation result', { ...result, localSimulation: { secureSessionPublicId: parsed.secureSessionPublicId || null, secureGroupSessionPublicId: parsed.secureGroupSessionPublicId || null, allowStaleSession: parsed.allowStaleSession, txHash: envelope.txHash, sessionMode: envelope.sessionMode, algorithmSuite, keyAgreementMode, anchorType: envelope.anchorType, sessionSecretFingerprint: envelope.sessionSecretFingerprint, warning: 'Simulation only: this shared secret comes from a CLI/dev path. Production group secrets must come from real device/session key agreement.' }, secureSession, secureGroupSession });
});
program.command('group-secure-messages').description('List secure group-message envelopes for one group').argument('<groupId>').action(async (groupId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupIdSchema.parse({ groupId });
  await printResult('Group secure messages result', { ok: true, messages: await fetchGroupSecureMessages(parsed.groupId) });
});
program.command('group-secure-decrypt-sim').description('Fetch one secure group envelope and decrypt it locally').argument('<groupId>').argument('<messagePublicId>').option('--session-secret <secret>', 'dev-only shared secret', defaultSimulatedSessionSecret).action(async (groupId, messagePublicId, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupSecureDecryptSchema.parse({ groupId, publicId: messagePublicId, sessionSecret: options.sessionSecret || defaultSimulatedSessionSecret });
  const envelopes = await fetchGroupSecureMessages(parsed.groupId);
  const envelope = envelopes.find((entry) => entry.publicId === parsed.publicId);
  if (!envelope) throw new Error(`Group secure message ${parsed.publicId} not found for group ${parsed.groupId}`);
  let secureSession = null;
  let secureGroupSession = null;
  if (envelope.secureSessionPublicId) {
    secureSession = await fetchSecureSession(envelope.secureSessionPublicId);
    if (secureSession.status !== 'active') throw new Error(`Secure decrypt blocked: session ${secureSession.publicId} is ${secureSession.status}`);
    if (secureSession.sessionVersion !== envelope.sessionVersion) throw new Error(`Secure decrypt blocked: session version mismatch (message=${envelope.sessionVersion}, session=${secureSession.sessionVersion})`);
    if (mapSessionModeToMessageMode(secureSession.sessionMode) !== envelope.sessionMode) throw new Error(`Secure decrypt blocked: sessionMode mismatch (message=${envelope.sessionMode}, session=${secureSession.sessionMode})`);
    if (secureSession.algorithmSuite !== envelope.algorithmSuite) throw new Error(`Secure decrypt blocked: algorithmSuite mismatch (message=${envelope.algorithmSuite}, session=${secureSession.algorithmSuite})`);
    if (secureSession.keyAgreementMode !== envelope.keyAgreementMode) throw new Error(`Secure decrypt blocked: keyAgreementMode mismatch (message=${envelope.keyAgreementMode}, session=${secureSession.keyAgreementMode})`);
    const senderDevice = await fetchDevice(secureSession.senderDevicePublicId);
    if (senderDevice.trustStatus !== 'trusted' || senderDevice.revokedAt) throw new Error(`Secure decrypt blocked: sender device ${senderDevice.publicId} is not trusted`);
  }
  if (envelope.secureGroupSessionPublicId) {
    secureGroupSession = await fetchGroupSecureSession(parsed.groupId, envelope.secureGroupSessionPublicId);
    if (secureGroupSession.status !== 'active') throw new Error(`Secure decrypt blocked: group session ${secureGroupSession.publicId} is ${secureGroupSession.status}`);
  }
  try {
    const plaintext = decryptSecureEnvelope({ ciphertext: envelope.ciphertext, txHash: envelope.txHash, messageSalt: envelope.messageSalt, nonce: envelope.nonce, authTag: envelope.authTag, sessionMode: envelope.sessionMode, sessionSecret: parsed.sessionSecret, algorithmSuite: envelope.algorithmSuite || 'AES-256-GCM-HKDF-SHA256' });
    await printResult('Group secure decrypt simulation result', { ok: true, groupId: parsed.groupId, publicId: envelope.publicId, secureSessionPublicId: envelope.secureSessionPublicId || null, secureGroupSessionPublicId: envelope.secureGroupSessionPublicId || null, secureMode: envelope.secureMode, sessionMode: envelope.sessionMode, sessionVersion: envelope.sessionVersion || null, algorithmSuite: envelope.algorithmSuite || 'AES-256-GCM-HKDF-SHA256', keyAgreementMode: envelope.keyAgreementMode || 'dev_shared_secret_sim', anchorType: envelope.anchorType, plaintext, secureSession, secureGroupSession, warning: 'Simulation only: successful decrypt proves the envelope/key-derivation design path, not full production secure group delivery.' });
  } catch (error) {
    if (String(error.message).startsWith('Secure decrypt blocked:')) throw error;
    throw new Error(`Group secure decrypt failed: AES-256-GCM authentication check failed. No plaintext released. (${error.message})`);
  }
});
program.command('group-members').description('List active members for one group by group public id').argument('<groupId>').action(async (groupId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupIdSchema.parse({ groupId });
  await printResult('Group members result', { ok: true, members: await fetchGroupMembers(parsed.groupId) });
});
program.command('group-invites').description('List group invites for one group by group public id').argument('<groupId>').action(async (groupId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupIdSchema.parse({ groupId });
  await printResult('Group invites result', { ok: true, groupInvites: await fetchGroupInvites(parsed.groupId) });
});
program.command('group-member-role').description('Change one active group member role').argument('<groupId>').argument('<userPublicId>').argument('<role>').action(async (groupId, userPublicId, role) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupMemberRoleSchema.parse({ groupId, userPublicId, role });
  await printResult('Group member role result', await updateGroupMemberRole(parsed));
});
program.command('group-owner-transfer').description('Transfer group ownership to another active member').argument('<groupId>').argument('<newOwnerUserPublicId>').action(async (groupId, newOwnerUserPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupOwnerTransferSchema.parse({ groupId, newOwnerUserPublicId });
  await printResult('Group owner transfer result', await transferGroupOwner(parsed));
});
program.command('group-member-remove').description('Remove one active member from a group').argument('<groupId>').argument('<userPublicId>').action(async (groupId, userPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupMemberRemoveSchema.parse({ groupId, userPublicId });
  await printResult('Group member remove result', await removeGroupMember(parsed));
});
program.command('group-invite').description('Invite a user to a group by username').argument('<groupId>').argument('<username>').action(async (groupId, username) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupInviteCreateSchema.parse({ groupId, inviteeUsername: username });
  await printResult('Group invite result', await createGroupInvite(parsed));
});
program.command('group-invites-incoming').description('List incoming group invites for the current user').action(async () => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  await printResult('Incoming group invites result', { ok: true, groupInvites: await fetchIncomingGroupInvites() });
});
program.command('group-invite-accept').description('Accept an incoming group invite by id').argument('<inviteId>').action(async (inviteId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupInviteActionSchema.parse({ inviteId });
  await printResult('Group invite accept result', await respondToGroupInvite('accept', parsed));
});
program.command('group-invite-reject').description('Reject an incoming group invite by id').argument('<inviteId>').action(async (inviteId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupInviteActionSchema.parse({ inviteId });
  await printResult('Group invite reject result', await respondToGroupInvite('reject', parsed));
});
program.command('group-invite-cancel').description('Cancel a group invite by id').argument('<inviteId>').action(async (inviteId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupInviteActionSchema.parse({ inviteId });
  await printResult('Group invite cancel result', await cancelGroupInvite(parsed));
});
program.command('group-leave').description('Leave a group by group public id').argument('<groupId>').action(async (groupId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = groupIdSchema.parse({ groupId });
  await printResult('Group leave result', await leaveGroup(parsed));
});
program.command('auth-refresh').description('Refresh stored access token').action(async () => {
  const session = loadSession();
  if (!session?.refreshToken) throw new Error(`No stored refresh token at ${sessionFilePath}`);
  const result = await fetchJson(`${microBaseUrl}/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: session.refreshToken }) });
  saveSession({ ...session, accessToken: result.accessToken, refreshToken: result.refreshToken || session.refreshToken, user: result.user });
  await printResult('Auth refresh result', { ...result, sessionFilePath });
});
program.command('auth-logout').description('Logout and clear stored CLI tokens').action(async () => {
  const session = loadSession();
  await printResult('Auth logout result', await fetchJson(`${microBaseUrl}/auth/logout`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ refreshToken: session?.refreshToken || null }) }));
  clearSession();
});
program.command('send').description('Send a test message to Micro').argument('<body...>').option('--reply-to <messagePublicId>').action(async (bodyParts, options) => {
  const parsed = sendSchema.parse({ body: bodyParts.join(' ') });
  await printResult('Send result', await fetchJson(`${microBaseUrl}/message/send`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ conversationId, sender: currentSessionUserId() || sender, recipient, body: parsed.body, messageType: 'text', encryptionMode: 'plaintext', replyToMessagePublicId: options.replyTo || null, metadata: { source: 'client-cli' } }) }));
});
program.command('poll').description('Poll messages for the configured recipient').option('--since <id>', 'poll after id', '0').action(async (options) => {
  await printResult('Poll result', await fetchJson(`${microBaseUrl}/message/poll?recipient=${encodeURIComponent(recipient)}&sinceId=${Number(options.since || 0)}`, { headers: { ...authHeaders() } }));
});
program.command('message-edit').description('Edit one plain message body').argument('<messagePublicId>').argument('<body...>').action(async (messagePublicId, bodyParts) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = messageEditCliSchema.parse({ messagePublicId, body: bodyParts.join(' ') });
  await printResult('Message edit result', await editMessage(parsed));
});
program.command('message-delete-for-me').description('Hide one message only for the current user').argument('<messagePublicId>').action(async (messagePublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = messageActionCliSchema.parse({ messagePublicId });
  await printResult('Message delete-for-me result', await deleteMessageForMe(parsed.messagePublicId));
});
program.command('message-delete-for-everyone').description('Redact one message for all authorized viewers').argument('<messagePublicId>').action(async (messagePublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = messageActionCliSchema.parse({ messagePublicId });
  await printResult('Message delete-for-everyone result', await deleteMessageForEveryone(parsed.messagePublicId));
});
program.command('message-react').description('Add or replace your reaction on one message').argument('<messagePublicId>').argument('<reaction>').action(async (messagePublicId, reaction) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = messageReactionCliSchema.parse({ messagePublicId, reaction });
  await printResult('Message reaction result', await reactToMessage(parsed));
});
program.command('message-unreact').description('Remove your reaction from one message').argument('<messagePublicId>').action(async (messagePublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = messageActionCliSchema.parse({ messagePublicId });
  await printResult('Message unreact result', await unreactToMessage(parsed.messagePublicId));
});
program.command('wallet-register').description('Register wallet public key').option('--user <userId>', 'user id').option('--key <stellarPublicKey>', 'public key', defaultWalletKey).option('--label <label>', 'wallet label', defaultWalletLabel).option('--custody <custodyModel>', 'custody model', 'self-custody').option('--network <network>', 'wallet network').action(async (options) => {
  await printWalletAuthWarningIfNeeded();
  const parsed = walletRegisterSchema.parse({ userId: options.user || currentSessionUserId() || sender, stellarPublicKey: options.key, label: options.label, custodyModel: options.custody, network: options.network });
  await printResult('Wallet register result', await fetchJson(`${microBaseUrl}/wallet/register`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify(parsed) }));
});
program.command('wallet-get').description('Get wallet').option('--user <userId>', 'user id').option('--public-id <publicId>', 'wallet public id').action(async (options) => {
  await printWalletAuthWarningIfNeeded();
  if (options.publicId) {
    await printResult('Wallet get result', { ok: true, wallet: await fetchWalletByPublicId(options.publicId) });
    return;
  }
  await printResult('Wallet get result', await fetchJson(`${microBaseUrl}/wallet/${encodeURIComponent(options.user || currentSessionUserId() || sender)}`, { headers: { ...authHeaders() } }));
});
program.command('wallet-sync').description('Sync wallet visibility from Horizon into Micro metadata').argument('<walletPublicIdOrUserId>').action(async (walletRef) => {
  await printWalletAuthWarningIfNeeded();
  const wallet = await resolveWalletRef(walletRef);
  const result = await fetchJson(`${heavyApiBase}/xlm/sync-wallet`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...internalServiceHeaders() },
    body: JSON.stringify({ userId: wallet.userId, walletPublicId: wallet.publicId, stellarPublicKey: wallet.stellarPublicKey, network: wallet.network || undefined })
  });
  await printResult('Wallet sync result', result);
});
program.command('payment-intent-create').description('Create a payment intent on Micro').option('--sender <senderUserId>', 'sender user id', currentSessionUserId() || sender).option('--recipient <recipientUserId>', 'recipient user id', recipient).option('--sender-wallet <publicKey>', 'sender Stellar public key').option('--recipient-wallet <publicKey>', 'recipient Stellar public key').requiredOption('--amount <amount>', 'amount, e.g. 1.0000000').option('--asset <assetCode>', 'asset code', 'XLM').option('--memo <memo>', 'memo text, max 28 bytes').option('--status <status>', 'draft | pending_signature | submitted | confirmed | failed | cancelled', 'draft').option('--conversation <publicId>', 'related conversation public id').option('--related-message <publicId>', 'related message public id').action(async (options) => {
  await printWalletAuthWarningIfNeeded();
  const senderWallet = options.senderWallet ? { stellarPublicKey: options.senderWallet } : await fetchWalletByUserId(options.sender);
  const recipientWallet = options.recipientWallet ? { stellarPublicKey: options.recipientWallet } : await fetchWalletByUserId(options.recipient);
  const parsed = paymentIntentCreateSchema.parse({ senderUserId: options.sender, recipientUserId: options.recipient, senderWalletPublicKey: senderWallet.stellarPublicKey, recipientWalletPublicKey: recipientWallet.stellarPublicKey, amount: options.amount, assetCode: options.asset, memo: options.memo, status: options.status, relatedConversationPublicId: options.conversation, relatedMessagePublicId: options.relatedMessage });
  const result = await fetchJson(`${microBaseUrl}/payment-intent/create`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify(parsed) });
  await printResult('Payment intent create result', result);
});
program.command('payment-intent-get').description('Fetch one payment intent').argument('<publicId>').action(async (publicId) => {
  await printWalletAuthWarningIfNeeded();
  await printResult('Payment intent get result', { ok: true, paymentIntent: await fetchPaymentIntent(publicId) });
});
program.command('secure-fee-sim-send').description('Create a simulated secure-send fee event for a secure message').argument('<messagePublicId>').option('--xlm-estimate <amount>', 'estimated XLM equivalent').option('--asset <assetCode>', 'asset code', 'XLM').option('--treasury-wallet <publicKey>', 'configurable treasury wallet override').option('--payment-intent <publicId>', 'linked payment intent public id').option('--tx-hash <hash>', 'linked tx hash').option('--status <status>', 'simulated | pending | paid | waived | failed', 'simulated').action(async (messagePublicId, options) => {
  const parsed = secureFeeSimSchema.parse({ messagePublicId, xlmEquivalentEstimate: options.xlmEstimate, assetCode: options.asset, treasuryWallet: options.treasuryWallet, paymentIntentPublicId: options.paymentIntent, txHash: options.txHash, status: options.status });
  await printResult('Secure fee simulate send result', await fetchJson(`${microBaseUrl}/secure-message/${encodeURIComponent(parsed.messagePublicId)}/fee/simulate-send`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ xlmEquivalentEstimate: parsed.xlmEquivalentEstimate, assetCode: parsed.assetCode, treasuryWallet: parsed.treasuryWallet, paymentIntentPublicId: parsed.paymentIntentPublicId, txHash: parsed.txHash, status: parsed.status }) }));
});
program.command('secure-fee-sim-unlock').description('Create a simulated secure-unlock fee event for a secure message').argument('<messagePublicId>').option('--xlm-estimate <amount>', 'estimated XLM equivalent').option('--asset <assetCode>', 'asset code', 'XLM').option('--treasury-wallet <publicKey>', 'configurable treasury wallet override').option('--payment-intent <publicId>', 'linked payment intent public id').option('--tx-hash <hash>', 'linked tx hash').option('--status <status>', 'simulated | pending | paid | waived | failed', 'simulated').action(async (messagePublicId, options) => {
  const parsed = secureFeeSimSchema.parse({ messagePublicId, xlmEquivalentEstimate: options.xlmEstimate, assetCode: options.asset, treasuryWallet: options.treasuryWallet, paymentIntentPublicId: options.paymentIntent, txHash: options.txHash, status: options.status });
  await printResult('Secure fee simulate unlock result', await fetchJson(`${microBaseUrl}/secure-message/${encodeURIComponent(parsed.messagePublicId)}/fee/simulate-unlock`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ xlmEquivalentEstimate: parsed.xlmEquivalentEstimate, assetCode: parsed.assetCode, treasuryWallet: parsed.treasuryWallet, paymentIntentPublicId: parsed.paymentIntentPublicId, txHash: parsed.txHash, status: parsed.status }) }));
});
program.command('secure-fee-list').description('List simulated fee events for a secure message').argument('<messagePublicId>').action(async (messagePublicId) => {
  await printResult('Secure fee list result', { ok: true, feeEvents: await fetchSecureMessageFees(messagePublicId) });
});
program.command('treasury-fee-events').description('List treasury fee events visible to the current caller').option('--limit <count>', 'max rows', '50').option('--user <userId>', 'optional payer user filter').action(async (options) => {
  const params = new URLSearchParams({ limit: String(options.limit || 50) });
  if (options.user) params.set('userId', options.user);
  await printResult('Treasury fee events result', await fetchJson(`${microBaseUrl}/treasury/fee-events?${params.toString()}`, { headers: { ...authHeaders() } }));
});
program.command('subscription-sim-create').description('Create or refresh a simulated GlowTalk Secure subscription record').option('--user <userId>', 'user id', currentSessionUserId() || sender).option('--plan <planCode>', 'glowtalk_secure_unlimited | glowtalk_secure_enterprise', 'glowtalk_secure_unlimited').option('--fee-type <feeType>', 'subscription_intro | subscription_standard | enterprise_plan', 'subscription_intro').option('--status <status>', 'simulated_active | simulated_cancelled | expired', 'simulated_active').option('--amount-usd <amount>', 'override USD amount').option('--period-start <iso>', 'current period start ISO timestamp').option('--period-end <iso>', 'current period end ISO timestamp').option('--treasury-wallet <publicKey>', 'configurable treasury wallet override').option('--xlm-estimate <amount>', 'estimated XLM equivalent').option('--asset <assetCode>', 'asset code', 'XLM').action(async (options) => {
  const parsed = subscriptionSimCreateSchema.parse({ userId: options.user, planCode: options.plan, feeType: options.feeType, status: options.status, amountUsd: options.amountUsd, currentPeriodStart: options.periodStart, currentPeriodEnd: options.periodEnd, treasuryWallet: options.treasuryWallet, xlmEquivalentEstimate: options.xlmEstimate, assetCode: options.asset });
  await printResult('Subscription simulation create result', await fetchJson(`${microBaseUrl}/subscription/simulate`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify(parsed) }));
});
program.command('subscription-sim-status').description('Show simulated GlowTalk Secure subscription status').option('--user <userId>', 'user id', currentSessionUserId() || sender).action(async (options) => {
  await printResult('Subscription simulation status result', await fetchJson(`${microBaseUrl}/subscription/${encodeURIComponent(options.user)}/status`, { headers: { ...authHeaders() } }));
});
program.command('xlm-prepare-payment').description('Prepare an unsigned Stellar payment transaction through Heavy API').option('--source <publicKey>', 'source Stellar public key').option('--destination <publicKey>', 'destination Stellar public key').option('--payment-intent <publicId>', 'load source/destination/amount/memo from a payment intent').option('--amount <amount>', 'amount override').option('--memo <memo>', 'memo override, max 28 bytes').option('--network <network>', 'TESTNET or PUBLIC', 'TESTNET').action(async (options) => {
  let sourcePublicKey = options.source;
  let destinationPublicKey = options.destination;
  let amount = options.amount;
  let memo = options.memo;

  if (options.paymentIntent) {
    const paymentIntent = await fetchPaymentIntent(options.paymentIntent);
    sourcePublicKey = sourcePublicKey || paymentIntent.senderWalletPublicKey;
    destinationPublicKey = destinationPublicKey || paymentIntent.recipientWalletPublicKey;
    amount = amount || paymentIntent.amount;
    memo = memo ?? paymentIntent.memo ?? undefined;
  }

  const parsed = preparePaymentSchema.parse({ sourcePublicKey, destinationPublicKey, amount, memo, network: options.network });
  const result = await fetchJson(`${heavyApiBase}/xlm/prepare-payment`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parsed) });
  await printResult('XLM prepare payment result', result);
});
program.command('xlm-submit-payment').description('Sign and submit a Stellar payment locally in the CLI').requiredOption('--xdr <unsignedXdr>', 'unsigned transaction XDR').option('--secret <sourceSecretKey>', 'source secret key; used only in-memory for this command').option('--network <network>', 'TESTNET or PUBLIC', 'TESTNET').option('--payment-intent <publicId>', 'payment intent public id to update after submit').action(async (options) => {
  const parsed = submitPaymentSchema.parse({ xdr: options.xdr, secret: options.secret || process.env.GLOWTALK_TEST_TREASURY_SECRET_KEY, network: options.network, paymentIntentPublicId: options.paymentIntent });
  await printSigningWarning(parsed.network);
  const networkConfig = getNetworkConfig(parsed.network);

  const keypair = StellarSdk.Keypair.fromSecret(parsed.secret);
  const tx = StellarSdk.TransactionBuilder.fromXDR(parsed.xdr, networkConfig.networkPassphrase);
  if (tx.source !== keypair.publicKey()) throw new Error('Source secret key does not match the unsigned transaction source account');

  let paymentIntent = null;
  if (parsed.paymentIntentPublicId) {
    paymentIntent = await fetchPaymentIntent(parsed.paymentIntentPublicId);
    const statusPayload = paymentIntentStatusSchema.parse({ publicId: parsed.paymentIntentPublicId, status: 'pending_signature' });
    await updatePaymentIntentStatus(statusPayload.publicId, { status: statusPayload.status });
  }

  tx.sign(keypair);
  const signedTransactionXdr = tx.toXDR();

  try {
    const submitResult = await networkConfig.server.submitTransaction(tx);
    const txHash = submitResult.hash;
    const submittedAt = new Date().toISOString();
    const confirmedAt = submitResult.ledger ? submittedAt : null;

    if (parsed.paymentIntentPublicId) {
      const submittedPayload = paymentIntentStatusSchema.parse({ publicId: parsed.paymentIntentPublicId, status: 'submitted', txHash, submittedAt });
      await updatePaymentIntentStatus(submittedPayload.publicId, { status: submittedPayload.status, txHash: submittedPayload.txHash, submittedAt: submittedPayload.submittedAt });
    }

    let paymentOperation = null;
    try {
      const operationsPage = await networkConfig.server.operations().forTransaction(txHash).call();
      paymentOperation = (operationsPage.records || []).find((record) => record.type === 'payment') || null;
    } catch {}

    const paymentAttrs = tx.operations[0] || {};
    const sourcePublicKey = tx.source;
    const destinationPublicKey = paymentAttrs.destination;
    const amount = paymentAttrs.amount;
    const assetCode = paymentAttrs.asset?.isNative?.() ? 'XLM' : (paymentAttrs.asset?.getCode?.() || 'XLM');
    const memo = paymentIntent?.memo || (typeof tx.memo?.value === 'string' ? tx.memo.value : '');

    const transactionRecord = await fetchJson(`${microBaseUrl}/transactions/record`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...internalServiceHeaders() },
      body: JSON.stringify({
        txHash,
        stellarOperationId: paymentOperation?.id ? String(paymentOperation.id) : null,
        fromWallet: sourcePublicKey,
        toWallet: destinationPublicKey,
        amount,
        assetCode,
        memo,
        status: submitResult.successful === false ? 'failed' : (submitResult.ledger ? 'confirmed' : 'submitted'),
        relatedMessagePublicId: paymentIntent?.relatedMessagePublicId || null,
        confirmedAt
      })
    });

    const auditRelay = await fetchJson(`${microBaseUrl}/audit/relay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...internalServiceHeaders() },
      body: JSON.stringify({
        eventType: 'stellar_payment_submit',
        sender: sourcePublicKey,
        recipient: destinationPublicKey,
        amount,
        assetCode,
        transactionHash: txHash,
        conversationId: paymentIntent?.relatedConversationPublicId || null,
        relatedMessagePublicId: paymentIntent?.relatedMessagePublicId || null,
        relatedTransactionPublicId: transactionRecord.transaction.publicId,
        confirmationState: submitResult.ledger ? 'confirmed' : 'submitted',
        payload: {
          ledger: submitResult.ledger || null,
          envelopeXdr: submitResult.envelope_xdr || null,
          resultXdr: submitResult.result_xdr || null,
          resultMetaXdr: submitResult.result_meta_xdr || null,
          successful: submitResult.successful !== false,
          network: parsed.network
        }
      })
    });

    let confirmedIntent = null;
    if (parsed.paymentIntentPublicId && submitResult.ledger) {
      const confirmedPayload = paymentIntentStatusSchema.parse({ publicId: parsed.paymentIntentPublicId, status: 'confirmed', txHash, confirmedAt });
      const confirmed = await updatePaymentIntentStatus(confirmedPayload.publicId, { status: confirmedPayload.status, txHash: confirmedPayload.txHash, confirmedAt: confirmedPayload.confirmedAt });
      confirmedIntent = confirmed.paymentIntent;
    }

    await printResult('XLM submit payment result', {
      warning: `${parsed.network} local signing only. Secret key is not stored on Micro or Heavy.`,
      ok: true,
      network: parsed.network,
      sourcePublicKey,
      signedTransactionXdr,
      txHash,
      ledger: submitResult.ledger || null,
      status: submitResult.ledger ? 'confirmed' : 'submitted',
      paymentIntentPublicId: parsed.paymentIntentPublicId || null,
      paymentIntentStatus: confirmedIntent?.status || (parsed.paymentIntentPublicId ? 'submitted' : null),
      transactionPublicId: transactionRecord.transaction.publicId,
      auditEventPublicId: auditRelay.auditEvent.publicId,
      horizon: {
        successful: submitResult.successful !== false,
        latestLedger: submitResult.latest_ledger || null
      }
    });
  } catch (error) {
    if (parsed.paymentIntentPublicId) {
      try {
        const failedPayload = paymentIntentStatusSchema.parse({ publicId: parsed.paymentIntentPublicId, status: 'failed', failureReason: error.message });
        await updatePaymentIntentStatus(failedPayload.publicId, { status: failedPayload.status, failureReason: failedPayload.failureReason });
      } catch {}
    }
    throw new Error(`${parsed.network} payment submit failed: ${error.message}`);
  }
});
program.command('xlm-account').description('Inspect a Stellar account through Heavy API').argument('<publicKey>').action(async (publicKey) => {
  const result = await fetchJsonAllowError(`${heavyApiBase}/xlm/account/${encodeURIComponent(publicKey)}`);
  await printResult('XLM account result', result.body);
  if (!result.ok) process.exitCode = 1;
});
program.command('xlm-balance').description('Inspect Stellar balances through Heavy API').argument('<publicKey>').action(async (publicKey) => {
  const result = await fetchJsonAllowError(`${heavyApiBase}/xlm/account/${encodeURIComponent(publicKey)}/balance`);
  await printResult('XLM balance result', result.body);
  if (!result.ok) process.exitCode = 1;
});
program.command('xlm-payments').description('Inspect recent Stellar payments through Heavy API').argument('<publicKey>').option('--limit <limit>', 'payment rows', '20').action(async (publicKey, options) => {
  const result = await fetchJsonAllowError(`${heavyApiBase}/xlm/account/${encodeURIComponent(publicKey)}/payments?limit=${encodeURIComponent(options.limit)}`);
  await printResult('XLM payments result', result.body);
  if (!result.ok) process.exitCode = 1;
});
program.command('xlm-transactions').description('Inspect recent Stellar transactions through Heavy API').argument('<publicKey>').option('--limit <limit>', 'transaction rows', '20').action(async (publicKey, options) => {
  const result = await fetchJsonAllowError(`${heavyApiBase}/xlm/account/${encodeURIComponent(publicKey)}/transactions?limit=${encodeURIComponent(options.limit)}`);
  await printResult('XLM transactions result', result.body);
  if (!result.ok) process.exitCode = 1;
});
program.command('xlm-generate-testnet-wallet').description('Generate a DEV/TESTNET-only Stellar keypair locally').action(async () => {
  const pair = StellarSdk.Keypair.random();
  await printResult('XLM testnet wallet', { warning: 'DEV/TESTNET ONLY. Do not store this secret key on Micro. Do not commit it. Do not use this for production custody.', publicKey: pair.publicKey(), secretKey: pair.secret() });
});
program.command('xlm-fund-testnet').description('Fund a TESTNET Stellar account with Friendbot').argument('<publicKey>').action(async (publicKey) => {
  const response = await fetch(`${testnetFriendbotUrl}?addr=${encodeURIComponent(publicKey)}`);
  const text = await response.text();
  let payload;
  try { payload = JSON.parse(text); } catch { payload = { raw: text }; }
  if (!response.ok) throw new Error(`Friendbot funding failed: ${response.status} ${JSON.stringify(payload)}`);
  await printResult('XLM fund testnet result', { warning: 'TESTNET ONLY. Friendbot does not fund PUBLIC network accounts.', publicKey, friendbot: payload });
});
program.command('tx-list').description('List transactions').option('--limit <limit>', 'max rows', '20').action(async (options) => {
  await printWalletAuthWarningIfNeeded();
  await printResult('Transaction list', await fetchJson(`${microBaseUrl}/transactions?limit=${encodeURIComponent(options.limit)}`, { headers: { ...authHeaders() } }));
});
program.command('tx-get').description('Get transaction').argument('<publicId>').action(async (publicId) => {
  const parsed = txGetSchema.parse({ publicId });
  await printWalletAuthWarningIfNeeded();
  await printResult('Transaction get result', await fetchJson(`${microBaseUrl}/transactions/${encodeURIComponent(parsed.publicId)}`, { headers: { ...authHeaders() } }));
});
program.command('audit-events').description('List audit events').option('--limit <limit>', 'max rows', '20').action(async (options) => {
  await printWalletAuthWarningIfNeeded();
  await printResult('Audit events result', await fetchJson(`${microBaseUrl}/audit/events?limit=${encodeURIComponent(options.limit)}`, { headers: { ...authHeaders() } }));
});
program.command('device-register').description('Register a simulated device').option('--user <userId>', 'user id').option('--label <deviceLabel>', 'device label', `${sender}-device`).option('--type <deviceType>', 'device type', 'phone').option('--platform <platform>', 'platform', 'ios-sim').option('--trust <trustStatus>', DEVICE_TRUST_STATUSES.join(' | '), 'trusted').action(async (options) => {
  const parsed = deviceRegisterSchema.parse({ userId: options.user, deviceLabel: options.label, deviceType: options.type, platform: options.platform, trustStatus: options.trust });
  const localKeys = generateDeviceKeyMaterial();
  const result = await fetchJson(`${microBaseUrl}/device/register`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ ...parsed, publicIdentityKey: localKeys.publicIdentityKey, publicSigningKey: localKeys.publicSigningKey, publicEncryptionKey: localKeys.publicEncryptionKey, keyVersion: 1 }) });
  registerLocalDeviceMaterial(result.device.publicId, localKeys);
  await printResult('Device register result', { ...result, localKeyStorePath: deviceKeyStorePath, localKeyAlgorithm: localKeys.keyAlgorithm });
});
program.command('device-get').description('Get device').argument('<publicId>').action(async (publicId) => await printResult('Device get result', { ok: true, device: await fetchDevice(publicId) }));
program.command('device-list').description('List devices by user').option('--user <userId>', 'user id', sender).action(async (options) => await printResult('Device list result', await fetchJson(`${microBaseUrl}/device/user/${encodeURIComponent(options.user)}`, { headers: { ...authHeaders() } })));
program.command('device-revoke').description('Revoke device').argument('<publicId>').action(async (publicId) => await printResult('Device revoke result', await fetchJson(`${microBaseUrl}/device/${encodeURIComponent(publicId)}/revoke`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({}) })));
program.command('device-rotate-keys-sim').description('Rotate device public keys in simulation').argument('<publicId>').action(async (publicId) => {
  const localKeys = generateDeviceKeyMaterial();
  const result = await fetchJson(`${microBaseUrl}/device/${encodeURIComponent(publicId)}/rotate-keys-sim`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ publicIdentityKey: localKeys.publicIdentityKey, publicSigningKey: localKeys.publicSigningKey, publicEncryptionKey: localKeys.publicEncryptionKey }) });
  registerLocalDeviceMaterial(result.newDevice.publicId, localKeys);
  await printResult('Device rotate result', { ...result, localKeyStorePath: deviceKeyStorePath, localKeyAlgorithm: localKeys.keyAlgorithm });
});
program.command('conversation-create').description('Create a conversation').option('--type <type>', CONVERSATION_TYPES.join(' | '), 'secure_direct').option('--title <title>', 'title').option('--created-by <userId>', 'creator').option('--recipient <userPublicId>', 'recipient for an ordinary direct conversation').action(async (options) => {
  const parsed = conversationCreateSchema.parse({ type: options.type, title: options.title, createdByUserId: options.createdBy || currentSessionUserId() || sender, recipientUserPublicId: options.recipient });
  await printResult('Conversation create result', await fetchJson(`${microBaseUrl}/conversation/create`, { method: 'POST', headers: { 'content-type': 'application/json', ...internalServiceHeaders(), ...authHeaders() }, body: JSON.stringify(parsed) }));
});
program.command('conversation-get').description('Get conversation UX metadata for an accessible conversation').argument('<publicId>').action(async (publicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = conversationPublicIdSchema.parse({ publicId });
  await printResult('Conversation get result', { ok: true, conversation: summarizeConversation(await fetchConversation(parsed.publicId)) });
});
program.command('conversations').description('List accessible conversations with chat-list UX metadata').option('--include-archived', 'include archived conversations', false).option('--type <type>', 'direct | group | all', 'all').action(async (options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = conversationListSchema.parse({ includeArchived: Boolean(options.includeArchived), type: options.type });
  const conversations = await fetchConversations(parsed);
  await printResult('Conversations result', { ok: true, filters: parsed, conversations: conversations.map(summarizeConversation) });
});
program.command('search-conversations').description('Search accessible conversations by title, participants, group metadata, and pinned/archived state').option('--q <term>').option('--participant <term>').option('--group <term>').option('--type <type>', 'direct | group | all', 'all').option('--archived', 'only archived conversations').option('--not-archived', 'only non-archived conversations').option('--pinned', 'only pinned conversations').option('--not-pinned', 'only non-pinned conversations').option('--limit <n>', 'result limit', '50').action(async (options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = searchConversationsCliSchema.parse({ q: options.q, participant: options.participant, group: options.group, type: options.type, archived: options.archived ? true : (options.notArchived ? false : undefined), pinned: options.pinned ? true : (options.notPinned ? false : undefined), limit: options.limit });
  const result = await searchConversations(parsed);
  await printResult('Conversation search result', { ...result, conversations: (result.conversations || []).map(summarizeConversation) });
});
program.command('conversation-list').description('Legacy conversation list by user id').option('--user <userId>', 'user id').action(async (options) => await printResult('Conversation list result', await fetchJson(`${microBaseUrl}/conversation/user/${encodeURIComponent(options.user || currentSessionUserId() || sender)}`, { headers: { ...internalServiceHeaders(), ...authHeaders() } })));
program.command('search-messages').description('Search accessible messages without indexing secure plaintext').option('--q <term>').option('--conversation <conversationPublicId>').option('--group <groupPublicId>').option('--sender <userPublicId>').option('--recipient <userPublicId>').option('--tx-hash <txHash>').option('--payment-intent <publicId>').option('--secure', 'only secure messages').option('--plain', 'only non-secure messages').option('--has-attachments', 'only messages with attachments').option('--no-attachments', 'only messages without attachments').option('--date-from <iso>').option('--date-to <iso>').option('--limit <n>', 'result limit', '50').action(async (options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = searchMessagesCliSchema.parse({ q: options.q, conversationPublicId: options.conversation, groupPublicId: options.group, senderUserPublicId: options.sender, recipientUserPublicId: options.recipient, txHash: options.txHash, paymentIntentPublicId: options.paymentIntent, secure: options.secure ? true : (options.plain ? false : undefined), hasAttachments: options.hasAttachments ? true : (options.noAttachments ? false : undefined), dateFrom: options.dateFrom, dateTo: options.dateTo, limit: options.limit });
  await printResult('Message search result', await searchMessages(parsed));
});
program.command('attachment-add-metadata').description('Attach metadata-only media/file information to an existing message').argument('<messagePublicId>').requiredOption('--type <type>', ATTACHMENT_TYPES.join(' | ')).requiredOption('--file-name <fileName>').requiredOption('--mime-type <mimeType>').requiredOption('--size <bytes>').option('--storage-status <status>', 'metadata_only | pending_upload | uploaded | failed | deleted', 'metadata_only').option('--encryption-mode <mode>', 'none | secure_envelope_future', 'none').action(async (messagePublicId, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = attachmentMetadataCliSchema.parse({ messagePublicId, attachmentType: options.type, fileName: options.fileName, mimeType: options.mimeType, fileSizeBytes: options.size, storageStatus: options.storageStatus, encryptionMode: options.encryptionMode });
  await printResult('Attachment metadata add result', await addAttachmentMetadata(parsed));
});
program.command('message-attachments').description('List metadata-only attachments for a message').argument('<messagePublicId>').action(async (messagePublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = messageAttachmentListSchema.parse({ messagePublicId });
  await printResult('Message attachments result', await fetchMessageAttachments(parsed.messagePublicId));
});
program.command('conversation-attachments').description('List metadata-only attachments for a conversation').argument('<conversationPublicId>').option('--type <type>', ATTACHMENT_TYPES.join(' | ')).option('--limit <n>', 'result limit', '100').action(async (conversationPublicId, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = conversationAttachmentListSchema.parse({ conversationPublicId, type: options.type, limit: options.limit });
  await printResult('Conversation attachments result', await fetchConversationAttachments(parsed.conversationPublicId, { type: parsed.type, limit: parsed.limit }));
});
program.command('search-attachments').description('Search accessible attachment metadata by filename, MIME type, type, or date').option('--q <term>').option('--conversation <conversationPublicId>').option('--group <groupPublicId>').option('--message <messagePublicId>').option('--type <attachmentType>', ATTACHMENT_TYPES.join(' | ')).option('--mime-type <mimeType>').option('--file-name <fileName>').option('--date-from <iso>').option('--date-to <iso>').option('--limit <n>', 'result limit', '50').action(async (options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = searchAttachmentsCliSchema.parse({ q: options.q, conversationPublicId: options.conversation, groupPublicId: options.group, messagePublicId: options.message, attachmentType: options.type, mimeType: options.mimeType, fileName: options.fileName, dateFrom: options.dateFrom, dateTo: options.dateTo, limit: options.limit });
  await printResult('Attachment search result', await searchAttachments(parsed));
});
program.command('attachment-get').description('Get metadata-only detail for an attachment').argument('<attachmentPublicId>').action(async (attachmentPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = attachmentIdSchema.parse({ attachmentPublicId });
  await printResult('Attachment get result', await fetchAttachment(parsed.attachmentPublicId));
});
program.command('attachment-state').description('Advance attachment lifecycle metadata state').argument('<attachmentPublicId>').requiredOption('--status <status>', ATTACHMENT_STORAGE_STATUSES.join(' | ')).option('--failure-reason <reason>').option('--storage-ref <storageRef>').option('--thumbnail-ref <thumbnailRef>').action(async (attachmentPublicId, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = attachmentStateCliSchema.parse({ attachmentPublicId, storageStatus: options.status, failureReason: options.failureReason, storageRef: options.storageRef, thumbnailRef: options.thumbnailRef });
  await printResult('Attachment state result', await updateAttachmentState(parsed));
});
program.command('attachment-state-history').description('List metadata-only attachment lifecycle events').argument('<attachmentPublicId>').action(async (attachmentPublicId) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = attachmentIdSchema.parse({ attachmentPublicId });
  await printResult('Attachment state history result', await fetchAttachmentStateHistory(parsed.attachmentPublicId));
});
program.command('conversation-read').description('Mark a conversation read for the current user').argument('<publicId>').option('--message <lastReadMessagePublicId>').action(async (publicId, options) => {
  if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
  const parsed = conversationReadSchema.parse({ publicId, lastReadMessagePublicId: options.message });
  const result = await mutateConversationState(parsed.publicId, 'read', parsed.lastReadMessagePublicId ? { lastReadMessagePublicId: parsed.lastReadMessagePublicId } : {});
  await printResult('Conversation read result', { ok: true, conversation: summarizeConversation(result.conversation) });
});
for (const action of ['pin', 'unpin', 'mute', 'unmute', 'archive', 'unarchive']) {
  program.command(`conversation-${action}`).description(`${action[0].toUpperCase()}${action.slice(1)} a conversation for the current user`).argument('<publicId>').action(async (publicId) => {
    if (!currentSessionUserId()) throw new Error(`No stored JWT session found at ${sessionFilePath}`);
    const parsed = conversationPublicIdSchema.parse({ publicId });
    const result = await mutateConversationState(parsed.publicId, action);
    await printResult(`Conversation ${action} result`, { ok: true, conversation: summarizeConversation(result.conversation) });
  });
}
program.command('conversation-member-add').description('Add member/device to conversation').argument('<conversationPublicId>').option('--user <userId>', 'user id', sender).requiredOption('--device <devicePublicId>', 'device public id').option('--role <role>', MEMBER_ROLES.join(' | '), 'member').action(async (conversationPublicId, options) => {
  const parsed = conversationMemberSchema.parse({ conversationPublicId, userId: options.user, devicePublicId: options.device, role: options.role });
  await printResult('Conversation member add result', await fetchJson(`${microBaseUrl}/conversation/${encodeURIComponent(parsed.conversationPublicId)}/member/add`, { method: 'POST', headers: { 'content-type': 'application/json', ...internalServiceHeaders(), ...authHeaders() }, body: JSON.stringify({ userId: parsed.userId, devicePublicId: parsed.devicePublicId, role: parsed.role }) }));
});
program.command('conversation-member-remove').description('Remove member/device from conversation').argument('<conversationPublicId>').option('--user <userId>', 'user id', sender).requiredOption('--device <devicePublicId>', 'device public id').action(async (conversationPublicId, options) => {
  await printResult('Conversation member remove result', await fetchJson(`${microBaseUrl}/conversation/${encodeURIComponent(conversationPublicId)}/member/remove`, { method: 'POST', headers: { 'content-type': 'application/json', ...internalServiceHeaders(), ...authHeaders() }, body: JSON.stringify({ userId: options.user, devicePublicId: options.device }) }));
});
program.command('secure-session-create').description('Create a legacy-compatible secure session metadata record').requiredOption('--conversation <conversationPublicId>', 'conversation public id').option('--sender <senderUserId>', 'sender user id', sender).option('--recipient <recipientUserId>', 'recipient user id', recipient).requiredOption('--sender-device <senderDevicePublicId>', 'sender device public id').requiredOption('--recipient-device <recipientDevicePublicId>', 'recipient device public id').option('--session-mode <sessionMode>', SESSION_MODES.join(' | '), 'glowtalk_secure').option('--algorithm-suite <algorithmSuite>', ALGORITHM_SUITES.join(' | '), 'AES-256-GCM-HKDF-SHA256').option('--key-agreement-mode <keyAgreementMode>', KEY_AGREEMENT_MODES.join(' | '), 'dev_shared_secret_sim').option('--rotation-interval-hours <hours>').option('--rotation-message-limit <count>').option('--expires-hours <hours>', 'expiry in hours', '24').action(async (options) => {
  const parsed = secureSessionCreateSchema.parse({ conversationPublicId: options.conversation, senderUserId: options.sender, recipientUserId: options.recipient, senderDevicePublicId: options.senderDevice, recipientDevicePublicId: options.recipientDevice, sessionMode: options.sessionMode, algorithmSuite: options.algorithmSuite, keyAgreementMode: options.keyAgreementMode, rotationIntervalHours: options.rotationIntervalHours, rotationMessageLimit: options.rotationMessageLimit, expiresHours: options.expiresHours });
  await printResult('Secure session create result', await fetchJson(`${microBaseUrl}/secure-session/create`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ ...parsed, expiresAt: futureIso(parsed.expiresHours) }) }));
});
program.command('secure-session-establish').description('Establish a device-derived secure session and derive local secret material').requiredOption('--conversation <conversationPublicId>', 'conversation public id').option('--sender <senderUserId>', 'sender user id', sender).option('--recipient <recipientUserId>', 'recipient user id', recipient).requiredOption('--sender-device <senderDevicePublicId>', 'sender device public id').requiredOption('--recipient-device <recipientDevicePublicId>', 'recipient device public id').option('--session-mode <sessionMode>', SESSION_MODES.join(' | '), 'glowtalk_secure').option('--algorithm-suite <algorithmSuite>', ALGORITHM_SUITES.join(' | '), 'AES-256-GCM-HKDF-SHA256').option('--rotation-interval-hours <hours>', 'rotation interval in hours', '24').option('--rotation-message-limit <count>', 'rotate after this many secure send/decrypt events').option('--expires-hours <hours>', 'expiry in hours', '24').action(async (options) => {
  const parsed = secureSessionEstablishSchema.parse({ conversationPublicId: options.conversation, senderUserId: options.sender, recipientUserId: options.recipient, senderDevicePublicId: options.senderDevice, recipientDevicePublicId: options.recipientDevice, sessionMode: options.sessionMode, algorithmSuite: options.algorithmSuite, rotationIntervalHours: options.rotationIntervalHours, rotationMessageLimit: options.rotationMessageLimit, expiresHours: options.expiresHours });
  if (currentSessionUserId() !== parsed.senderUserId) throw new Error(`Secure session establishment requires the active auth user to be sender ${parsed.senderUserId}`);
  if (currentSessionDevicePublicId() !== parsed.senderDevicePublicId) throw new Error(`Secure session establishment requires auth-login --device ${parsed.senderDevicePublicId}`);
  const result = await fetchJson(`${microBaseUrl}/secure-session/establish`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ ...parsed, expiresAt: futureIso(parsed.expiresHours), establishedByDevicePublicId: parsed.senderDevicePublicId, establishmentMethod: 'device_x25519_hkdf_v1' }) });
  const negotiatedSessionSecret = await deriveDeviceBoundSessionSecret(result.secureSession, 'sender');
  await printResult('Secure session establishment result', { ...result, secureSessionPublicId: result.secureSession.publicId, negotiatedSessionSecret, negotiatedSessionSecretFingerprint: fingerprintSecret(negotiatedSessionSecret), localDevicePublicId: currentSessionDevicePublicId(), localRole: 'sender', warning: 'Local-only device-derived session secret material. Micro never receives this plaintext secret.' });
});
program.command('secure-session-derive').description('Derive local device-bound secure-session secret material for an existing session').argument('<publicId>').action(async (publicId) => {
  const secureSession = await fetchSecureSession(publicId);
  assertUsableSecureSessionForSend(secureSession, 'derive');
  if (!isDeviceDerivedKeyAgreementMode(secureSession.keyAgreementMode)) throw new Error(`Secure session ${publicId} is not device-derived`);
  const negotiatedSessionSecret = await deriveDeviceBoundSessionSecret(secureSession);
  await printResult('Secure session derived secret result', { ok: true, secureSessionPublicId: secureSession.publicId, negotiatedSessionSecret, negotiatedSessionSecretFingerprint: fingerprintSecret(negotiatedSessionSecret), localDevicePublicId: currentSessionDevicePublicId(), secureSession, warning: 'Local-only device-derived session secret material. Micro never receives this plaintext secret.' });
});
program.command('secure-session-get').description('Get secure session').argument('<publicId>').action(async (publicId) => await printResult('Secure session get result', { ok: true, secureSession: await fetchSecureSession(publicId) }));
program.command('secure-session-list').description('List secure sessions for a conversation').requiredOption('--conversation <conversationPublicId>', 'conversation public id').action(async (options) => await printResult('Secure session list result', await fetchJson(`${microBaseUrl}/secure-session/conversation/${encodeURIComponent(options.conversation)}`, { headers: { ...authHeaders() } })));
program.command('secure-session-revoke').description('Revoke secure session').argument('<publicId>').option('--reason <reason>', 'reason', 'manual revoke').action(async (publicId, options) => await printResult('Secure session revoke result', await fetchJson(`${microBaseUrl}/secure-session/${encodeURIComponent(publicId)}/revoke`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ revokedReason: options.reason }) })));
program.command('secure-session-rotate').description('Rotate a secure session and derive new local secret material when device-derived').argument('<publicId>').requiredOption('--reason <reason>', 'rotation reason').option('--rotation-type <type>', 'manual | security_event | device_change | message_count | time_based', 'manual').option('--sender-device <senderDevicePublicId>').option('--recipient-device <recipientDevicePublicId>').option('--rotation-interval-hours <hours>').option('--rotation-message-limit <count>').option('--expires-hours <hours>', 'expiry in hours', '24').action(async (publicId, options) => {
  const parsed = secureSessionRotateSchema.parse({ publicId, senderDevicePublicId: options.senderDevice, recipientDevicePublicId: options.recipientDevice, rotationReason: options.reason, rotationType: options.rotationType, rotationIntervalHours: options.rotationIntervalHours, rotationMessageLimit: options.rotationMessageLimit, expiresHours: options.expiresHours });
  const result = await fetchJson(`${microBaseUrl}/secure-session/${encodeURIComponent(parsed.publicId)}/rotate`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ senderDevicePublicId: parsed.senderDevicePublicId, recipientDevicePublicId: parsed.recipientDevicePublicId, rotationReason: parsed.rotationReason, rotationType: parsed.rotationType, rotationIntervalHours: parsed.rotationIntervalHours, rotationMessageLimit: parsed.rotationMessageLimit, expiresAt: futureIso(parsed.expiresHours) }) });
  const payload = { ...result };
  if (isDeviceDerivedKeyAgreementMode(result.newSession.keyAgreementMode)) {
    payload.negotiatedSessionSecret = await deriveDeviceBoundSessionSecret(result.newSession);
    payload.negotiatedSessionSecretFingerprint = fingerprintSecret(payload.negotiatedSessionSecret);
  }
  await printResult('Secure session rotate result', payload);
});
program.command('secure-session-rotate-sim').description('Rotate secure session in simulation').argument('<publicId>').option('--expires-hours <hours>', 'expiry in hours', '24').action(async (publicId, options) => await printResult('Secure session rotate result', await fetchJson(`${microBaseUrl}/secure-session/${encodeURIComponent(publicId)}/rotate-sim`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ expiresAt: futureIso(Number(options.expiresHours || 24)), revokedReason: 'rotated' }) })));
async function runPaymentSimulation(amount, relatedMessagePublicId) {
  const fromWalletData = await fetchJson(`${microBaseUrl}/wallet/${encodeURIComponent(sender)}`, { headers: { ...authHeaders() } });
  const toWalletData = await fetchJson(`${microBaseUrl}/wallet/${encodeURIComponent(recipient)}`, { headers: { ...authHeaders() } });
  const parsed = paymentSimSchema.parse({ amount, fromWallet: fromWalletData.wallet.stellarPublicKey, toWallet: toWalletData.wallet.stellarPublicKey, memo: 'client-cli simulated payment', relatedMessagePublicId });
  return fetchJson(`${heavyWatcherBase}/simulate/payment`, { method: 'POST', headers: { 'content-type': 'application/json', ...internalServiceHeaders() }, body: JSON.stringify(parsed) });
}
program.command('payment-sim').description('Simulate payment').option('--amount <amount>', 'amount', '1.0000000').option('--related-message <publicId>').action(async (options) => await printResult('Payment simulation result', await runPaymentSimulation(options.amount, options.relatedMessage)));
program.command('secure-send-sim').description('Simulate blockchain-anchored secure message').argument('<plaintext...>').option('--session-mode <mode>', MESSAGE_SESSION_MODES.join(' | '), 'standard-session-simulated').option('--anchor-type <type>', 'anchor type', 'micro-payment-anchor-wallet').option('--tx-hash <txHash>').option('--secure-session <publicId>').option('--binding-mode <mode>', SECURE_BINDING_MODES.join(' | ')).option('--payment-intent <publicId>').option('--transaction-public-id <publicId>').option('--ttl-mode <mode>', SECURE_MESSAGE_TTL_MODES.join(' | '), '24h').option('--session-secret <secret>', 'dev-only shared secret', defaultSimulatedSessionSecret).action(async (plaintextParts, options) => {
  let sessionMode = options.sessionMode;
  let algorithmSuite = 'AES-256-GCM-HKDF-SHA256';
  let keyAgreementMode = 'dev_shared_secret_sim';
  let secureSession = null;
  let resolvedSessionSecret = options.sessionSecret || defaultSimulatedSessionSecret;
  if (options.secureSession) {
    secureSession = await fetchSecureSession(options.secureSession);
    assertUsableSecureSessionForSend(secureSession, 'send');
    const senderDevice = await fetchDevice(secureSession.senderDevicePublicId);
    if (senderDevice.trustStatus !== 'trusted') throw new Error('Secure send blocked: sender linked device is not trusted');
    sessionMode = mapSessionModeToMessageMode(secureSession.sessionMode);
    algorithmSuite = secureSession.algorithmSuite;
    keyAgreementMode = secureSession.keyAgreementMode;
    if (isDeviceDerivedKeyAgreementMode(keyAgreementMode)) {
      resolvedSessionSecret = await deriveDeviceBoundSessionSecret(secureSession, 'sender');
    }
  }
  const parsed = secureSendSchema.parse({ plaintext: plaintextParts.join(' '), sessionMode, anchorType: options.anchorType, txHash: options.txHash, secureSessionPublicId: options.secureSession, sessionSecret: resolvedSessionSecret, bindingMode: options.bindingMode, paymentIntentPublicId: options.paymentIntent, transactionPublicId: options.transactionPublicId, ttlMode: options.ttlMode });
  if (!parsed.sessionSecret) throw new Error('Secure send blocked: no session secret available');
  if (parsed.bindingMode === 'hkdf_tx_hash_v1') {
    if (!secureSession) throw new Error('Secure send blocked: hkdf_tx_hash_v1 requires --secure-session so the binding context is deterministic');
    if (!parsed.txHash) throw new Error('Secure send blocked: hkdf_tx_hash_v1 requires --tx-hash');
  }
  const messagePublicId = parsed.bindingMode ? crypto.randomUUID() : null;
  const binding = parsed.bindingMode ? buildSecureBindingContext({
    bindingMode: parsed.bindingMode,
    txHash: parsed.txHash,
    conversationPublicId: secureSession.conversationPublicId,
    messagePublicId,
    paymentIntentPublicId: parsed.paymentIntentPublicId,
    transactionPublicId: parsed.transactionPublicId,
    senderUserPublicId: secureSession.senderUserId,
    recipientUserPublicId: secureSession.recipientUserId,
    secureSessionPublicId: secureSession.publicId,
    sessionVersion: secureSession.sessionVersion,
    algorithmSuite,
    keyAgreementMode,
    anchorType: parsed.anchorType
  }) : null;
  const envelope = deriveSecureEnvelope({ plaintext: parsed.plaintext, sessionMode: parsed.sessionMode, anchorType: parsed.anchorType, txHash: parsed.txHash, sessionSecret: parsed.sessionSecret, algorithmSuite, bindingMode: parsed.bindingMode, bindingContextHash: binding?.hash || null, secureBindingVersion: binding ? SECURE_BINDING_VERSION : null });
  const metadata = {
    source: 'client-cli',
    warning: 'GlowTalk Secure is blockchain-anchored encryption, not encryption by public tx hash alone.',
    sessionSecretFingerprint: envelope.sessionSecretFingerprint,
    simulationOnly: true,
    ...(binding ? {
      message_public_id: messagePublicId,
      payment_intent_public_id: parsed.paymentIntentPublicId || null,
      transaction_public_id: parsed.transactionPublicId || null,
      secure_binding_version: SECURE_BINDING_VERSION,
      binding_mode: parsed.bindingMode,
      binding_context_hash: binding.hash
    } : {})
  };
  const result = await fetchJson(`${microBaseUrl}/secure-message/simulate`, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ messagePublicId, conversationId: secureSession?.conversationPublicId || conversationId, conversationPublicId: secureSession?.conversationPublicId || null, sender: secureSession?.senderUserId || sender, senderDevicePublicId: secureSession?.senderDevicePublicId || null, recipient: secureSession?.recipientUserId || recipient, recipientDevicePublicId: secureSession?.recipientDevicePublicId || null, ciphertext: envelope.ciphertext, txHash: envelope.txHash, messageSalt: envelope.messageSalt, nonce: envelope.nonce, authTag: envelope.authTag, algorithm: envelope.algorithm, secureMode: envelope.secureMode, secureSessionPublicId: parsed.secureSessionPublicId, sessionMode: envelope.sessionMode, algorithmSuite, keyAgreementMode, anchorType: envelope.anchorType, ttlMode: parsed.ttlMode, metadata }) });
  await printResult('Secure send simulation result', { ...result, localSimulation: { secureSessionPublicId: parsed.secureSessionPublicId || null, messagePublicId, txHash: envelope.txHash, sessionMode: envelope.sessionMode, algorithmSuite, keyAgreementMode, anchorType: envelope.anchorType, bindingMode: parsed.bindingMode || null, secureBindingVersion: binding ? SECURE_BINDING_VERSION : null, bindingContextHash: binding?.hash || null, paymentIntentPublicId: parsed.paymentIntentPublicId || null, transactionPublicId: parsed.transactionPublicId || null, ttlMode: parsed.ttlMode, sessionSecretFingerprint: envelope.sessionSecretFingerprint, derivedFromDeviceKeys: isDeviceDerivedKeyAgreementMode(keyAgreementMode), localDevicePublicId: isDeviceDerivedKeyAgreementMode(keyAgreementMode) ? currentSessionDevicePublicId() : null, warning: isDeviceDerivedKeyAgreementMode(keyAgreementMode) ? 'Simulation only: per-message keys were derived from local device key agreement and never stored on Micro.' : 'Simulation only: this shared secret comes from a CLI/dev path. Production secrets must come from device/session key agreement.' }, secureSession });
});
program.command('secure-decrypt-sim').description('Fetch and decrypt secure envelope locally').argument('<messagePublicId>').option('--session-secret <secret>', 'dev-only shared secret', defaultSimulatedSessionSecret).option('--tx-hash <txHash>').option('--payment-intent <publicId>').option('--transaction-public-id <publicId>').option('--session-override <publicId>', 'force derivation/validation against another secure session for regression testing').option('--require-unlock-fee', 'require an existing simulated/paid unlock fee event before decrypting').action(async (messagePublicId, options) => {
  const parsed = secureDecryptSchema.parse({ publicId: messagePublicId, sessionSecret: options.sessionSecret || defaultSimulatedSessionSecret, txHash: options.txHash, paymentIntentPublicId: options.paymentIntent, transactionPublicId: options.transactionPublicId, sessionOverridePublicId: options.sessionOverride });
  const envelope = await fetchSecureMessage(parsed.publicId);
  if (envelope.lifecycleStatus === 'expired') throw new Error('Secure decrypt blocked: message expired');
  if (envelope.lifecycleStatus === 'deleted_after_decrypt') throw new Error('Secure decrypt blocked: message was deleted after decrypt');
  if (envelope.lifecycleStatus && envelope.lifecycleStatus !== 'active') throw new Error(`Secure decrypt blocked: message unavailable (${envelope.deletionReason || envelope.lifecycleStatus})`);
  let secureSession = null;
  let resolvedSessionSecret = parsed.sessionSecret;
  if (envelope.secureSessionPublicId || parsed.sessionOverridePublicId) {
    secureSession = await fetchSecureSession(parsed.sessionOverridePublicId || envelope.secureSessionPublicId);
    assertUsableSecureSessionForDecrypt(secureSession, 'decrypt');
    if (parsed.sessionOverridePublicId && secureSession.effectiveStatus === 'rotated' && secureSession.publicId !== envelope.secureSessionPublicId) {
      throw new Error(`Secure decrypt blocked: session ${secureSession.publicId} is rotated`);
    }
    if (secureSession.sessionVersion !== envelope.sessionVersion) throw new Error(`Secure decrypt blocked: session version mismatch (message=${envelope.sessionVersion}, session=${secureSession.sessionVersion})`);
    if (mapSessionModeToMessageMode(secureSession.sessionMode) !== envelope.sessionMode) throw new Error(`Secure decrypt blocked: sessionMode mismatch (message=${envelope.sessionMode}, session=${secureSession.sessionMode})`);
    if (secureSession.algorithmSuite !== envelope.algorithmSuite) throw new Error(`Secure decrypt blocked: algorithmSuite mismatch (message=${envelope.algorithmSuite}, session=${secureSession.algorithmSuite})`);
    if (secureSession.keyAgreementMode !== envelope.keyAgreementMode) throw new Error(`Secure decrypt blocked: keyAgreementMode mismatch (message=${envelope.keyAgreementMode}, session=${secureSession.keyAgreementMode})`);
    if (isDeviceDerivedKeyAgreementMode(secureSession.keyAgreementMode)) {
      resolvedSessionSecret = await deriveDeviceBoundSessionSecret(secureSession, 'recipient');
    }
  }
  if (options.requireUnlockFee) {
    const feeEvents = await fetchSecureMessageFees(parsed.publicId);
    const unlockFee = feeEvents.find((event) => event.feeType === 'secure_unlock_fee' && ['simulated', 'pending', 'paid', 'waived'].includes(event.status));
    if (!unlockFee) throw new Error('Secure decrypt blocked: simulated unlock fee required but no qualifying secure_unlock_fee event exists');
  }
  const bindingMetadata = readSecureBindingMetadata(envelope.metadata || {});
  const binding = bindingMetadata.bindingMode ? buildSecureBindingContext({
    bindingMode: bindingMetadata.bindingMode,
    txHash: parsed.txHash || envelope.txHash,
    conversationPublicId: envelope.conversationPublicId,
    messagePublicId: bindingMetadata.messagePublicId || envelope.publicId,
    paymentIntentPublicId: parsed.paymentIntentPublicId !== undefined ? parsed.paymentIntentPublicId : bindingMetadata.paymentIntentPublicId,
    transactionPublicId: parsed.transactionPublicId !== undefined ? parsed.transactionPublicId : bindingMetadata.transactionPublicId,
    senderUserPublicId: envelope.sender,
    recipientUserPublicId: envelope.recipient,
    secureSessionPublicId: envelope.secureSessionPublicId,
    sessionVersion: envelope.sessionVersion,
    algorithmSuite: envelope.algorithmSuite || 'AES-256-GCM-HKDF-SHA256',
    keyAgreementMode: envelope.keyAgreementMode || 'dev_shared_secret_sim',
    anchorType: envelope.anchorType
  }) : null;
  try {
    const plaintext = decryptSecureEnvelope({ ciphertext: envelope.ciphertext, txHash: parsed.txHash || envelope.txHash, messageSalt: envelope.messageSalt, nonce: envelope.nonce, authTag: envelope.authTag, sessionMode: envelope.sessionMode, sessionSecret: resolvedSessionSecret, algorithmSuite: envelope.algorithmSuite || 'AES-256-GCM-HKDF-SHA256', bindingMode: bindingMetadata.bindingMode, bindingContextHash: binding?.hash || bindingMetadata.bindingContextHash || null, secureBindingVersion: bindingMetadata.secureBindingVersion || null });
    const ack = await acknowledgeSecureDecrypt(parsed.publicId);
    await printResult('Secure decrypt simulation result', { ok: true, publicId: envelope.publicId, secureSessionPublicId: envelope.secureSessionPublicId || null, secureMode: envelope.secureMode, sessionMode: envelope.sessionMode, sessionVersion: envelope.sessionVersion || null, algorithmSuite: envelope.algorithmSuite || 'AES-256-GCM-HKDF-SHA256', keyAgreementMode: envelope.keyAgreementMode || 'dev_shared_secret_sim', anchorType: envelope.anchorType, bindingMode: bindingMetadata.bindingMode, secureBindingVersion: bindingMetadata.secureBindingVersion, bindingContextHash: binding?.hash || bindingMetadata.bindingContextHash || null, expectedTxHash: parsed.txHash || envelope.txHash, expectedPaymentIntentPublicId: parsed.paymentIntentPublicId !== undefined ? parsed.paymentIntentPublicId : bindingMetadata.paymentIntentPublicId, expectedTransactionPublicId: parsed.transactionPublicId !== undefined ? parsed.transactionPublicId : bindingMetadata.transactionPublicId, sessionOverridePublicId: parsed.sessionOverridePublicId || null, derivedFromDeviceKeys: Boolean(secureSession && isDeviceDerivedKeyAgreementMode(secureSession.keyAgreementMode)), localDevicePublicId: secureSession && isDeviceDerivedKeyAgreementMode(secureSession.keyAgreementMode) ? currentSessionDevicePublicId() : null, plaintext, secureSession, requireUnlockFee: Boolean(options.requireUnlockFee), ttlMode: envelope.ttlMode || null, expiresAt: envelope.expiresAt || null, decryptedAt: ack?.secureMessage?.decryptedAt || envelope.decryptedAt || null, deletedAt: ack?.secureMessage?.deletedAt || envelope.deletedAt || null, deletionReason: ack?.secureMessage?.deletionReason || envelope.deletionReason || null, lifecycleStatus: ack?.secureMessage?.lifecycleStatus || envelope.lifecycleStatus || 'active', warning: 'Simulation only: successful decrypt proves the envelope/key-derivation design path, not full production E2EE completeness.' });
  } catch (error) {
    if (String(error.message).startsWith('Secure decrypt blocked:')) throw error;
    throw new Error(`Secure decrypt failed: AES-256-GCM authentication check failed. No plaintext released. (${error.message})`);
  }
});
program.command('audit-test').description('Backward-compatible alias for payment-sim').option('--amount <amount>', 'amount', '1.0000000').action(async (options) => await printResult('Audit test result', await runPaymentSimulation(options.amount, undefined)));
program.parseAsync(process.argv).catch(async (error) => { const chalk = await getChalk(); console.error(chalk.red(error.message)); process.exitCode = 1; });
