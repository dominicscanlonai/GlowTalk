'use strict';

const { randomBytes } = require('node:crypto');
const { withIsolatedMicro } = require('./isolation.cjs');

const secret = () => randomBytes(24).toString('base64url');
const account = (name) => ({ username: `wave002_${name}`, email: `wave002_${name}@example.invalid`,
  displayName: `Synthetic ${name}`, password: secret() });
const uuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const token = (value) => typeof value === 'string' && value.length > 20;
const authResponse = (data, account, publicId = data.user?.publicId) => uuid(publicId) &&
  data.user?.publicId === publicId && data.user.username === account.username &&
  token(data.accessToken) && token(data.refreshToken) && !('password' in data.user) && !('passwordHash' in data.user) &&
  (!data.authSession || (!('refreshTokenHash' in data.authSession) && !('refresh_token_hash' in data.authSession)));
const healthy = (data) => data.service === 'glowtalk-micro' && data.node === 'micro' &&
  data.db?.connected === true && data.db.tableCount > 0 && data.security?.jwtConfigured === true &&
  data.security.internalServiceTokenConfigured === false && data.security.devAuthFallbackEnabled === false &&
  data.paymentNetworkAlignment?.platformTreasuryWalletConfigured === false;
const missingAuth = (data) => data.error === 'Authentication required';
const hasId = (list, field, id) => Array.isArray(list) && list.some((item) => item[field] === id);

