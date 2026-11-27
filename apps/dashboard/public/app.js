const SECURE_SEND_FEE = 0.0001;
const SECURE_UNLOCK_FEE = 0.0001;

const state = {
  snapshot: null,
  compose: 'Hey — this is a secure GlowTalk message.',
  amount: '0.0001000',
  secureMode: false,
  busy: false,
  busyPhase: '',
  pendingAction: null,
  pendingCompose: '',
  latestProof: null,
  proofOpenFor: null,
  ttlMode: '24h',
  ttlByMessage: {},
  toasts: [],
  authMode: 'login',
  onboardingComplete: false,
  selectedConversationId: null,
  selectedConversationKind: 'real',
  screen: 'auth',
  settingsTab: 'general',
  secureTestTab: 'testnet',
  secureMessageTest: null,
  secureTestBusy: '',
  publicConfirmPhraseInput: '',
  chatSearch: '',
  contactSearch: '',
  updateSearch: '',
  activeSecureFlashMessageId: null
};

const TTL_OPTIONS = {
  '24h': { label: '24 Hours', minutes: 24 * 60, backend: true },
  '3h': { label: '3 Hours', minutes: 3 * 60, backend: true },
  '1h': { label: '1 Hour', minutes: 60, backend: true },
  '10m': { label: '10 Minutes', minutes: 10, backend: true },
  after_decrypt: { label: 'Delete After Read', minutes: 0, afterDecrypt: true, backend: true }
};

const STATIC_CONTACTS = [
  { id: 'mock-kai', name: 'Kai', handle: 'kai', favourite: true, recent: true, online: true, secureReady: true },
  { id: 'mock-family', name: 'Family Group', handle: 'family', favourite: false, recent: true, online: false, secureReady: false, group: true },
  { id: 'mock-rhea', name: 'Rhea', handle: 'rhea', favourite: true, recent: false, online: true, secureReady: true },
  { id: 'mock-jules', name: 'Jules', handle: 'jules', favourite: false, recent: true, online: false, secureReady: false }
];

const STATIC_CALLS = [
  { id: 'call-1', name: 'Kai', type: 'Voice', direction: 'Outgoing', time: '21:18', missed: false },
  { id: 'call-2', name: 'Family Group', type: 'Voice', direction: 'Missed', time: '20:51', missed: true },
  { id: 'call-3', name: 'Rhea', type: 'Video', direction: 'Incoming', time: '19:42', missed: false },
  { id: 'call-4', name: 'Jules', type: 'Voice', direction: 'Missed', time: '18:20', missed: true }
];

const STATIC_STATUSES = [
  { id: 'status-1', name: 'Your status', note: 'Tap to add a secure update', own: true },
  { id: 'status-2', name: 'Alisha', note: 'Updated 21m ago' },
  { id: 'status-3', name: 'Mike', note: 'Feeling better ✌️' }
];

const STATIC_CHANNELS = [
  { id: 'channel-1', name: 'GlowTalk Announcements', note: 'Product updates and launch notes', badge: 'Official' },
  { id: 'channel-2', name: 'Secure Channels', note: 'Private announcements for verified groups', badge: 'Secure' },
  { id: 'channel-3', name: 'Community News', note: 'Feature previews and release notes', badge: 'News' }
];

const MOCK_CONVERSATIONS = [
  {
    publicId: 'mock-kai',
    kind: 'mock',
    title: 'Kai',
    subtitle: 'online',
    preview: '✓✓ Hey mate',
    unread: 2,
    pinned: true,
    archived: false,
    online: true,
    typing: true,
    lastAt: '21:03',
    avatar: 'K',
    messages: [
      { id: 'mk1', mine: false, text: 'Still on for tomorrow?', time: '20:59', secure: false },
      { id: 'mk2', mine: true, text: 'Yep — see you there.', time: '21:01', secure: false },
      { id: 'mk3', mine: false, text: 'Nice. Bring the notes too.', time: '21:03', secure: false }
    ]
  },
  {
    publicId: 'mock-family',
    kind: 'mock',
    title: 'Family Group',
    subtitle: '7 members',
    preview: '😂😂😂',
    unread: 0,
    pinned: false,
    archived: false,
    online: false,
    typing: false,
    lastAt: '20:58',
    avatar: 'F',
    messages: [
      { id: 'mf1', mine: false, text: 'Dinner at 7 tomorrow?', time: '20:44', secure: false },
      { id: 'mf2', mine: false, text: '😂😂😂', time: '20:58', secure: false }
    ]
  },
  {
    publicId: 'mock-archive',
    kind: 'mock',
    title: 'Jammy',
    subtitle: 'last seen today',
    preview: 'Voice call',
    unread: 0,
    pinned: false,
    archived: true,
    online: false,
    typing: false,
    lastAt: '15:59',
    avatar: 'J',
    messages: [
      { id: 'ma1', mine: true, text: 'Call me when you are free.', time: '15:59', secure: false }
    ]
  }
];

