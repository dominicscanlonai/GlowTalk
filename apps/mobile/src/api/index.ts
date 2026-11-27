import {
  MicroApiError,
  object,
  parseUser,
  parseSession,
  parseList,
  parseProfile,
  parseContactRequest,
  parseContact,
  validateUsername,
  validatePublicId,
  parseMessageReceipt,
  parseMessagePage,
} from './protocol';
import type {
  Contact,
  ContactDirection,
  ContactRequest,
  JsonObject,
  LoginInput,
  MessagePage,
  MessageReceipt,
  PollInput,
  Profile,
  ProfileUpdate,
  RegisterInput,
  SendMessageInput,
  Session,
  User,
} from './protocol';

export { MicroApiError } from './protocol';
export type {
  Contact,
  ContactDirection,
  ContactRequest,
  LoginInput,
  MessagePage,
  MessageReceipt,
  PlainMessage,
  PollInput,
  Profile,
  ProfileUpdate,
  RegisterInput,
  SendMessageInput,
  User,
} from './protocol';

type FetchRequest = {
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: string;
  credentials: 'omit';
  redirect: 'error';
};

/** Supply a transport verified to honor credential omission and reject redirects. */
export type MicroFetch = (
  url: string,
  request: FetchRequest,
) => Promise<{ status: number; json(): Promise<unknown> }>;

export type MicroConfig = {
  origin: string;
  fetch: MicroFetch;
  /** Development fixtures only; permits HTTP on a literal loopback address. */
  allowLoopbackHttp?: boolean;
  refreshOnUnauthorized?: boolean;
};

export type DirectConversation = {
  publicId: string;
  peerId: string;
  displayName: string;
  preview?: string;
};

function configuredOrigin(config: MicroConfig): string {
  // Keep this independent of React Native's partial URL implementation.
  const match =
    /^(https?):\/\/([a-z0-9.-]+|\[::1\])(?::([1-9]\d{0,4}))?\/?$/i.exec(
      config.origin,
    );
  if (
    !match ||
    match[0] !== config.origin ||
    typeof config.fetch !== 'function'
  ) {
    throw new MicroApiError('config');
  }
  const [, scheme, host, port] = match;
  const loopback = host === '127.0.0.1' || host === '[::1]';
  const validHost =
    loopback ||
    (host.length <= 253 &&
      host
        .split('.')
        .every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)));
  if (
    !validHost ||
    (port && Number(port) > 65535) ||
    (scheme.toLowerCase() === 'http' &&
      !(config.allowLoopbackHttp === true && loopback))
  ) {
    throw new MicroApiError('config');
  }
  return config.origin.replace(/\/$/, '');
}