function makePlan() {
  const steps = [];
  let request;
  let a, b, c, session, contactRequest, group, invite, message, reply, attachment;
  let hiddenInboxMessage, visibleInboxMessage, direct, directMessage;
  const alice = account('alice'), bob = account('bob'), casey = account('casey');
  const groupName = 'Synthetic group';
  const originalBody = 'Synthetic group message';
  const editedBody = 'Edited synthetic group message';
  const replyBody = 'Synthetic reply';
  const file = { attachmentType: 'document', fileName: 'synthetic.txt', mimeType: 'text/plain', fileSizeBytes: 32 };
  const matchesFile = (item) => item && item.attachmentType === file.attachmentType &&
    item.fileName === file.fileName && item.mimeType === file.mimeType && item.fileSizeBytes === file.fileSizeBytes;
  const login = (account) => ({ emailOrUsername: account.username, password: account.password });
  const get = (path, session) => request('GET', path, { token: session?.accessToken });
  const post = (path, body, session) => request('POST', path, { token: session?.accessToken, body });
  const check = (id, expected, call, verify, save) => steps.push({ id, expected, call, verify, save });

  check('initial-micro-health', 200, () => get('/health'), healthy);
  check('missing-auth-me', 401, () => get('/auth/me'), missingAuth);
  check('missing-auth-contacts', 401, () => get('/contacts'), missingAuth);
  check('missing-auth-groups', 401, () => get('/groups/mine'), missingAuth);
  check('missing-auth-conversations', 401, () => get('/conversations'), missingAuth);
  check('invalid-access-token', 401, () => get('/auth/me', { accessToken: secret() }),
    (d) => d.error === 'Invalid or expired access token');
  check('register-invalid-form', 400, () => post('/auth/register', { email: 'not-an-email' }),
    (d) => d.error === 'Invalid auth register payload');
  check('register-first-user', 201, () => post('/auth/register', alice),
    (d) => authResponse(d, alice), (d) => { a = d; });
  check('register-duplicate-email', 409, () => post('/auth/register', { ...bob, email: alice.email }),
    (d) => d.error === 'Email already registered');
  check('register-duplicate-username', 409, () => post('/auth/register', { ...bob, username: alice.username }),
    (d) => d.error === 'Username already registered');
  check('register-second-user', 201, () => post('/auth/register', bob),
    (d) => authResponse(d, bob) && d.user.publicId !== a.user.publicId, (d) => { b = d; });
  check('register-third-user', 201, () => post('/auth/register', casey),
    (d) => authResponse(d, casey) && ![a.user.publicId, b.user.publicId].includes(d.user.publicId), (d) => { c = d; });
  check('login-wrong-password', 401, () => post('/auth/login', { ...login(alice), password: secret() }),
    (d) => d.error === 'Invalid credentials');
  check('login-valid', 200, () => post('/auth/login', login(alice)),
    (d) => authResponse(d, alice, a.user.publicId), (d) => { session = d; });
  check('refresh-invalid-token', 401, () => post('/auth/refresh', { refreshToken: secret() }),
    (d) => d.error === 'Refresh session not found');
  check('refresh-valid', 200, () => post('/auth/refresh', { refreshToken: session.refreshToken }),
    (d) => authResponse(d, alice, a.user.publicId), (d) => { a = d; });
  check('authenticated-identity', 200, () => get('/auth/me', a),
    (d) => d.user?.publicId === a.user.publicId && d.user.username === alice.username);
  check('profile-update-own', 200, () => post('/profile/update', { bio: 'Synthetic bio' }, a),
    (d) => d.profile?.userPublicId === a.user.publicId && d.profile.bio === 'Synthetic bio');
  check('contacts-start-empty', 200, () => get('/contacts', a),
    (d) => Array.isArray(d.contacts) && d.contacts.length === 0);
  check('contact-request-create', 201, () => post('/contacts/request', { recipientUserPublicId: b.user.publicId }, a),
    (d) => Number.isInteger(d.contactRequest?.id) && d.contactRequest.status === 'pending' &&
      d.contactRequest.senderUserPublicId === a.user.publicId && d.contactRequest.recipientUserPublicId === b.user.publicId,
    (d) => { contactRequest = d.contactRequest; });
  check('contact-request-outgoing', 200, () => get('/contacts/requests/outgoing', a),
    (d) => d.contactRequests?.some((r) => r.id === contactRequest.id && r.direction === 'outgoing'));
  check('contact-request-incoming', 200, () => get('/contacts/requests/incoming', b),
    (d) => d.contactRequests?.some((r) => r.id === contactRequest.id && r.direction === 'incoming'));
  check('contact-request-accept', 200, () => post('/contacts/request/accept', { id: contactRequest.id }, b),
    (d) => d.contactRequest?.id === contactRequest.id && d.contactRequest.status === 'accepted');
  check('contact-listed-for-sender', 200, () => get('/contacts', a),
    (d) => d.contacts?.some((r) => r.contactUserPublicId === b.user.publicId && r.status === 'active'));
  check('contact-listed-for-recipient', 200, () => get('/contacts', b),
    (d) => d.contacts?.some((r) => r.contactUserPublicId === a.user.publicId && r.status === 'active'));
  check('contact-nickname', 200, () => post(`/contacts/${b.user.publicId}/nickname`, { nickname: 'Synthetic contact' }, a),
    (d) => d.contact?.contactUserPublicId === b.user.publicId && d.contact.nickname === 'Synthetic contact');
  check('contact-block', 201, () => post('/contacts/block', { targetUserPublicId: c.user.publicId }, a),
    (d) => d.created === true && d.blockedUser?.blockedUserPublicId === c.user.publicId);
  check('contact-block-listed', 200, () => get('/contacts/blocked', a),
    (d) => hasId(d.blockedUsers, 'blockedUserPublicId', c.user.publicId));
  check('blocked-contact-request-rejected', 403, () => post('/contacts/request', { recipientUserPublicId: a.user.publicId }, c),
    (d) => d.error === 'Contact request blocked by block list');
  check('contact-unblock', 200, () => post('/contacts/unblock', { targetUserPublicId: c.user.publicId }, a),
    (d) => d.removed === true && d.blockedUserPublicId === c.user.publicId);
  check('contact-block-list-cleared', 200, () => get('/contacts/blocked', a),
    (d) => Array.isArray(d.blockedUsers) && d.blockedUsers.length === 0);
  check('contact-request-after-unblock', 201, () => post('/contacts/request', { recipientUserPublicId: a.user.publicId }, c),
    (d) => d.contactRequest?.status === 'pending' && d.contactRequest.senderUserPublicId === c.user.publicId);

  check('group-create', 201, () => post('/groups/create', { name: groupName }, a),
    (d) => uuid(d.group?.publicId) && uuid(d.group.conversationPublicId) && d.group.name === groupName &&
      d.group.groupType === 'standard' && d.group.privacy === 'invite_only' && d.group.viewerMembership?.role === 'owner',
    (d) => { group = d.group; });
  check('group-invite-create', 201, () => post('/groups/invite', { groupId: group.publicId, inviteeUserPublicId: b.user.publicId }, a),
    (d) => Number.isInteger(d.groupInvite?.id) && d.groupInvite.status === 'pending' && d.groupInvite.inviteeUserPublicId === b.user.publicId,
    (d) => { invite = d.groupInvite; });
  check('group-invite-incoming', 200, () => get('/groups/invites/incoming', b),
    (d) => d.groupInvites?.some((i) => i.id === invite.id && i.direction === 'incoming'));
  check('group-invite-accept', 200, () => post('/groups/invite/accept', { inviteId: invite.id }, b),
    (d) => d.groupInvite?.status === 'accepted' && d.group?.publicId === group.publicId && d.group.viewerMembership?.role === 'member');
  check('group-member-roster', 200, () => get(`/groups/${group.publicId}/members`, b),
    (d) => d.members?.length === 2 && d.members.some((m) => m.userPublicId === a.user.publicId && m.role === 'owner') &&
      d.members.some((m) => m.userPublicId === b.user.publicId && m.role === 'member'));
  check('group-listed-for-member', 200, () => get('/groups/mine', b), (d) => hasId(d.groups, 'publicId', group.publicId));
  check('conversation-projected-for-member', 200, () => get('/conversations', b),
    (d) => hasId(d.conversations, 'publicId', group.conversationPublicId));

  check('missing-auth-group-messages', 401, () => get(`/groups/${group.publicId}/messages`), missingAuth);
  check('plaintext-group-message-send', 201, () => post(`/groups/${group.publicId}/message/send`, { body: originalBody }, a),
    (d) => uuid(d.message?.publicId) && d.message.body === originalBody && d.message.senderUserPublicId === a.user.publicId &&
      d.message.conversationPublicId === group.conversationPublicId && d.message.secureMode === 'none',
    (d) => { message = d.message; });
  check('plaintext-group-message-read', 200, () => get(`/groups/${group.publicId}/messages`, b),
    (d) => d.messages?.some((m) => m.publicId === message.publicId && m.body === originalBody));
  check('plaintext-group-message-reply', 201, () => post(`/groups/${group.publicId}/message/send`,
    { body: replyBody, replyToMessagePublicId: message.publicId }, b),
    (d) => uuid(d.message?.publicId) && d.message.senderUserPublicId === b.user.publicId &&
      d.message.body === replyBody && d.message.replyToMessagePublicId === message.publicId, (d) => { reply = d.message; });
  check('plaintext-message-edit-own', 200, () => post(`/message/${message.publicId}/edit`, { body: editedBody }, a),
    (d) => d.message?.publicId === message.publicId && d.message.body === editedBody && d.message.editCount === 1);
  check('message-reaction-add', 200, () => post(`/message/${message.publicId}/reaction`, { reaction: '👍' }, b),
    (d) => d.message?.publicId === message.publicId && d.viewerReaction?.reaction === '👍');
  check('message-reaction-remove', 200, () => request('DELETE', `/message/${message.publicId}/reaction`, { token: b.accessToken }),
    (d) => d.message?.publicId === message.publicId && d.viewerReaction === null);
  check('conversation-mark-read', 200, () => post(`/conversation/${group.conversationPublicId}/read`, { lastReadMessagePublicId: reply.publicId }, a),
    (d) => d.conversation?.publicId === group.conversationPublicId && d.conversation.ownState?.lastReadMessagePublicId === reply.publicId);

  const sendToBob = (body) => post('/message/send', {
    conversationId: group.conversationPublicId, sender: a.user.publicId, recipient: b.user.publicId, body,
  }, a);
  check('inbox-send-message-to-hide', 201, () => sendToBob('Synthetic first inbox item'),
    (d) => uuid(d.message?.publicId), (d) => { hiddenInboxMessage = d.message; });
  check('inbox-recipient-hides-first-message', 200, () => post(`/message/${hiddenInboxMessage.publicId}/delete-for-me`, {}, b),
    (d) => d.ownState?.deletedForMe === true);
  check('inbox-send-visible-message', 201, () => sendToBob('Synthetic second inbox item'),
    (d) => uuid(d.message?.publicId), (d) => { visibleInboxMessage = d.message; });
  check('inbox-page-skips-hidden-message-before-limit', 200, () => get(`/message/poll?recipient=${b.user.publicId}&sinceId=0&limit=1`, b),
    (d) => d.messages?.length === 1 && d.messages[0].publicId === visibleInboxMessage.publicId);
  check('inbox-next-page-is-empty', 200, () => get(`/message/poll?recipient=${b.user.publicId}&sinceId=${visibleInboxMessage.id}&limit=1`, b),
    (d) => d.messages?.length === 0);

  check('missing-auth-message-attachments', 401, () => get(`/message/${message.publicId}/attachments`), missingAuth);
  check('attachment-metadata-create', 201, () => post(`/message/${message.publicId}/attachments/metadata`, file, a),
    (d) => d.metadataOnly === true && d.messagePublicId === message.publicId && uuid(d.attachment?.publicId) && matchesFile(d.attachment) &&
      d.attachment.storageStatus === 'metadata_only' && d.attachment.storageRef === null && d.attachment.thumbnailRef === null,
    (d) => { attachment = d.attachment; });
  check('attachment-metadata-message-list', 200, () => get(`/message/${message.publicId}/attachments`, b),
    (d) => d.metadataOnly === true && hasId(d.attachments, 'publicId', attachment.publicId));
  check('attachment-metadata-conversation-list', 200, () => get(`/conversation/${group.conversationPublicId}/attachments?type=document`, b),
    (d) => d.metadataOnly === true && hasId(d.attachments, 'publicId', attachment.publicId));
  check('attachment-metadata-detail', 200, () => get(`/attachment/${attachment.publicId}`, b),
    (d) => d.metadataOnly === true && d.attachment?.publicId === attachment.publicId && matchesFile(d.attachment));
  check('attachment-state-metadata-only-transition', 200, () => post(`/attachment/${attachment.publicId}/state`, { storageStatus: 'pending_upload' }, a),
    (d) => d.metadataOnly === true && d.transition?.fromStatus === 'metadata_only' && d.transition.toStatus === 'pending_upload' &&
      d.attachment?.storageStatus === 'pending_upload' && d.attachment.storageRef === null && d.attachment.thumbnailRef === null);
  check('attachment-state-history', 200, () => get(`/attachment/${attachment.publicId}/state-history`, b),
    (d) => d.metadataOnly === true && d.history?.length === 1 && d.history[0].fromStatus === 'metadata_only' &&
      d.history[0].toStatus === 'pending_upload');

  const openDirect = (creator, peer, actor) => post('/conversation/create', {
    type: 'direct', createdByUserId: creator.user.publicId, recipientUserPublicId: peer.user.publicId,
  }, actor);
  check('direct-create-requires-auth', 401, () => openDirect(a, b), (d) => typeof d.error === 'string');
  check('direct-create-own-conversation', 201, () => openDirect(a, b, a),
    (d) => d.created === true && uuid(d.conversation?.publicId), (d) => { direct = d.conversation; });
  check('direct-create-reuses-pair', 200, () => openDirect(b, a, b),
    (d) => d.created === false && d.conversation?.publicId === direct.publicId);
  check('direct-history-requires-membership', 403, () => get(`/conversation/${direct.publicId}/messages`, c),
    (d) => d.error === 'Conversation access denied');
  check('direct-send-member-to-member', 201, () => post('/message/send', {
    conversationId: direct.publicId, sender: a.user.publicId, recipient: b.user.publicId, body: 'Synthetic direct text',
  }, a), (d) => uuid(d.message?.publicId), (d) => { directMessage = d.message; });
  check('direct-sender-sees-outgoing-history', 200, () => get(`/conversation/${direct.publicId}/messages?limit=1`, a),
    (d) => d.messages?.length === 1 && d.messages[0].publicId === directMessage.publicId &&
      d.messages[0].sender === a.user.publicId);
  check('direct-history-cursor-exclusive', 200, () => get(`/conversation/${direct.publicId}/messages?sinceId=${directMessage.id}&limit=1`, b),
    (d) => d.messages?.length === 0);

  steps.push({ id: 'restart-owned-micro', restart: true });
  check('restart-micro-health', 200, () => get('/health'), healthy);
  check('restart-login-persisted-user', 200, () => post('/auth/login', login(bob)),
    (d) => authResponse(d, bob, b.user.publicId), (d) => { b = d; });
  check('restart-contact-persisted', 200, () => get(`/contacts/${b.user.publicId}`, a),
    (d) => d.contact?.contactUserPublicId === b.user.publicId && d.contact.nickname === 'Synthetic contact');
  check('restart-direct-history-persisted', 200, () => get(`/conversation/${direct.publicId}/messages`, b),
    (d) => d.messages?.some((m) => m.publicId === directMessage.publicId && m.body === 'Synthetic direct text'));
  check('restart-group-membership-persisted', 200, () => get(`/groups/${group.publicId}/members`, b),
    (d) => hasId(d.members, 'userPublicId', a.user.publicId) && d.viewerMembership?.userPublicId === b.user.publicId);
  check('restart-messages-persisted', 200, () => get(`/groups/${group.publicId}/messages`, b),
    (d) => d.messages?.some((m) => m.publicId === message.publicId && m.body === editedBody) &&
      d.messages.some((m) => m.publicId === reply.publicId && m.body === replyBody && m.replyToMessagePublicId === message.publicId));
  check('restart-attachment-metadata-persisted', 200, () => get(`/attachment/${attachment.publicId}`, b),
    (d) => d.metadataOnly === true && d.attachment?.publicId === attachment.publicId && matchesFile(d.attachment) &&
      d.attachment.storageStatus === 'pending_upload' && d.attachment.storageRef === null);

  return { steps, setRequest: (next) => { request = next; } };
}