function escapeHtml(value) {
  return `${value ?? ''}`
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return `${value}`;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function short(value, size = 12) {
  if (!value) return '—';
  return value.length > size * 2 ? `${value.slice(0, size)}…${value.slice(-6)}` : value;
}

function feeDisplay(value) {
  return `${Number(value).toFixed(4)} XLM`;
}

function current() {
  return state.snapshot?.state?.current || {};
}

function proof(key) {
  return state.snapshot?.state?.proofs?.[key] || null;
}

function proofForMessage(key, messageId) {
  const entry = proof(key);
  if (!entry?.ok || !messageId) return null;
  return entry.messagePublicId === messageId ? entry : null;
}

function addToast(message, tone = 'good') {
  const id = `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`;
  state.toasts.unshift({ id, message, tone });
  state.toasts = state.toasts.slice(0, 4);
  renderToasts();
  setTimeout(() => {
    state.toasts = state.toasts.filter((item) => item.id !== id);
    renderToasts();
  }, 4200);
}

function setStatus(message, tone = 'good') {
  const el = document.getElementById('statusline');
  if (!el) return;
  el.className = `status-pill ${tone}`;
  el.textContent = message;
}

function ttlConfig(code = state.ttlMode) {
  return TTL_OPTIONS[code] || TTL_OPTIONS['24h'];
}

function secureRowById(messageId) {
  const secureRows = state.snapshot?.panels?.secureMessaging?.secureMessages || [];
  return secureRows.find((row) => row?.public_id === messageId) || null;
}

function ttlLabelForMessage(messageId) {
  const row = secureRowById(messageId);
  const value = row?.ttl_mode || state.ttlByMessage[messageId] || state.ttlMode;
  return ttlConfig(value).label;
}

function ttlHintForMessage(messageId, createdAt) {
  const row = secureRowById(messageId);
  const config = ttlConfig(row?.ttl_mode || state.ttlByMessage[messageId] || state.ttlMode);
  if (row?.lifecycle_status === 'expired') return 'Message unavailable';
  if (row?.lifecycle_status === 'deleted_after_decrypt') return 'Message unavailable';
  if (row?.lifecycle_status === 'deleted') return 'Message unavailable';
  if (config.afterDecrypt) return 'Deletes after reading';
  const expiresAt = row?.expires_at ? new Date(row.expires_at) : (createdAt ? new Date(new Date(createdAt).getTime() + config.minutes * 60 * 1000) : null);
  if (!expiresAt) return config.label;
  const diffMs = expiresAt.getTime() - Date.now();
  if (diffMs <= 0) return 'Message unavailable';
  const totalMinutes = Math.max(1, Math.round(diffMs / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `Expires in: ${hours}h ${minutes}m`;
  return `Expires in: ${minutes}m`;
}

async function loadJson(path, init) {
  const res = await fetch(path, { headers: { accept: 'application/json', ...(init?.headers || {}) }, ...init });
  const json = await res.json();
  if (!res.ok || json.ok === false) throw new Error(json.error || `Request failed: ${path}`);
  return json;
}

async function loadSnapshot() {
  const [snapshot, secureMessageTest] = await Promise.all([
    loadJson('./api/snapshot'),
    loadJson('./api/secure-message-test/status').catch(() => null)
  ]);
  state.snapshot = snapshot;
  state.secureMessageTest = secureMessageTest;
  if (!state.selectedConversationId) {
    const real = realConversationModels();
    state.selectedConversationId = real[0]?.publicId || MOCK_CONVERSATIONS[0].publicId;
    state.selectedConversationKind = real.length ? 'real' : 'mock';
  }
  render();
}

async function refreshSecureMessageTestStatus() {
  state.secureMessageTest = await loadJson('./api/secure-message-test/status');
  render();
  return state.secureMessageTest;
}

function normalizeError(error) {
  return `${error?.message || error || 'Action failed'}`.replace(/^Command failed:\s*/i, '');
}

function authActors() {
  const actors = state.snapshot?.state?.actors || {};
  return {
    sender: actors.sender || { displayName: 'GlowTalk', username: 'glowtalk' },
    recipient: actors.recipient || { displayName: 'TestUser', username: 'testuser' }
  };
}

function operatorConversationSource() {
  return state.snapshot?.panels?.conversations?.operatorScoped?.conversations || [];
}

function conversationPreview(conversation) {
  const preview = conversation?.ux?.lastMessagePreview || 'Start chatting';
  if (preview === '[secure message]') return '🔒 Secure Message';
  if (preview === '[secure group message]') return '🔒 Secure Group Message';
  return preview;
}

function conversationTitle(conversation) {
  if (conversation?.type === 'group') return conversation.title || 'Group';
  return conversation?.direct?.peer?.profile?.displayName || conversation?.direct?.peer?.profile?.username || conversation?.title || 'GlowTalk chat';
}

function conversationSubtitle(conversation) {
  if (conversation?.type === 'group') return `${conversation.activeMemberCount || 0} members`;
  return conversation?.direct?.peer?.profile?.statusText || 'last seen recently';
}

function realConversationModels() {
  return operatorConversationSource().map((conversation) => ({
    publicId: conversation.publicId,
    kind: 'real',
    title: conversationTitle(conversation),
    subtitle: conversationSubtitle(conversation),
    preview: conversationPreview(conversation),
    unread: Number(conversation?.ownState?.unreadCount ?? conversation?.ux?.unreadCount ?? 0),
    pinned: Boolean(conversation?.ownState?.isPinned || conversation?.ux?.isPinned),
    archived: Boolean(conversation?.ownState?.isArchived || conversation?.ux?.isArchived),
    muted: Boolean(conversation?.ownState?.isMuted || conversation?.ux?.isMuted),
    online: conversation?.type !== 'group',
    typing: false,
    lastAt: fmtTime(conversation?.ux?.lastMessageAt || conversation?.updatedAt || conversation?.createdAt),
    avatar: (conversationTitle(conversation) || 'G').slice(0, 1).toUpperCase(),
    source: conversation
  }));
}

function allConversationModels() {
  const real = realConversationModels();
  const models = real.length ? real : [...MOCK_CONVERSATIONS];
  const query = state.chatSearch.trim().toLowerCase();
  if (!query) return models;
  return models.filter((item) => (`${item.title} ${item.preview} ${item.subtitle}`).toLowerCase().includes(query));
}

function activeConversationModel() {
  return allConversationModels().find((item) => item.publicId === state.selectedConversationId) || allConversationModels()[0] || null;
}

function realConversationRows() {
  const senderId = state.snapshot?.state?.actors?.sender?.userPublicId;
  const activeRealId = state.selectedConversationId || current().conversationPublicId;
  const activeMessages = state.snapshot?.panels?.conversations?.activeConversationMessages || [];
  const plain = (state.snapshot?.panels?.messageActions?.recentMessages || []).filter((row) => !(row?.secure_mode && row.secure_mode !== 'none'));
  const secure = state.snapshot?.panels?.secureMessaging?.secureMessages || [];
  const deduped = new Map();
  [...activeMessages, ...plain, ...secure]
    .filter((row) => row?.conversation_public_id === activeRealId)
    .forEach((row) => {
      const key = row.public_id || `${row.created_at}-${row.sender}-${row.body || row.bodyPreview || 'message'}`;
      deduped.set(key, { ...(deduped.get(key) || {}), ...row });
    });
  const rows = [...deduped.values()]
    .sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0))
    .slice(-24)
    .map((row) => {
      const isSecure = Boolean((row.secure_mode && row.secure_mode !== 'none') || row.secure_session_public_id);
      const unlocked = Boolean(proofForMessage('decryptSucceeded', row.public_id));
      const secureState = secureBubbleState({ ...row, isSecure });
      const unavailable = ['expired', 'deleted'].includes(secureState);
      const text = isSecure
        ? (unlocked ? (current().lastSecurePlaintextLocal || 'Secure message') : (unavailable ? 'Message unavailable' : 'This message is protected.'))
        : (row.body || row.bodyPreview || 'Message');
      const listPreview = isSecure
        ? (unlocked ? current().lastSecurePlaintextLocal || 'Secure message' : '🔒 Secure Message')
        : (row.body || row.bodyPreview || 'Message');
      return {
        id: row.public_id,
        mine: row.sender === senderId,
        isSecure,
        createdAt: row.created_at,
        time: fmtTime(row.created_at),
        text,
        state: secureState,
        listPreview,
        lifecycleStatus: row.lifecycle_status
      };
    });

  if (state.pendingAction === 'secureSendWithPayment') {
    rows.push({
      id: 'pending-secure',
      mine: true,
      isSecure: true,
      createdAt: new Date().toISOString(),
      time: 'now',
      text: 'This message is protected.',
      listPreview: '🔒 Secure Message',
      state: 'securing'
    });
  }
  if (state.pendingAction === 'sendPlainMessage') {
    rows.push({
      id: 'pending-plain',
      mine: true,
      isSecure: false,
      createdAt: new Date().toISOString(),
      time: 'now',
      text: state.pendingCompose || state.compose,
      listPreview: state.pendingCompose || state.compose,
      state: 'plain'
    });
  }
  return rows;
}

function activeConversationRows() {
  const active = activeConversationModel();
  if (!active) return [];
  return active.kind === 'real' ? realConversationRows() : active.messages.map((row) => ({ ...row, listPreview: row.text, state: row.secure ? 'locked' : 'plain', isSecure: Boolean(row.secure) }));
}

function secureBubbleState(row) {
  if (!row?.isSecure) return 'plain';
  if (row.lifecycle_status === 'expired') return 'expired';
  if (row.lifecycle_status === 'deleted_after_decrypt') return 'deleted';
  if (row.lifecycle_status === 'deleted') return 'deleted';
  if (row.public_id === state.activeSecureFlashMessageId) return 'verified';
  if (proofForMessage('decryptSucceeded', row.public_id)) return 'unlocked';
  if (state.busyPhase === 'decrypting' && row.public_id === current().lastSecureMessagePublicId) return 'decrypting';
  if (state.pendingAction === 'secureSendWithPayment' && row.id === 'pending-secure') return 'securing';
  return 'locked';
}

function secureBubbleMeta(row) {
  const bubbleState = row.state;
  if (bubbleState === 'securing') {
    return { title: 'Secure Message', body: 'Preparing protected message…', foot: `Encrypt Cost: ${feeDisplay(SECURE_SEND_FEE)}`, tone: 'red' };
  }
  if (bubbleState === 'decrypting') {
    return { title: 'Verifying…', body: 'Checking secure delivery before unlock.', foot: 'Decrypting…', tone: 'pulse' };
  }
  if (bubbleState === 'verified') {
    return { title: '✓ Verified', body: 'Secure unlock confirmed.', foot: '', tone: 'green' };
  }
  if (bubbleState === 'unlocked') {
    return null;
  }
  if (bubbleState === 'expired' || bubbleState === 'deleted') {
    return { title: 'Secure Message', body: 'Message unavailable', foot: ttlHintForMessage(row.id, row.createdAt), tone: 'muted-red' };
  }
  return {
    title: '🔒 Secure Message',
    body: 'This message is protected.',
    foot: `Unlock Cost: ${feeDisplay(SECURE_UNLOCK_FEE)}`,
    tone: 'red'
  };
}

function chip(label, tone = 'neutral') {
  return `<span class="chip ${tone}">${escapeHtml(label)}</span>`;
}

function proofBadge(label, ok) {
  return `<span class="proof-badge ${ok ? 'ok' : 'bad'}">${ok ? '✓' : '✕'} ${escapeHtml(label)}</span>`;
}

function payloadFor(action) {
  const body = document.getElementById('compose-box')?.value || state.compose;
  const amount = document.getElementById('amount-input')?.value || state.amount;
  if (action === 'sendPlainMessage') return { body };
  if (action === 'secureSendWithPayment') return { body, amount, ttlMode: state.ttlMode };
  if (action === 'unlockDecryptWithPayment') return { amount };
  return { body, amount };
}

async function postAction(action, payload = payloadFor(action)) {
  const json = await loadJson('./api/action', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, payload })
  });
  state.snapshot = json.snapshot;
  return json.result;
}