/** This client holds credentials in memory only; it does not persist them. */
export function createMicroApi(config: MicroConfig) {
  const origin = configuredOrigin(config);
  const fetch = config.fetch;
  let session: Session | undefined;
  let signInAttempt = 0;
  const inFlightRefreshes = new WeakMap<Session, Promise<User>>();

  function requireSession(): Session {
    if (!session) {
      throw new MicroApiError('session');
    }
    return session;
  }

  async function request(path: string, body?: JsonObject, bearer?: string) {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (bearer) {
      headers.Authorization = `Bearer ${bearer}`;
    }
    const init: FetchRequest = {
      method: 'GET',
      headers,
      credentials: 'omit',
      redirect: 'error',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.method = 'POST';
      init.body = JSON.stringify(body);
    }
    let response: Awaited<ReturnType<MicroFetch>>;
    try {
      response = await fetch(`${origin}${path}`, init);
    } catch {
      throw new MicroApiError('network');
    }
    if (response.status < 200 || response.status >= 300) {
      throw new MicroApiError('http', response.status);
    }
    let value: unknown;
    try {
      value = await response.json();
    } catch {
      throw new MicroApiError('protocol');
    }
    const row = object(value);
    if (row.ok !== true) {
      throw new MicroApiError('protocol');
    }
    return row;
  }

  async function signIn(
    path: '/auth/login' | '/auth/register',
    body: JsonObject,
  ) {
    const attempt = ++signInAttempt;
    const next = parseSession(await request(path, body));
    if (attempt !== signInAttempt) {
      throw new MicroApiError('session');
    }
    session = next;
    return { ...next.user };
  }

  async function refreshSession(current: Session): Promise<User> {
    const { refreshToken } = current;
    const next = parseSession(await request('/auth/refresh', { refreshToken }));
    if (session !== current) {
      throw new MicroApiError('session');
    }
    if (next.user.publicId !== current.user.publicId) {
      throw new MicroApiError('protocol');
    }
    // Keep the session identity stable for requests already in flight.
    Object.assign(current, next);
    return next.user;
  }

  async function refreshOnce(current: Session): Promise<User> {
    let pending = inFlightRefreshes.get(current);
    if (!pending) {
      pending = refreshSession(current).finally(() => {
        inFlightRefreshes.delete(current);
      });
      inFlightRefreshes.set(current, pending);
    }
    const user = await pending;
    if (session !== current) {
      throw new MicroApiError('session');
    }
    return user;
  }

  async function signedRequest(
    current: Session,
    path: string,
    body?: JsonObject,
  ) {
    const accessToken = current.accessToken;
    let row;
    try {
      row = await request(path, body, accessToken);
    } catch (error) {
      if (!config.refreshOnUnauthorized || !(error instanceof MicroApiError) ||
          error.status !== 401 || session !== current) {
        throw error;
      }
      if (current.accessToken === accessToken) {
        await refreshOnce(current);
      }
      row = await request(path, body, current.accessToken);
    }
    if (session !== current) {
      throw new MicroApiError('session');
    }
    return row;
  }

  function messagePageQuery(sinceId: number, limit: number) {
    if (
      !Number.isSafeInteger(sinceId) || sinceId < 0 ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 200
    ) {
      throw new MicroApiError('input');
    }
    return `sinceId=${sinceId}&limit=${limit}`;
  }

  return {
    async login({ emailOrUsername, password }: LoginInput): Promise<User> {
      return signIn('/auth/login', { emailOrUsername, password });
    },
    async register({
      email,
      username,
      displayName,
      password,
    }: RegisterInput): Promise<User> {
      return signIn('/auth/register', {
        email,
        username,
        displayName,
        password,
      });
    },
    async refresh(): Promise<User> {
      return { ...await refreshOnce(requireSession()) };
    },
    async logout(): Promise<void> {
      const current = session;
      session = undefined;
      signInAttempt += 1;
      if (current) {
        const row = await request(
          '/auth/logout',
          { refreshToken: current.refreshToken },
          current.accessToken,
        );
        if (row.loggedOut !== true) {
          throw new MicroApiError('protocol');
        }
      }
    },
    async me(): Promise<User> {
      return parseUser(
        (await signedRequest(requireSession(), '/auth/me')).user,
      );
    },
    async profileByUsername(username: string): Promise<Profile> {
      validateUsername(username);
      const path = `/profile/${encodeURIComponent(username)}`;
      const row = session
        ? await signedRequest(session, path)
        : await request(path);
      return parseProfile(row.profile);
    },
    async updateProfile({
      displayName,
      profilePhotoUrl,
      bio,
      statusText,
    }: ProfileUpdate): Promise<Profile> {
      const row = await signedRequest(requireSession(), '/profile/update', {
        displayName,
        profilePhotoUrl,
        bio,
        statusText,
      });
      return parseProfile(row.profile);
    },
    async requestContact({
      recipientUsername,
    }: {
      recipientUsername: string;
    }): Promise<ContactRequest> {
      validateUsername(recipientUsername);
      const row = await signedRequest(requireSession(), '/contacts/request', {
        recipientUsername,
      });
      return parseContactRequest(row.contactRequest);
    },
    async listContactRequests(
      direction: ContactDirection,
    ): Promise<ContactRequest[]> {
      if (direction !== 'incoming' && direction !== 'outgoing') {
        throw new MicroApiError('input');
      }
      const row = await signedRequest(
        requireSession(),
        `/contacts/requests/${direction}`,
      );
      return parseList(row.contactRequests, parseContactRequest);
    },
    async acceptContactRequest(id: number): Promise<ContactRequest> {
      if (!Number.isSafeInteger(id) || id <= 0) {
        throw new MicroApiError('input');
      }
      const row = await signedRequest(
        requireSession(),
        '/contacts/request/accept',
        { id },
      );
      return parseContactRequest(row.contactRequest);
    },
    async listContacts(): Promise<Contact[]> {
      const row = await signedRequest(requireSession(), '/contacts');
      return parseList(row.contacts, parseContact);
    },
    async listDirectConversations(): Promise<DirectConversation[]> {
      const row = await signedRequest(requireSession(), '/conversations?type=direct');
      return parseList(row.conversations, value => {
        const conversation = object(value);
        if (conversation.type !== 'direct' || conversation.activeMemberCount !== 2) {
          return null;
        }
        const peer = object(object(conversation.direct).peer);
        const ux = object(conversation.ux);
        if (typeof conversation.publicId !== 'string' || typeof peer.userPublicId !== 'string') {
          throw new MicroApiError('protocol');
        }
        const profile = peer.profile === null ? null : parseProfile(peer.profile);
        return {
          publicId: conversation.publicId,
          peerId: peer.userPublicId,
          displayName: profile?.displayName ?? 'GlowTalk contact',
          preview: ux.lastMessageType === 'text' && typeof ux.lastMessagePreview === 'string'
            ? ux.lastMessagePreview : undefined,
        };
      }).filter(item => item !== null);
    },
    async openDirectConversation(recipientUserPublicId: string): Promise<string> {
      validatePublicId(recipientUserPublicId);
      const current = requireSession();
      const row = await signedRequest(current, '/conversation/create', {
        type: 'direct',
        createdByUserId: current.user.publicId,
        recipientUserPublicId,
      });
      const publicId = object(row.conversation).publicId;
      if (typeof publicId !== 'string') {
        throw new MicroApiError('protocol');
      }
      try {
        validatePublicId(publicId);
      } catch {
        throw new MicroApiError('protocol');
      }
      return publicId;
    },
    async listConversationMessages(
      conversationId: string,
      {sinceId = 0, limit = 50}: PollInput = {},
    ): Promise<MessagePage> {
      validatePublicId(conversationId);
      const query = messagePageQuery(sinceId, limit);
      const current = requireSession();
      const row = await signedRequest(current, `/conversation/${conversationId}/messages?${query}`);
      return parseMessagePage(row.messages, current.user.publicId, sinceId, limit, conversationId);
    },
    async sendMessage({
      conversationId,
      recipientUserPublicId,
      body,
    }: SendMessageInput): Promise<MessageReceipt> {
      validatePublicId(conversationId);
      validatePublicId(recipientUserPublicId);
      if (typeof body !== 'string' || !body.trim() || body.length > 4000) {
        throw new MicroApiError('input');
      }
      const current = requireSession();
      const row = await signedRequest(current, '/message/send', {
        conversationId,
        sender: current.user.publicId,
        recipient: recipientUserPublicId,
        body,
        messageType: 'text',
        encryptionMode: 'plaintext',
      });
      return parseMessageReceipt(row.message);
    },
    /** One inbox page, not a recurring poller or conversation history. */
    async pollMessages({
      sinceId = 0,
      limit = 50,
    }: PollInput = {}): Promise<MessagePage> {
      const page = messagePageQuery(sinceId, limit);
      const current = requireSession();
      const recipient = current.user.publicId;
      const query = `recipient=${encodeURIComponent(
        recipient,
      )}&${page}`;
      const row = await signedRequest(current, `/message/poll?${query}`);
      return parseMessagePage(row.messages, recipient, sinceId, limit);
    },
  };
}

export type MicroApi = ReturnType<typeof createMicroApi>;