async function main() {
  const { steps, setRequest } = makePlan();
  const checks = [];
  const seen = new Set();
  const abort = new AbortController();
  const interrupt = () => abort.abort();
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  const record = (kind, id, outcome, fields = {}) => {
    checks.push({ kind, id, outcome, ...fields });
    seen.add(id);
  };
  try {
    await withIsolatedMicro(async ({ request, restart }) => {
      setRequest(request);
      for (const step of steps) {
        abort.signal.throwIfAborted();
        const fields = {};
        try {
          if (step.restart) {
            setRequest(await restart());
          } else {
            fields.expectedHttpStatus = step.expected;
            const { status, data } = await step.call();
            fields.httpStatus = status;
            if (status !== step.expected || data?.ok !== (step.expected < 400) || !step.verify(data)) {
              fields.reason = 'contract-mismatch';
              throw new Error('contract mismatch');
            }
            step.save?.(data);
          }
          record('contract', step.id, 'pass', fields);
        } catch (error) {
          fields.reason ||= abort.signal.aborted ? 'interrupted' : step.restart ? 'restart-failure' : 'request-or-shape-failure';
          record('contract', step.id, 'fail', fields);
          throw error;
        }
      }
    }, (id, pass) => record('harness', id, pass ? 'pass' : 'fail'), abort.signal);
  } catch {
    if (!checks.some((c) => c.outcome === 'fail')) record('harness', 'runner', 'fail', {
      reason: abort.signal.aborted ? 'interrupted' : 'unexpected-failure',
    });
  } finally {
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
  }
  for (const { id } of steps) if (!seen.has(id)) record('contract', id, 'skipped');
  const counts = { pass: 0, fail: 0, skipped: 0 };
  for (const { outcome } of checks) counts[outcome] += 1;
  const ok = counts.fail === 0 && counts.skipped === 0 && !abort.signal.aborted;
  process.stdout.write(`${JSON.stringify({ schemaVersion: 1, wave: '002', suite: 'micro-synthetic',
    node: process.version, platform: process.platform, ok, counts, checks }, null, 2)}\n`);
  if (!ok) process.exitCode = 1;
}

main().catch(() => {
  process.stdout.write('{"schemaVersion":1,"wave":"002","suite":"micro-synthetic","ok":false,"reason":"runner-failure"}\n');
  process.exitCode = 1;
});
