export type User = {
  publicId: string;
  username: string;
  displayName: string;
};

export type LoginInput = { emailOrUsername: string; password: string };
export type RegisterInput = {
  email: string;
  username: string;
  displayName: string;
  password: string;
};

export type Profile = {
  username: string;
  displayName: string;
  profilePhotoUrl: string | null;
  bio: string | null;
  statusText: string | null;
  discoverability: 'public' | 'contacts_only' | 'private' | 'nobody';
};

export type ProfileUpdate = Partial<
  Pick<Profile, 'displayName' | 'profilePhotoUrl' | 'bio' | 'statusText'>
>;
export type ContactDirection = 'incoming' | 'outgoing';

export type ContactRequest = {
  id: number;
  senderUserPublicId: string;
  recipientUserPublicId: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: string;
  respondedAt: string | null;
  direction: ContactDirection;
  counterpartyUserPublicId: string;
  counterpartyProfile: Profile | null;
};

export type Contact = {
  id: number;
  ownerUserPublicId: string;
  contactUserPublicId: string;
  nickname: string | null;
  status: 'active';
  favourite: boolean;
  muted: boolean;
  blocked: boolean;
  createdAt: string;
  updatedAt: string;
  profile: Profile | null;
};

export type SendMessageInput = {
  /** A pre-existing direct conversation's public ID. */
  conversationId: string;
  recipientUserPublicId: string;
  body: string;
};

export type MessageReceipt = { id: number; publicId: string };
export type PlainMessage = MessageReceipt & {
  conversationPublicId: string;
  senderUserPublicId: string;
  recipientUserPublicId: string;
  body: string;
  createdAt: string;
};
export type PollInput = { sinceId?: number; limit?: number };
export type MessagePage = { messages: PlainMessage[]; nextSinceId: number };

type ErrorKind =
  | 'config'
  | 'session'
  | 'input'
  | 'network'
  | 'http'
  | 'protocol';
const errorMessages: Record<ErrorKind, string> = {
  config: 'A valid Micro origin and transport are required.',
  session: 'A current sign-in is required.',
  input: 'Invalid Micro API input.',
  network: 'Could not reach Micro.',
  http: 'Micro rejected the request.',
  protocol: 'Micro returned an unexpected response.',
};

export class MicroApiError extends Error {
  constructor(readonly kind: ErrorKind, readonly status?: number) {
    super(errorMessages[kind]);
    this.name = 'MicroApiError';
  }
}

export type JsonObject = Record<string, unknown>;
export type Session = { user: User; accessToken: string; refreshToken: string };

export function object(value: unknown): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new MicroApiError('protocol');
  }
  return value as JsonObject;
}

function nonempty(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new MicroApiError('protocol');
  }
  return value;
}

function parseDisplayName(value: unknown): string {
  // Micro stores and returns display names without trimming them.
  if (typeof value !== 'string' || value.length === 0) {
    throw new MicroApiError('protocol');
  }
  return value;
}

export function parseUser(value: unknown): User {
  const row = object(value);
  return {
    publicId: nonempty(row.publicId),
    username: nonempty(row.username),
    displayName: parseDisplayName(row.displayName),
  };
}

export function parseSession(row: JsonObject): Session {
  return {
    user: parseUser(row.user),
    accessToken: nonempty(row.accessToken),
    refreshToken: nonempty(row.refreshToken),
  };
}

function nullableText(value: unknown): string | null {
  if (value !== null && typeof value !== 'string') {
    throw new MicroApiError('protocol');
  }
  return value;
}

function positiveId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new MicroApiError('protocol');
  }
  return value;
}

function flag(value: unknown): boolean {
  if (typeof value !== 'boolean') {
    throw new MicroApiError('protocol');
  }
  return value;
}

function oneOf<T extends string>(value: unknown, choices: readonly T[]): T {
  const match = choices.find(choice => choice === value);
  if (match === undefined) {
    throw new MicroApiError('protocol');
  }
  return match;
}

export function parseList<T>(value: unknown, parse: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) {
    throw new MicroApiError('protocol');
  }
  return value.map(parse);
}