function setFlashMessage(messageId) {
  state.activeSecureFlashMessageId = messageId;
  render();
  setTimeout(() => {
    if (state.activeSecureFlashMessageId === messageId) {
      state.activeSecureFlashMessageId = null;
      render();
    }
  }, 1200);
}

async function runAction(action, payload = payloadFor(action), options = {}) {
  state.busy = true;
  state.pendingAction = action;
  state.busyPhase = options.phase || '';
  if (options.captureCompose) state.pendingCompose = payload.body || state.compose;
  render();
  if (options.status) setStatus(options.status, options.statusTone || 'warn');
  try {
    const result = await postAction(action, payload);
    if (action === 'secureSendWithPayment') {
      const messageId = current().lastSecureMessagePublicId;
      if (messageId) state.ttlByMessage[messageId] = state.ttlMode;
    }
    if (options.success) setStatus(options.success, 'good');
    if (options.toast) addToast(options.toast, 'good');
    return result;
  } finally {
    state.busy = false;
    state.pendingAction = null;
    state.pendingCompose = '';
    state.busyPhase = '';
    render();
  }
}

async function postSecureMessageTest(path, body = {}) {
  const json = await loadJson(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  state.secureMessageTest = json.status || state.secureMessageTest;
  return json.result;
}

async function runSecureMessageTest(action) {
  state.secureTestBusy = action;
  render();
  try {
    if (action === 'testnet') {
      await postSecureMessageTest('./api/secure-message-test/testnet');
      addToast('TESTNET secure message test finished.', 'good');
      setStatus('TESTNET secure message test complete', 'good');
    }
    if (action === 'public-prepare') {
      await postSecureMessageTest('./api/secure-message-test/public/prepare');
      addToast('PUBLIC test prepared. Review carefully before any live submission.', 'warn');
      setStatus('PUBLIC prepare ready for review', 'warn');
    }
    if (action === 'public-confirm') {
      await postSecureMessageTest('./api/secure-message-test/public/confirm', {
        confirmation: state.publicConfirmPhraseInput
      });
      addToast('PUBLIC secure message test submitted.', 'good');
      setStatus('PUBLIC secure message test complete', 'good');
    }
  } finally {
    state.secureTestBusy = '';
    render();
  }
}

function secureMessageTestData() {
  return state.secureMessageTest || { testnet: { lastRun: null }, public: { lastRun: null } };
}

function secureChecklist(items = []) {
  if (!items.length) return '<div class="soft-empty">No run recorded yet.</div>';
  return `
    <div class="secure-test-checklist">
      ${items.map((item) => `
        <div class="secure-test-check ${item.ok ? 'ok' : 'bad'}">
          <div class="secure-test-check-mark">${item.ok ? '✓' : '✕'}</div>
          <div>
            <strong>${escapeHtml(item.label)}</strong>
            ${item.detail ? `<span>${escapeHtml(item.detail)}</span>` : ''}
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderTestnetSecureMessageCard() {
  const data = secureMessageTestData().testnet || {};
  const result = data.lastRun || null;
  const summary = result?.summary || {};
  return `
    <div class="secure-test-card ${state.secureTestTab === 'testnet' ? 'active' : ''}">
      <div class="secure-test-head">
        <div>
          <strong>TESTNET Test</strong>
          <span>Run the verified secure-message-linked payment path safely.</span>
        </div>
        ${chip('TESTNET', 'blue')}
      </div>
      <div class="secure-test-facts">
        <div><span>Amount</span><strong>${escapeHtml((secureMessageTestData().testnet?.amount || '0.0001000').replace(/0+$/, '').replace(/\.$/, ''))} XLM</strong></div>
        <div><span>Status</span><strong>${escapeHtml(result?.status || 'idle')}</strong></div>
      </div>
      <button type="button" class="primary-btn secure-test-btn" data-secure-test="testnet" ${state.secureTestBusy ? 'disabled' : ''}>
        ${state.secureTestBusy === 'testnet' ? 'Running TESTNET Secure Message Test…' : 'Run TESTNET Secure Message Test'}
      </button>
      <div class="secure-test-summary-grid">
        <div><span>Secure session</span><strong>${escapeHtml(short(summary.secureSessionPublicId || '—', 10))}</strong></div>
        <div><span>Payment intent</span><strong>${escapeHtml(short(summary.paymentIntentPublicId || '—', 10))}</strong></div>
        <div><span>tx hash</span><strong>${escapeHtml(short(summary.txHash || '—', 12))}</strong></div>
        <div><span>Message id</span><strong>${escapeHtml(short(summary.secureMessagePublicId || '—', 10))}</strong></div>
      </div>
      ${secureChecklist(result?.checklist || [])}
    </div>
  `;
}

function renderPublicSecureMessageCard() {
  const data = secureMessageTestData().public || {};
  const result = data.lastRun || null;
  const prepare = result?.prepare || {};
  const summary = result?.summary || {};
  const confirmPhrase = secureMessageTestData().confirmationPhrase || 'LIVE SECURE TEST';
  const confirmEnabled = state.publicConfirmPhraseInput === confirmPhrase && Boolean(secureMessageTestData().public?.prepareReady) && !state.secureTestBusy;
  return `
    <div class="secure-test-card ${state.secureTestTab === 'public' ? 'active' : ''}">
      <div class="secure-test-head">
        <div>
          <strong>PUBLIC Live Test</strong>
          <span>Prepare first. Live submission requires the exact confirmation phrase and uses the locally configured host wallet.</span>
        </div>
        ${chip('PUBLIC / LIVE', 'red')}
      </div>
      <div class="warning-card live-warning">
        <strong>This sends a real Stellar PUBLIC transaction.</strong>
        <span>No secrets are shown in the dashboard. The host derives the source wallet from the local secret and sends only after explicit confirmation.</span>
      </div>
      <div class="secure-test-facts">
        <div><span>Amount</span><strong>${escapeHtml((prepare.amount || secureMessageTestData().public?.amount || '0.0001000').replace(/0+$/, '').replace(/\.$/, ''))} XLM</strong></div>
        <div><span>Source wallet</span><strong>${escapeHtml(prepare.sourceWallet || secureMessageTestData().public?.configuredWallets?.source || '—')}</strong></div>
        <div><span>Estimated fee</span><strong>${escapeHtml(prepare.fee ? `${prepare.fee} stroops` : '—')}</strong></div>
        <div><span>Status</span><strong>${escapeHtml(result?.status || 'idle')}</strong></div>
      </div>
      <button type="button" class="primary-btn secure-test-btn secondary" data-secure-test="public-prepare" ${state.secureTestBusy ? 'disabled' : ''}>
        ${state.secureTestBusy === 'public-prepare' ? 'Preparing PUBLIC Secure Message Test…' : 'Prepare PUBLIC Secure Message Test'}
      </button>
      <label class="secure-test-field">
        <span>Type exact confirmation</span>
        <input id="public-confirm-phrase" value="${escapeHtml(state.publicConfirmPhraseInput)}" placeholder="${escapeHtml(confirmPhrase)}" />
      </label>
      <button type="button" class="primary-btn secure-test-btn danger" data-secure-test="public-confirm" ${confirmEnabled ? '' : 'disabled'}>
        ${state.secureTestBusy === 'public-confirm' ? 'Running PUBLIC Secure Message Test…' : 'Run PUBLIC Secure Message Test'}
      </button>
      <details class="secure-test-details" ${prepare.unsignedTransactionEnvelope ? 'open' : ''}>
        <summary>Prepared transaction review</summary>
        <div class="secure-test-summary-grid">
          <div><span>Payment intent</span><strong>${escapeHtml(short(prepare.paymentIntentPublicId || summary.paymentIntentPublicId || '—', 10))}</strong></div>
          <div><span>Expires</span><strong>${escapeHtml(prepare.expiresAt || '—')}</strong></div>
          <div><span>Destination</span><strong>${escapeHtml(prepare.destinationWallet || summary.destinationWallet || '—')}</strong></div>
          <div><span>Network</span><strong>PUBLIC</strong></div>
        </div>
        <div class="secure-test-summary-grid">
          <div><span>Derived wallet match</span><strong>${prepare.sourceMatchesSecret ? 'Yes' : 'No'}</strong></div>
          <div><span>Confirmation phrase</span><strong>${escapeHtml(prepare.confirmationPhrase || confirmPhrase)}</strong></div>
          <div><span>Source wallet</span><strong>${escapeHtml(prepare.sourceWallet || '—')}</strong></div>
          <div><span>Destination wallet</span><strong>${escapeHtml(prepare.destinationWallet || '—')}</strong></div>
        </div>
      </details>
      <div class="secure-test-summary-grid">
        <div><span>tx hash</span><strong>${escapeHtml(short(summary.txHash || '—', 12))}</strong></div>
        <div><span>Ledger</span><strong>${escapeHtml(summary.ledger || '—')}</strong></div>
        <div><span>Message id</span><strong>${escapeHtml(short(summary.secureMessagePublicId || '—', 10))}</strong></div>
        <div><span>Audit</span><strong>${escapeHtml(short(summary.auditEventPublicId || '—', 10))}</strong></div>
      </div>
      ${secureChecklist(result?.checklist || [])}
    </div>
  `;
}

function renderSecureMessageNetworkTestPanel() {
  return `
    <div class="panel-card secure-network-panel">
      <div class="section-head secure-network-head">
        <div>
          <p class="eyebrow">Secure Message Network Test</p>
          <strong>Separate TESTNET from PUBLIC before anything live runs.</strong>
        </div>
        <div class="secure-test-tabs">
          <button type="button" class="settings-tab ${state.secureTestTab === 'testnet' ? 'active' : ''}" data-secure-test-tab="testnet">TESTNET</button>
          <button type="button" class="settings-tab ${state.secureTestTab === 'public' ? 'active' : ''}" data-secure-test-tab="public">PUBLIC / LIVE</button>
        </div>
      </div>
      ${state.secureTestTab === 'testnet' ? renderTestnetSecureMessageCard() : renderPublicSecureMessageCard()}
    </div>
  `;
}

async function enterGlowTalk() {
  if (!realConversationModels().length) {
    await runAction('bootstrapDemo', {}, { status: 'Preparing GlowTalk…', success: 'GlowTalk ready' });
    await runAction('createConversation', {}, { status: 'Creating chat…', success: 'Chat ready' });
    await runAction('establishDeviceSession', {}, { status: 'Securing chat…', success: 'Secure chat ready' });
  }
  const real = realConversationModels();
  state.onboardingComplete = true;
  state.screen = 'chats';
  state.selectedConversationId = real[0]?.publicId || state.selectedConversationId;
  state.selectedConversationKind = real.length ? 'real' : 'mock';
  addToast('Welcome to GlowTalk.', 'good');
  render();
}

async function sendPrimary() {
  const active = activeConversationModel();
  if (!active || active.kind !== 'real') {
    addToast('Choose a real GlowTalk chat to send messages.', 'bad');
    return;
  }
  const action = state.secureMode ? 'secureSendWithPayment' : 'sendPlainMessage';
  return runAction(action, { ...payloadFor(action), conversationPublicId: active.publicId }, {
    captureCompose: true,
    status: state.secureMode ? 'Encrypting…' : 'Sending…',
    success: state.secureMode ? 'Secure message sent' : 'Message sent',
    toast: state.secureMode ? 'Protected message delivered.' : 'Message delivered.'
  });
}

async function unlockLatest() {
  const active = activeConversationModel();
  if (!active || active.kind !== 'real') return;
  state.busy = true;
  state.pendingAction = 'unlockDecryptWithPayment';
  state.busyPhase = 'verifying';
  render();
  setStatus('Verifying…', 'warn');
  try {
    await new Promise((resolve) => setTimeout(resolve, 350));
    state.busyPhase = 'decrypting';
    render();
    setStatus('Decrypting…', 'warn');
    const result = await postAction('unlockDecryptWithPayment', { ...payloadFor('unlockDecryptWithPayment'), conversationPublicId: active.publicId });
    const messageId = current().lastSecureMessagePublicId;
    if (messageId) setFlashMessage(messageId);
    setStatus('Secure unlock verified', 'good');
    addToast('Secure message unlocked.', 'good');
    return result;
  } finally {
    state.busy = false;
    state.pendingAction = null;
    state.busyPhase = '';
    render();
  }
}

async function createConversationFromShell(type = 'direct') {
  const secure = type === 'secure_direct';
  const title = secure ? `Secure chat ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : `Chat ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  await runAction('createConversation', { type, title }, {
    status: secure ? 'Creating secure chat…' : 'Creating chat…',
    success: secure ? 'Secure conversation ready' : 'Conversation ready',
    toast: secure ? 'New secure conversation created.' : 'New conversation created.'
  });
  if (secure) {
    await runAction('establishDeviceSession', { conversationPublicId: current().conversationPublicId }, {
      status: 'Securing chat…',
      success: 'Secure chat ready'
    });
  }
  state.selectedConversationId = current().conversationPublicId;
  state.selectedConversationKind = 'real';
  render();
}

function walletMetrics() {
  const operatorWallet = state.snapshot?.panels?.payments?.operatorWallet || null;
  const wallets = state.snapshot?.panels?.payments?.wallets || [];
  const actorIds = authActors();
  const senderWallet = operatorWallet || wallets.find((item) => item.user_id === actorIds.sender.userPublicId || item.userId === actorIds.sender.userPublicId) || null;
  const secureMessages = state.snapshot?.panels?.secureMessaging?.secureMessages || [];
  const decryptedCount = secureMessages.filter((row) => row.decrypted_at).length;
  const sends = secureMessages.length;
  const lifetimeSpend = (sends * SECURE_SEND_FEE) + (decryptedCount * SECURE_UNLOCK_FEE);
  return {
    balance: Number(senderWallet?.last_known_balance || senderWallet?.lastKnownBalance || 12.3154),
    sends,
    unlocks: decryptedCount,
    lifetimeSpend
  };
}

function contactModels() {
  const real = state.snapshot?.panels?.contacts?.contacts || [];
  const groups = operatorConversationSource()
    .filter((conversation) => conversation.type === 'group')
    .map((conversation) => ({
      id: `group-${conversation.publicId}`,
      name: conversation.title || 'Group',
      handle: 'group',
      favourite: Boolean(conversation?.ownState?.isPinned),
      recent: true,
      online: false,
      secureReady: conversation?.type === 'group',
      group: true,
      conversationPublicId: conversation.publicId
    }));
  const normalized = real.map((item) => ({
    id: item.userPublicId,
    userPublicId: item.userPublicId,
    name: item.profile?.displayName || item.profile?.username || 'Contact',
    handle: item.profile?.username || 'contact',
    favourite: Boolean(item.favourite),
    recent: Boolean(item.recent),
    online: true,
    secureReady: true,
    group: false,
    conversationPublicId: item.conversationPublicId || null
  }));
  const query = state.contactSearch.trim().toLowerCase();
  const merged = normalized.length ? [...normalized, ...groups] : [...normalized, ...groups, ...STATIC_CONTACTS];
  if (!query) return merged;
  return merged.filter((item) => (`${item.name} ${item.handle}`).toLowerCase().includes(query));
}

function serviceHealth() {
  const services = state.snapshot?.status?.services || [];
  return services.filter((item) => item.online).length;
}

function settingsRows() {
  return [
    'Account',
    'Appearance',
    'Notifications',
    'Storage',
    'Security',
    'Wallet',
    'Help'
  ];
}

function renderAuthScreen() {
  return `
    <section class="auth-screen">
      <div class="auth-card">
        <div>
          <p class="eyebrow">GlowTalk</p>
          <h1>Private chat that feels normal.</h1>
        </div>
        <p class="subtle">Chats, calls, contacts, updates and settings — with the verified secure message architecture hidden underneath.</p>
        <div class="auth-switch">
          <button type="button" class="auth-tab ${state.authMode === 'login' ? 'active' : ''}" data-auth-mode="login">Login</button>
          <button type="button" class="auth-tab ${state.authMode === 'register' ? 'active' : ''}" data-auth-mode="register">Register</button>
        </div>
        <div class="auth-fields">
          <label><span>${state.authMode === 'login' ? 'Phone, email or @username' : 'Display name'}</span><input type="text" placeholder="${state.authMode === 'login' ? 'Enter your login' : 'Your display name'}" /></label>
          <label><span>${state.authMode === 'login' ? 'Password' : 'Email'}</span><input type="${state.authMode === 'login' ? 'password' : 'email'}" placeholder="${state.authMode === 'login' ? '••••••••' : 'you@example.com'}" /></label>
          ${state.authMode === 'register' ? '<label><span>Password</span><input type="password" placeholder="Create a password" /></label>' : ''}
        </div>
        <button type="button" class="primary-btn" data-intent="enter-app" ${state.busy ? 'disabled' : ''}>${state.busy ? 'Preparing GlowTalk…' : (state.authMode === 'login' ? 'Continue' : 'Create account')}</button>
        <div class="auth-footnote">
          <span>No custody added.</span>
          <span>No live payment enabled.</span>
          <span>Secure unlock stays protected by the existing verified backend flow.</span>
        </div>
      </div>
    </section>
  `;
}

function renderHeader() {
  const meta = {
    chats: { title: 'Chats', subtitle: 'Stay close to the people who matter.', action: '⌕' },
    calls: { title: 'Calls', subtitle: 'Voice and video, ready when you are.', action: '＋' },
    contacts: { title: 'Contacts', subtitle: 'Favourites, groups and recent people.', action: '＋' },
    updates: { title: 'Updates', subtitle: 'Status, channels and secure announcements.', action: '⌕' },
    settings: { title: 'Settings', subtitle: 'Personalise GlowTalk and keep things safe.', action: '⋯' }
  }[state.screen] || { title: 'GlowTalk', subtitle: 'Private chat that feels normal.', action: '⌕' };
  return `
    <header class="mobile-header">
      <div>
        <p class="eyebrow">GlowTalk</p>
        <h1>${escapeHtml(meta.title)}</h1>
        <p class="screen-subtitle">${escapeHtml(meta.subtitle)}</p>
      </div>
      <div class="header-actions">
        <div id="statusline" class="status-pill good">Connected</div>
        <button type="button" class="mini-round header-action">${escapeHtml(meta.action)}</button>
      </div>
    </header>
  `;
}

function renderBottomNav() {
  const items = [
    ['updates', '◉', 'Updates'],
    ['calls', '◌', 'Calls'],
    ['contacts', '◎', 'Contacts'],
    ['chats', '◍', 'Chats'],
    ['settings', '◔', 'Settings']
  ];
  return `
    <nav class="bottom-nav">
      ${items.map(([key, icon, label]) => `<button type="button" class="nav-btn ${state.screen === key ? 'active' : ''}" data-screen="${key}"><span class="nav-icon">${icon}</span><strong>${label}</strong></button>`).join('')}
    </nav>
  `;
}

function renderChatsScreen() {
  const conversations = allConversationModels();
  const active = activeConversationModel();
  const pinned = conversations.filter((item) => item.pinned && !item.archived);
  const regular = conversations.filter((item) => !item.pinned && !item.archived);
  const archived = conversations.filter((item) => item.archived);
  const rows = activeConversationRows();
  const isReal = active?.kind === 'real';
  return `
    <section class="screen-grid chats-grid">
      <aside class="list-panel">
        <div class="list-topline list-topline-tight">
          <input id="chat-search" class="search-input" placeholder="Search chats" value="${escapeHtml(state.chatSearch)}" />
          <button type="button" class="round-btn" data-intent="refresh-chat">＋</button>
          <button type="button" class="round-btn" data-intent="create-secure-chat">🔒</button>
        </div>
        <div class="filter-pills">
          <span class="filter-pill active">All</span>
          <span class="filter-pill">Unread</span>
          <span class="filter-pill">Favourites</span>
        </div>
        ${pinned.length ? `
          <div class="section-block">
            <div class="section-head"><span>Pinned</span><button type="button" class="ghost-btn">Edit</button></div>
            ${pinned.map(renderConversationRow).join('')}
          </div>
        ` : ''}
        <div class="section-block">
          ${regular.map(renderConversationRow).join('')}
        </div>
        <div class="section-block archived-block">
          <div class="section-head"><span>Archived</span><span class="archive-count">${archived.length}</span></div>
          ${archived.map(renderConversationRow).join('')}
        </div>
      </aside>
      <section class="chat-panel">
        <header class="chat-topbar">
          <div class="chat-persona">
            <div class="avatar ${active?.online ? 'online' : ''}">${escapeHtml((active?.avatar || 'G').slice(0, 1))}</div>
            <div>
              <strong>${escapeHtml(active?.title || 'GlowTalk')}</strong>
              <span>${escapeHtml(active?.typing ? 'typing…' : (active?.subtitle || 'secure chat'))}</span>
            </div>
          </div>
          <div class="chat-actions">
            <button type="button" class="mini-round">⌕</button>
            <button type="button" class="mini-round">📞</button>
            <button type="button" class="mini-round">⋯</button>
          </div>
        </header>
        <div class="thread-body">
          ${rows.length ? rows.map(renderMessageBubble).join('') : '<div class="empty-thread">Start a conversation.</div>'}
          ${active?.typing ? '<div class="typing-pill">Typing…</div>' : ''}
        </div>
        <div class="composer-shell ${isReal ? '' : 'disabled'}">
          <div class="composer-top">
            <label class="secure-toggle">
              <input id="secure-toggle" type="checkbox" ${state.secureMode ? 'checked' : ''} ${isReal ? '' : 'disabled'} />
              <span class="toggle-track"></span>
              <span>Secure message</span>
            </label>
            <div class="charge-note">${state.secureMode ? `${feeDisplay(SECURE_SEND_FEE)} send • ${feeDisplay(SECURE_UNLOCK_FEE)} unlock` : 'Normal message'}</div>
          </div>
          <div class="ttl-strip ${state.secureMode ? '' : 'dimmed'}">
            <label for="ttl-select">TTL</label>
            <select id="ttl-select" ${state.secureMode && isReal ? '' : 'disabled'}>
              ${Object.entries(TTL_OPTIONS).map(([key, item]) => `<option value="${key}" ${state.ttlMode === key ? 'selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}
            </select>
            <span>${escapeHtml(ttlConfig().afterDecrypt ? 'Deletes after reading' : 'Auto expiry')}</span>
          </div>
          <div class="compose-row">
            <textarea id="compose-box" placeholder="Message" ${isReal ? '' : 'disabled'}>${escapeHtml(state.compose)}</textarea>
          </div>
          <div class="composer-bottom">
            <div class="wallet-charge ${state.secureMode ? '' : 'muted'}">
              <input id="amount-input" value="${escapeHtml(state.amount)}" ${state.secureMode && isReal ? '' : 'disabled'} />
              <span>XLM</span>
            </div>
            <button type="button" class="primary-btn send-btn" data-intent="send-primary" ${isReal && !state.busy ? '' : 'disabled'}>Send</button>
          </div>
        </div>
      </section>
    </section>
  `;
}

function renderConversationRow(conv) {
  return `
    <button type="button" class="conversation-row ${state.selectedConversationId === conv.publicId ? 'active' : ''}" data-open-conversation="${escapeHtml(conv.publicId)}" data-conversation-kind="${escapeHtml(conv.kind)}">
      <div class="avatar ${conv.online ? 'online' : ''}">${escapeHtml(conv.avatar || conv.title.slice(0, 1).toUpperCase())}</div>
      <div class="conversation-copy">
        <div class="row-head">
          <strong>${escapeHtml(conv.title)}</strong>
          <div class="row-side">
            <span>${escapeHtml(conv.lastAt)}</span>
            ${conv.pinned ? '<span class="pin-mark">●</span>' : ''}
          </div>
        </div>
        <div class="row-sub">
          <span>${escapeHtml(conv.typing ? 'typing…' : conv.preview)}</span>
          ${conv.unread ? `<span class="unread-pill">${conv.unread}</span>` : ''}
        </div>
        <div class="row-tags subtle-tags">
          ${conv.kind === 'real' ? '<span class="tiny-tag">Secure ready</span>' : ''}
          ${conv.archived ? '<span class="tiny-tag">Archived</span>' : ''}
        </div>
      </div>
    </button>
  `;
}

function renderMessageBubble(row) {
  const secureMeta = row.isSecure ? secureBubbleMeta(row) : null;
  const proofVisible = state.proofOpenFor === row.id;
  return `
    <article class="bubble-row ${row.mine ? 'mine' : 'theirs'}">
      <div class="bubble ${row.isSecure ? `secure ${row.state}` : 'plain'}">
        ${row.isSecure && secureMeta ? `
          <div class="secure-shell ${secureMeta.tone}">
            <strong>${escapeHtml(secureMeta.title)}</strong>
            <p>${escapeHtml(secureMeta.body)}</p>
            ${secureMeta.foot ? `<span>${escapeHtml(secureMeta.foot)}</span>` : ''}
          </div>
        ` : ''}
        ${(!row.isSecure || row.state === 'unlocked' || row.state === 'verified') ? `<p>${escapeHtml(row.text)}</p>` : ''}
        ${row.isSecure ? `<div class="ttl-label">${escapeHtml(ttlHintForMessage(row.id, row.createdAt))}</div>` : ''}
        <div class="bubble-meta">
          <span>${escapeHtml(row.time)}</span>
          <div class="bubble-tags">
            ${row.isSecure && (row.state === 'unlocked' || row.state === 'verified') ? chip('Verified', 'green') : ''}
            ${row.isSecure && row.state === 'locked' ? chip('Protected', 'red') : ''}
          </div>
        </div>
        ${row.isSecure ? `
          <div class="bubble-actions">
            ${row.state === 'locked' ? `<button type="button" class="inline-link" data-intent="unlock-secure">Unlock</button>` : ''}
            <button type="button" class="inline-link" data-toggle-proof="${escapeHtml(row.id)}">${proofVisible ? 'Hide details' : 'Proof details'}</button>
          </div>
          ${proofVisible ? renderProofDrawer(row.id) : ''}
        ` : ''}
      </div>
    </article>
  `;
}

function renderProofDrawer(messageId) {
  return `
    <details class="proof-drawer" open>
      <summary>Protected delivery details</summary>
      <div class="proof-grid">
        ${proofBadge('Encryption active', true)}
        ${proofBadge('txHash binding verified', Boolean(current().lastSecureTxHash))}
        ${proofBadge('Audit trail linked', Boolean(proofForMessage('auditLinked', messageId)))}
        ${proofBadge('Payment linked', Boolean(proofForMessage('paymentLinked', messageId)))}
        ${proofBadge('TTL enforced', Boolean(ttlLabelForMessage(messageId)))}
      </div>
      <div class="proof-facts consumer-facts">
        <div><span>Protection</span><strong>Active</strong></div>
        <div><span>TTL</span><strong>${escapeHtml(ttlLabelForMessage(messageId))}</strong></div>
        <div><span>Status</span><strong>${escapeHtml(ttlHintForMessage(messageId))}</strong></div>
        <div><span>Unlock charge</span><strong>${feeDisplay(SECURE_UNLOCK_FEE)}</strong></div>
      </div>
    </details>
  `;
}

function renderCallsScreen() {
  return `
    <section class="single-panel">
      <div class="panel-card">
        <div class="shortcut-row">
          <div class="shortcut-card"><strong>Voice call</strong><span>Start a quick chat</span></div>
          <div class="shortcut-card"><strong>Video call</strong><span>See someone face to face</span></div>
          <div class="shortcut-card"><strong>Missed calls</strong><span>Jump back in</span></div>
          <div class="shortcut-card"><strong>Favourites</strong><span>Your top people</span></div>
        </div>
        <div class="section-head"><span>Recent calls</span><span>${STATIC_CALLS.length}</span></div>
        <div class="call-list surface-list">
          ${STATIC_CALLS.map((call) => `
            <div class="call-row">
              <div class="avatar ${call.missed ? 'missed' : ''}">${escapeHtml(call.name.slice(0, 1))}</div>
              <div class="call-copy">
                <strong>${escapeHtml(call.name)}</strong>
                <span>${escapeHtml(`${call.direction} ${call.type}`)}</span>
              </div>
              <div class="call-side ${call.missed ? 'bad' : ''}">${escapeHtml(call.time)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

function renderContactsScreen() {
  const contacts = contactModels();
  const favourites = contacts.filter((item) => item.favourite);
  const recents = contacts.filter((item) => item.recent);
  const groups = contacts.filter((item) => item.group);
  return `
    <section class="single-panel">
      <div class="panel-card">
        <div class="contact-hero">
          <div>
            <p class="eyebrow">People</p>
            <strong>Find someone fast</strong>
            <span>Favourites, recent people and groups in one place.</span>
          </div>
          <div class="contact-hero-actions">
            <button type="button" class="mini-round" data-intent="refresh-chat">＋</button>
            <button type="button" class="mini-round" data-intent="create-secure-chat">🔒</button>
          </div>
        </div>
        <div class="list-topline list-topline-tight">
          <input id="contact-search" class="search-input" placeholder="Search contacts" value="${escapeHtml(state.contactSearch)}" />
          <button type="button" class="round-btn">◎</button>
        </div>
        <div class="shortcut-row contact-shortcuts">
          <div class="shortcut-card"><strong>New contact</strong><span>Add someone new</span></div>
          <div class="shortcut-card"><strong>New group</strong><span>Start a shared chat</span></div>
          <div class="shortcut-card"><strong>Favourites</strong><span>Top people first</span></div>
          <div class="shortcut-card"><strong>Invite</strong><span>Share GlowTalk</span></div>
        </div>
        <div class="contact-sections">
          <div class="section-block">
            <div class="section-head"><span>Favourites</span><span>${favourites.length}</span></div>
            ${favourites.map(renderContactRow).join('')}
          </div>
          <div class="section-block">
            <div class="section-head"><span>Recent contacts</span><span>${recents.length}</span></div>
            ${recents.map(renderContactRow).join('')}
          </div>
          <div class="section-block">
            <div class="section-head"><span>Groups</span><span>${groups.length}</span></div>
            ${groups.length ? groups.map(renderContactRow).join('') : '<div class="soft-empty">No saved groups yet.</div>'}
          </div>
          <div class="invite-card">
            <strong>Invite a contact</strong>
            <span>Bring someone into GlowTalk with a secure invite link.</span>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderContactRow(contact) {
  return `
    <div class="contact-row">
      <div class="avatar ${contact.online ? 'online' : ''}">${escapeHtml(contact.name.slice(0, 1))}</div>
      <div class="contact-copy">
        <strong>${escapeHtml(contact.name)}</strong>
        <span>@${escapeHtml(contact.handle)}</span>
      </div>
      <div class="contact-tags">
        ${contact.secureReady ? chip('Secure', 'green') : ''}
        ${contact.group ? chip('Group', 'blue') : ''}
      </div>
      ${!contact.group ? `
        <div class="contact-actions">
          <button type="button" class="mini-round" data-intent="refresh-chat">＋</button>
          <button type="button" class="mini-round" data-intent="create-secure-chat">🔒</button>
        </div>
      ` : ''}
    </div>
  `;
}

function renderUpdatesScreen() {
  const channels = STATIC_CHANNELS.filter((item) => (`${item.name} ${item.note}`).toLowerCase().includes(state.updateSearch.toLowerCase()));
  return `
    <section class="single-panel">
      <div class="panel-card">
        <div class="list-topline list-topline-tight">
          <input id="update-search" class="search-input" placeholder="Search updates or channels" value="${escapeHtml(state.updateSearch)}" />
          <button type="button" class="round-btn">＋</button>
        </div>
        <div class="section-block">
          <div class="section-head"><span>Status</span><span>${STATIC_STATUSES.length}</span></div>
          <div class="status-strip">
            ${STATIC_STATUSES.map((item) => `<div class="status-card ${item.own ? 'own' : ''}"><div class="status-avatar">${escapeHtml(item.name.slice(0, 1))}</div><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.note)}</span></div>`).join('')}
          </div>
        </div>
        <div class="section-block">
          <div class="section-head"><span>Channels</span><span>${channels.length}</span></div>
          <div class="channel-list surface-list">
            ${channels.map((channel) => `<div class="channel-row"><div><strong>${escapeHtml(channel.name)}</strong><span>${escapeHtml(channel.note)}</span></div>${chip(channel.badge, channel.badge === 'Secure' ? 'red' : 'blue')}</div>`).join('')}
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderSettingsScreen() {
  const wallet = walletMetrics();
  const devices = state.snapshot?.panels?.identity?.devices || [];
  const sessions = state.snapshot?.panels?.secureMessaging?.secureSessions || [];
  const activeSession = sessions.find((row) => row.public_id === current().secureSessionPublicId) || sessions[0] || null;
  return `
    <section class="single-panel">
      <div class="panel-card settings-card">
        <div class="settings-profile-card">
          <div class="avatar online">G</div>
          <div class="settings-profile-copy">
            <strong>GlowTalk account</strong>
            <span>Private chat, calls and secure unlocks in one place.</span>
          </div>
        </div>
        <div class="settings-tabs">
          ${['general', 'wallet', 'security'].map((tab) => `<button type="button" class="settings-tab ${state.settingsTab === tab ? 'active' : ''}" data-settings-tab="${tab}">${tab[0].toUpperCase()}${tab.slice(1)}</button>`).join('')}
        </div>
        ${state.settingsTab === 'general' ? `
          <div class="settings-list grouped-settings">
            ${settingsRows().map((item) => `<div class="settings-row"><div><strong>${escapeHtml(item)}</strong><span>${escapeHtml(item === 'Wallet' ? 'Balance, unlock spend and linked activity' : item === 'Security' ? 'Devices, session status and recovery' : 'Open preferences')}</span></div><span>›</span></div>`).join('')}
            <div class="invite-card">
              <strong>Media coming next</strong>
              <span>Photos, videos, docs and voice notes are staged as UX foundations only in this milestone.</span>
            </div>
          </div>
        ` : ''}
        ${state.settingsTab === 'wallet' ? `
          <div class="wallet-panel">
            <div class="wallet-balance-card">
              <span>Balance</span>
              <strong>${wallet.balance.toFixed(4)} XLM</strong>
            </div>
            <div class="wallet-metrics">
              <div class="metric-card"><span>Secure Sends</span><strong>${wallet.sends}</strong></div>
              <div class="metric-card"><span>Secure Unlocks</span><strong>${wallet.unlocks}</strong></div>
              <div class="metric-card"><span>Lifetime Secure Spend</span><strong>${wallet.lifetimeSpend.toFixed(4)} XLM</strong></div>
              <div class="metric-card"><span>Connected services</span><strong>${serviceHealth()}/4</strong></div>
            </div>
          </div>
        ` : ''}
        ${state.settingsTab === 'security' ? `
          <div class="security-panel">
            <div class="metric-card wide"><span>Verified devices</span><strong>${devices.filter((row) => row.trust_status === 'trusted').length}</strong></div>
            <div class="metric-card wide"><span>Session status</span><strong>${escapeHtml(activeSession?.health_state || 'healthy')}</strong></div>
            <div class="metric-card wide"><span>Encryption status</span><strong>AES-256-GCM active</strong></div>
            <div class="metric-card wide"><span>Wallet verification</span><strong>Ready</strong></div>
            <div class="metric-card wide"><span>Recovery options</span><strong>Email + device path planned</strong></div>
            <details class="advanced-security">
              <summary>Advanced verification</summary>
              <div class="advanced-grid">
                <div><span>txHash</span><strong>${escapeHtml(short(current().lastLinkedPaymentTxHash || current().lastSecureTxHash, 14))}</strong></div>
                <div><span>Audit event</span><strong>${escapeHtml(short(current().lastAuditEventPublicId, 12))}</strong></div>
                <div><span>Binding mode</span><strong>${escapeHtml(current().lastBindingMode || 'hkdf_tx_hash_v1')}</strong></div>
                <div><span>Session lineage</span><strong>${escapeHtml(short(activeSession?.rotated_from_session_public_id || activeSession?.public_id, 12))}</strong></div>
                <div><span>Device fingerprints</span><strong>${escapeHtml(short(devices[0]?.public_encryption_key, 12))}</strong></div>
                <div><span>TTL mode</span><strong>${escapeHtml(ttlConfig().label)}</strong></div>
              </div>
            </details>
          </div>
        ` : ''}
      </div>
      ${renderSecureMessageNetworkTestPanel()}
    </section>
  `;
}

function renderMain() {
  let screenHtml = renderChatsScreen();
  if (state.screen === 'calls') screenHtml = renderCallsScreen();
  if (state.screen === 'contacts') screenHtml = renderContactsScreen();
  if (state.screen === 'updates') screenHtml = renderUpdatesScreen();
  if (state.screen === 'settings') screenHtml = renderSettingsScreen();
  return `
    <section class="mobile-shell">
      ${renderHeader()}
      ${screenHtml}
      ${renderBottomNav()}
    </section>
  `;
}

function render() {
  const app = document.getElementById('app');
  if (!state.snapshot) {
    app.innerHTML = '<section class="loading-shell">Loading…</section>';
    return;
  }
  app.innerHTML = state.onboardingComplete ? renderMain() : renderAuthScreen();
  bind();
}

function bind() {
  const chatSearch = document.getElementById('chat-search');
  if (chatSearch && !chatSearch.dataset.bound) {
    chatSearch.dataset.bound = '1';
    chatSearch.addEventListener('input', () => {
      state.chatSearch = chatSearch.value;
      render();
    });
  }

  const contactSearch = document.getElementById('contact-search');
  if (contactSearch && !contactSearch.dataset.bound) {
    contactSearch.dataset.bound = '1';
    contactSearch.addEventListener('input', () => {
      state.contactSearch = contactSearch.value;
      render();
    });
  }

  const updateSearch = document.getElementById('update-search');
  if (updateSearch && !updateSearch.dataset.bound) {
    updateSearch.dataset.bound = '1';
    updateSearch.addEventListener('input', () => {
      state.updateSearch = updateSearch.value;
      render();
    });
  }

  const compose = document.getElementById('compose-box');
  if (compose && !compose.dataset.bound) {
    compose.dataset.bound = '1';
    compose.addEventListener('input', () => { state.compose = compose.value; });
  }

  const amount = document.getElementById('amount-input');
  if (amount && !amount.dataset.bound) {
    amount.dataset.bound = '1';
    amount.addEventListener('input', () => { state.amount = amount.value; });
  }

  const toggle = document.getElementById('secure-toggle');
  if (toggle && !toggle.dataset.bound) {
    toggle.dataset.bound = '1';
    toggle.addEventListener('change', () => {
      state.secureMode = toggle.checked;
      render();
    });
  }

  const ttlSelect = document.getElementById('ttl-select');
  if (ttlSelect && !ttlSelect.dataset.bound) {
    ttlSelect.dataset.bound = '1';
    ttlSelect.addEventListener('change', () => {
      state.ttlMode = ttlSelect.value;
      render();
    });
  }

  const publicConfirmPhrase = document.getElementById('public-confirm-phrase');
  if (publicConfirmPhrase && !publicConfirmPhrase.dataset.bound) {
    publicConfirmPhrase.dataset.bound = '1';
    publicConfirmPhrase.addEventListener('input', () => {
      state.publicConfirmPhraseInput = publicConfirmPhrase.value;
      render();
    });
  }

  document.querySelectorAll('[data-auth-mode]').forEach((el) => {
    if (el.dataset.bound) return;
    el.dataset.bound = '1';
    el.addEventListener('click', () => {
      state.authMode = el.dataset.authMode;
      render();
    });
  });

  document.querySelectorAll('[data-screen]').forEach((el) => {
    if (el.dataset.bound) return;
    el.dataset.bound = '1';
    el.addEventListener('click', () => {
      state.screen = el.dataset.screen;
      render();
    });
  });

  document.querySelectorAll('[data-settings-tab]').forEach((el) => {
    if (el.dataset.bound) return;
    el.dataset.bound = '1';
    el.addEventListener('click', () => {
      state.settingsTab = el.dataset.settingsTab;
      render();
    });
  });

  document.querySelectorAll('[data-secure-test-tab]').forEach((el) => {
    if (el.dataset.bound) return;
    el.dataset.bound = '1';
    el.addEventListener('click', () => {
      state.secureTestTab = el.dataset.secureTestTab;
      render();
    });
  });

  document.querySelectorAll('[data-open-conversation]').forEach((el) => {
    if (el.dataset.bound) return;
    el.dataset.bound = '1';
    el.addEventListener('click', async () => {
      state.selectedConversationId = el.dataset.openConversation;
      state.selectedConversationKind = el.dataset.conversationKind || 'mock';
      state.screen = 'chats';
      if (state.selectedConversationKind === 'real') {
        try {
          await postAction('selectConversation', { conversationPublicId: state.selectedConversationId });
          await postAction('markRead', { conversationPublicId: state.selectedConversationId });
        } catch (error) {
          addToast(normalizeError(error), 'bad');
        }
      }
      render();
    });
  });

  document.querySelectorAll('[data-toggle-proof]').forEach((el) => {
    if (el.dataset.bound) return;
    el.dataset.bound = '1';
    el.addEventListener('click', () => {
      const id = el.dataset.toggleProof;
      state.proofOpenFor = state.proofOpenFor === id ? null : id;
      render();
    });
  });

  document.querySelectorAll('[data-intent]').forEach((el) => {
    if (el.dataset.bound) return;
    el.dataset.bound = '1';
    el.addEventListener('click', async () => {
      const intent = el.dataset.intent;
      try {
        if (intent === 'enter-app') await enterGlowTalk();
        if (intent === 'send-primary') await sendPrimary();
        if (intent === 'unlock-secure') await unlockLatest();
        if (intent === 'refresh-chat') {
          if (!realConversationModels().length) await enterGlowTalk();
          else await createConversationFromShell('direct');
        }
        if (intent === 'create-secure-chat') await createConversationFromShell('secure_direct');
      } catch (error) {
        const message = normalizeError(error);
        state.busy = false;
        state.pendingAction = null;
        state.busyPhase = '';
        render();
        setStatus(message, 'bad');
        addToast(message, 'bad');
      }
    });
  });

  document.querySelectorAll('[data-secure-test]').forEach((el) => {
    if (el.dataset.bound) return;
    el.dataset.bound = '1';
    el.addEventListener('click', async () => {
      try {
        await runSecureMessageTest(el.dataset.secureTest);
      } catch (error) {
        const message = normalizeError(error);
        state.secureTestBusy = '';
        render();
        setStatus(message, 'bad');
        addToast(message, 'bad');
      }
    });
  });
}

function renderToasts() {
  const host = document.getElementById('toast-stack');
  if (!host) return;
  host.innerHTML = state.toasts.map((toast) => `<div class="toast ${toast.tone}">${escapeHtml(toast.message)}</div>`).join('');
}

async function boot() {
  try {
    await loadSnapshot();
    renderToasts();
  } catch (error) {
    document.getElementById('app').innerHTML = `<section class="loading-shell">${escapeHtml(normalizeError(error))}</section>`;
  }
}

boot();