export function parseProfile(value: unknown): Profile {
  const row = object(value);
  return {
    username: nonempty(row.username),
    displayName: parseDisplayName(row.displayName),
    profilePhotoUrl: nullableText(row.profilePhotoUrl),
    bio: nullableText(row.bio),
    statusText: nullableText(row.statusText),
    discoverability: oneOf(row.discoverability, [
      'public',
      'contacts_only',
      'private',
      'nobody',
    ]),
  };
}

export function parseContactRequest(value: unknown): ContactRequest {
  const row = object(value);
  return {
    id: positiveId(row.id),
    senderUserPublicId: nonempty(row.senderUserPublicId),
    recipientUserPublicId: nonempty(row.recipientUserPublicId),
    status: oneOf(row.status, ['pending', 'accepted', 'rejected', 'cancelled']),
    createdAt: nonempty(row.createdAt),
    respondedAt: nullableText(row.respondedAt),
    direction: oneOf(row.direction, ['incoming', 'outgoing']),
    counterpartyUserPublicId: nonempty(row.counterpartyUserPublicId),
    counterpartyProfile:
      row.counterpartyProfile === null
        ? null
        : parseProfile(row.counterpartyProfile),
  };
}

export function parseContact(value: unknown): Contact {
  const row = object(value);
  return {
    id: positiveId(row.id),
    ownerUserPublicId: nonempty(row.ownerUserPublicId),
    contactUserPublicId: nonempty(row.contactUserPublicId),
    nickname: nullableText(row.nickname),
    status: oneOf(row.status, ['active']),
    favourite: flag(row.favourite),
    muted: flag(row.muted),
    blocked: flag(row.blocked),
    createdAt: nonempty(row.createdAt),
    updatedAt: nonempty(row.updatedAt),
    profile: row.profile === null ? null : parseProfile(row.profile),
  };
}

export function validateUsername(username: string) {
  if (
    typeof username !== 'string' ||
    username !== username.trim() ||
    !/^[A-Za-z0-9][A-Za-z0-9_]{1,30}[A-Za-z0-9]$/.test(username)
  ) {
    throw new MicroApiError('input');
  }
}

export function validatePublicId(id: string) {
  if (
    typeof id !== 'string' ||
    id.length !== 36 ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)
  ) {
    throw new MicroApiError('input');
  }
}

export function parseMessageReceipt(value: unknown): MessageReceipt {
  const row = object(value);
  return { id: positiveId(row.id), publicId: nonempty(row.publicId) };
}

export function parseMessagePage(
  value: unknown,
  userId: string,
  sinceId: number,
  limit: number,
  conversationId?: string,
): MessagePage {
  if (!Array.isArray(value) || value.length > limit) {
    throw new MicroApiError('protocol');
  }
  const messages: PlainMessage[] = [];
  let nextSinceId = sinceId;
  for (const item of value) {
    const row = object(item);
    const id = positiveId(row.id);
    const belongsToScope = conversationId === undefined
      ? row.recipient === userId
      : row.conversationPublicId === conversationId &&
        (row.recipient === userId || row.sender === userId);
    if (id <= nextSinceId || !belongsToScope) {
      throw new MicroApiError('protocol');
    }
    nextSinceId = id;
    const messageType = nonempty(row.message_type);
    const encryptionMode = nonempty(row.encryption_mode);
    const secureMode = nullableText(row.secureMode);
    const deleted = flag(row.deletedForEveryone);
    if (
      messageType !== 'text' ||
      encryptionMode !== 'plaintext' ||
      secureMode !== null ||
      deleted
    ) {
      continue;
    }
    if (typeof row.body !== 'string') {
      throw new MicroApiError('protocol');
    }
    messages.push({
      id,
      publicId: nonempty(row.publicId),
      conversationPublicId: nonempty(row.conversationPublicId),
      senderUserPublicId: nonempty(row.sender),
      recipientUserPublicId: nonempty(row.recipient),
      body: row.body,
      createdAt: nonempty(row.created_at),
    });
  }
  return { messages, nextSinceId };
}
