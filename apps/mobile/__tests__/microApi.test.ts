import { createMicroApi } from '../src/api';
import type { MicroFetch } from '../src/api';

const origin = 'https://micro.example.test';
const user = {
  publicId: 'alice-id',
  username: 'alice',
  displayName: 'Alice',
};
const login = { emailOrUsername: 'alice', password: 'fixture-password' };
const authResponse = {
  user: { ...user, internalField: 'not a mobile field' },
  accessToken: 'fixture-access',
  refreshToken: 'fixture-refresh',
};

function response(data: object, status = 200) {
  return { status, json: async () => data };
}

function deferredResponse() {
  let resolve!: (value: ReturnType<typeof response>) => void;
  const promise = new Promise<ReturnType<typeof response>>(finish => {
    resolve = finish;
  });
  return { promise, resolve };
}

function setup() {
  const fetch = jest.fn<ReturnType<MicroFetch>, Parameters<MicroFetch>>();
  const api = createMicroApi({ origin, fetch });
  return { api, fetch };
}

describe('Micro API (mocked transport; no backend requests)', () => {
  it('requires a credential-free HTTPS origin or explicitly enabled loopback HTTP', () => {
    const fetch = jest.fn();
    for (const invalid of [
      '',
      '/api',
      'http://micro.example.test',
      'http://127.0.0.1:3100',
      'https://name:password@micro.example.test',
      'https://micro.example.test/api',
      'https://micro.example.test?query',
    ]) {
      expect(() => createMicroApi({ origin: invalid, fetch })).toThrow();
    }
    expect(() =>
      createMicroApi({
        origin: 'http://micro.example.test',
        fetch,
        allowLoopbackHttp: true,
      }),
    ).toThrow();
    expect(() =>
      createMicroApi({
        origin: 'http://127.0.0.1:3100',
        fetch,
        allowLoopbackHttp: true,
      }),
    ).not.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses the login token for me and keeps each client session in memory', async () => {
    const { api, fetch } = setup();
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockResolvedValueOnce(response({ ok: true, user }));

    await expect(api.login(login)).resolves.toEqual(user);
    expect(fetch).toHaveBeenNthCalledWith(1, `${origin}/auth/login`, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(login),
    });
    await expect(api.me()).resolves.toEqual(user);
    expect(fetch).toHaveBeenNthCalledWith(2, `${origin}/auth/me`, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer fixture-access',
      },
    });
    const other = setup();
    await expect(other.api.me()).rejects.toMatchObject({ kind: 'session' });
    expect(other.fetch).not.toHaveBeenCalled();
  });

  it('refreshes an expired access token before retrying an authorized request', async () => {
    const fetch = jest.fn<ReturnType<MicroFetch>, Parameters<MicroFetch>>();
    const api = createMicroApi({ origin, fetch, refreshOnUnauthorized: true });
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockResolvedValueOnce(response({ ok: false }, 401));
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse, accessToken: 'renewed-access' }));
    fetch.mockResolvedValueOnce(response({ ok: true, user }));

    await api.login(login);
    await expect(api.me()).resolves.toEqual(user);
    expect(fetch).toHaveBeenNthCalledWith(3, `${origin}/auth/refresh`, expect.objectContaining({
      body: JSON.stringify({ refreshToken: authResponse.refreshToken }),
    }));
    expect(fetch).toHaveBeenNthCalledWith(4, `${origin}/auth/me`, expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer renewed-access' }),
    }));
  });

  it('preserves a whitespace-only display name in a signed-in user', async () => {
    const { api, fetch } = setup();
    const existingUser = { ...user, displayName: ' \t ' };
    fetch.mockResolvedValueOnce(
      response({ ok: true, ...authResponse, user: existingUser }),
    );
    fetch.mockResolvedValueOnce(response({ ok: true, user: existingUser }));

    await expect(api.login(login)).resolves.toEqual(existingUser);
    await expect(api.me()).resolves.toEqual(existingUser);
  });

  it('preserves a whitespace-only display name in a public profile', async () => {
    const { api, fetch } = setup();
    const profile = {
      username: user.username,
      displayName: ' \t ',
      profilePhotoUrl: null,
      bio: null,
      statusText: null,
      discoverability: 'public',
    };
    fetch.mockResolvedValueOnce(response({ ok: true, profile }));

    await expect(api.profileByUsername(user.username)).resolves.toEqual(
      profile,
    );
  });

  it.each(['', null])(
    'rejects a malformed display name (%p)',
    async displayName => {
      const { api, fetch } = setup();
      fetch.mockResolvedValueOnce(
        response({ ok: true, ...authResponse, user: { ...user, displayName } }),
      );

      await expect(api.login(login)).rejects.toMatchObject({
        kind: 'protocol',
      });
    },
  );

  it('registers with Micro, refreshes explicitly, then logs out', async () => {
    const { api, fetch } = setup();
    const registration = {
      email: 'alice@example.test',
      ...login,
      username: 'alice',
      displayName: 'Alice',
    };
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }, 201));
    fetch.mockResolvedValueOnce(
      response({ ok: true, ...authResponse, accessToken: 'new-access' }),
    );
    fetch.mockResolvedValueOnce(response({ ok: true, loggedOut: true }));

    await expect(api.register(registration)).resolves.toEqual(user);
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      `${origin}/auth/register`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          email: registration.email,
          username: 'alice',
          displayName: 'Alice',
          password: login.password,
        }),
      }),
    );
    await expect(api.refresh()).resolves.toEqual(user);
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      `${origin}/auth/refresh`,
      expect.objectContaining({
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken: 'fixture-refresh' }),
      }),
    );
    await expect(api.logout()).resolves.toBeUndefined();
    expect(fetch).toHaveBeenNthCalledWith(
      3,
      `${origin}/auth/logout`,
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer new-access',
        }),
        body: JSON.stringify({ refreshToken: 'fixture-refresh' }),
      }),
    );
    await expect(api.me()).rejects.toMatchObject({ kind: 'session' });
  });

  it('shares one refresh for overlapping calls in the same session', async () => {
    const { api, fetch } = setup();
    const reply = deferredResponse();
    const refreshedUser = { ...user, displayName: 'Updated Alice' };
    const refreshed = response({
      ok: true,
      ...authResponse,
      user: refreshedUser,
      accessToken: 'fixture-rotated-access',
      refreshToken: 'fixture-rotated-refresh',
    });
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockReturnValue(reply.promise);
    await api.login(login);

    const first = api.refresh();
    const second = api.refresh();
    reply.resolve(refreshed);
    await expect(Promise.all([first, second])).resolves.toEqual([
      refreshedUser,
      refreshedUser,
    ]);
    expect(fetch).toHaveBeenCalledTimes(2);

    fetch.mockResolvedValueOnce(response({ ok: true, user: refreshedUser }));
    await api.me();
    expect(fetch).toHaveBeenLastCalledWith(
      `${origin}/auth/me`,
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer fixture-rotated-access',
        }),
      }),
    );

    fetch.mockResolvedValueOnce(refreshed);
    await api.refresh();
    expect(fetch).toHaveBeenLastCalledWith(
      `${origin}/auth/refresh`,
      expect.objectContaining({
        body: JSON.stringify({ refreshToken: 'fixture-rotated-refresh' }),
      }),
    );
  });

  it('allows a new refresh after the shared attempt fails', async () => {
    const { api, fetch } = setup();
    const reply = deferredResponse();
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockReturnValue(reply.promise);
    await api.login(login);

    const first = api.refresh();
    const second = api.refresh();
    reply.resolve(response({}, 503));
    await Promise.all(
      [first, second].map(pending =>
        expect(pending).rejects.toMatchObject({ kind: 'http', status: 503 }),
      ),
    );
    expect(fetch).toHaveBeenCalledTimes(2);

    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    await expect(api.refresh()).resolves.toEqual(user);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps the local session logged out when a shared refresh completes', async () => {
    const { api, fetch } = setup();
    const reply = deferredResponse();
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockImplementation(url => {
      if (url === `${origin}/auth/logout`) {
        return Promise.resolve(response({ ok: true, loggedOut: true }));
      }
      return reply.promise;
    });
    await api.login(login);

    const first = api.refresh();
    const second = api.refresh();
    await api.logout();
    reply.resolve(response({ ok: true, ...authResponse }));
    await Promise.all(
      [first, second].map(pending =>
        expect(pending).rejects.toMatchObject({ kind: 'session' }),
      ),
    );
    await expect(api.me()).rejects.toMatchObject({ kind: 'session' });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps the replacement session refresh separate even for the same user', async () => {
    const { api, fetch } = setup();
    const oldReply = deferredResponse();
    const newReply = deferredResponse();
    const replacement = {
      ...authResponse,
      refreshToken: 'fixture-replacement-refresh',
    };
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockReturnValueOnce(oldReply.promise);
    fetch.mockResolvedValueOnce(response({ ok: true, ...replacement }));
    fetch.mockReturnValue(newReply.promise);
    await api.login(login);
    const oldRefresh = api.refresh();
    await api.login(login);

    const newRefresh = api.refresh();
    oldReply.resolve(response({ ok: true, ...authResponse }));
    await expect(oldRefresh).rejects.toMatchObject({ kind: 'session' });

    const joined = api.refresh();
    newReply.resolve(response({ ok: true, ...replacement }));
    await expect(Promise.all([newRefresh, joined])).resolves.toEqual([
      user,
      user,
    ]);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(fetch).toHaveBeenLastCalledWith(
      `${origin}/auth/refresh`,
      expect.objectContaining({
        body: JSON.stringify({ refreshToken: replacement.refreshToken }),
      }),
    );
  });

  it('drops the local session even if remote logout fails', async () => {
    const { api, fetch } = setup();
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockRejectedValueOnce(new Error('offline'));
    await api.login(login);
    await expect(api.logout()).rejects.toMatchObject({ kind: 'network' });
    await expect(api.me()).rejects.toMatchObject({ kind: 'session' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('does not restore the session from a sign-in response after logout', async () => {
    const { api, fetch } = setup();
    let finishLogin!: (value: ReturnType<typeof response>) => void;
    fetch.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishLogin = resolve;
        }),
    );
    const pending = api.login(login);
    await api.logout();
    finishLogin(response({ ok: true, ...authResponse }));
    await expect(pending).rejects.toMatchObject({ kind: 'session' });
    await expect(api.me()).rejects.toMatchObject({ kind: 'session' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not turn a network failure or a data-only envelope into a session', async () => {
    const { api, fetch } = setup();
    fetch.mockRejectedValueOnce(new Error('fixture detail not for display'));
    fetch.mockResolvedValueOnce(response({ ok: true, data: authResponse }));
    await expect(api.login(login)).rejects.toMatchObject({ kind: 'network' });
    await expect(api.login(login)).rejects.toMatchObject({ kind: 'protocol' });
    await expect(api.me()).rejects.toMatchObject({ kind: 'session' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('reads profiles by username and sends only supported profile fields', async () => {
    const { api, fetch } = setup();
    const profile = {
      username: 'alice',
      displayName: 'Alice',
      profilePhotoUrl: null,
      bio: null,
      statusText: null,
      discoverability: 'public',
    };
    fetch.mockResolvedValueOnce(response({ ok: true, profile }));
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockResolvedValueOnce(
      response({
        ok: true,
        profile: { ...profile, bio: 'Hello', internal: true },
      }),
    );

    await expect(api.profileByUsername('alice')).resolves.toEqual(profile);
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      `${origin}/profile/alice`,
      expect.objectContaining({
        method: 'GET',
        headers: { Accept: 'application/json' },
      }),
    );
    await api.login(login);
    const update = { bio: 'Hello', internal: true };
    await expect(api.updateProfile(update)).resolves.toEqual({
      ...profile,
      bio: 'Hello',
    });
    expect(fetch).toHaveBeenNthCalledWith(
      3,
      `${origin}/profile/update`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ bio: 'Hello' }),
        headers: expect.objectContaining({
          Authorization: 'Bearer fixture-access',
        }),
      }),
    );
  });

  it('rejects invalid profile path input before calling transport', async () => {
    const { api, fetch } = setup();
    await expect(api.profileByUsername('../')).rejects.toMatchObject({
      kind: 'input',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('creates and accepts contact requests using the recovered route shapes', async () => {
    const alice = setup();
    const bob = setup();
    const bobUser = { publicId: 'bob-id', username: 'bob', displayName: 'Bob' };
    const row = {
      id: 23,
      senderUserPublicId: user.publicId,
      recipientUserPublicId: bobUser.publicId,
      status: 'pending',
      createdAt: '2026-01-01 00:00:00',
      respondedAt: null,
      direction: 'outgoing',
      counterpartyUserPublicId: bobUser.publicId,
      counterpartyProfile: null,
    };
    const incoming = {
      ...row,
      direction: 'incoming',
      counterpartyUserPublicId: user.publicId,
    };
    const accepted = {
      ...incoming,
      status: 'accepted',
      respondedAt: '2026-01-01T00:01:00.000Z',
    };
    alice.fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    alice.fetch.mockResolvedValueOnce(
      response({ ok: true, contactRequest: row }, 201),
    );
    alice.fetch.mockResolvedValueOnce(
      response({ ok: true, contactRequests: [row] }),
    );
    bob.fetch.mockResolvedValueOnce(
      response({ ok: true, ...authResponse, user: bobUser }),
    );
    bob.fetch.mockResolvedValueOnce(
      response({ ok: true, contactRequests: [incoming] }),
    );
    bob.fetch.mockResolvedValueOnce(
      response({ ok: true, contactRequest: accepted }),
    );
    const contact = {
      id: 1,
      ownerUserPublicId: bobUser.publicId,
      contactUserPublicId: user.publicId,
      nickname: null,
      status: 'active',
      favourite: false,
      muted: false,
      blocked: false,
      createdAt: row.createdAt,
      updatedAt: row.createdAt,
      profile: null,
    };
    bob.fetch.mockResolvedValueOnce(
      response({ ok: true, contacts: [contact] }),
    );

    await alice.api.login(login);
    await bob.api.login({ ...login, emailOrUsername: 'bob' });
    await expect(
      alice.api.requestContact({ recipientUsername: 'bob' }),
    ).resolves.toEqual(row);
    await expect(alice.api.listContactRequests('outgoing')).resolves.toEqual([
      row,
    ]);
    await expect(bob.api.listContactRequests('incoming')).resolves.toEqual([
      incoming,
    ]);
    await expect(bob.api.acceptContactRequest(row.id)).resolves.toEqual(
      accepted,
    );
    await expect(bob.api.listContacts()).resolves.toEqual([contact]);

    expect(
      alice.fetch.mock.calls
        .slice(1)
        .map(([url, req]) => [url, req.method, req.body]),
    ).toEqual([
      [
        `${origin}/contacts/request`,
        'POST',
        JSON.stringify({ recipientUsername: 'bob' }),
      ],
      [`${origin}/contacts/requests/outgoing`, 'GET', undefined],
    ]);
    expect(
      bob.fetch.mock.calls
        .slice(1)
        .map(([url, req]) => [url, req.method, req.body]),
    ).toEqual([
      [`${origin}/contacts/requests/incoming`, 'GET', undefined],
      [
        `${origin}/contacts/request/accept`,
        'POST',
        JSON.stringify({ id: row.id }),
      ],
      [`${origin}/contacts`, 'GET', undefined],
    ]);
    for (const [, req] of bob.fetch.mock.calls.slice(1)) {
      expect(req.headers.Authorization).toBe('Bearer fixture-access');
    }
  });

  it('does not substitute an empty contact list for an invalid response', async () => {
    const { api, fetch } = setup();
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockResolvedValueOnce(response({ ok: true, data: [] }));
    await api.login(login);
    await expect(api.listContacts()).rejects.toMatchObject({
      kind: 'protocol',
    });
  });

  it('sends plaintext text with the signed-in sender and no additional fields', async () => {
    const { api, fetch } = setup();
    const conversationId = '11111111-1111-4111-8111-111111111111';
    const recipientUserPublicId = '22222222-2222-4222-8222-222222222222';
    const receipt = { id: 8, publicId: 'message-id' };
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockResolvedValueOnce(
      response({ ok: true, message: { ...receipt, ignored: true } }, 201),
    );

    await api.login(login);
    const input = {
      conversationId,
      recipientUserPublicId,
      body: 'Hello',
      extra: 'not sent',
    };
    await expect(api.sendMessage(input)).resolves.toEqual(receipt);
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      `${origin}/message/send`,
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer fixture-access',
        }),
        body: JSON.stringify({
          conversationId,
          sender: user.publicId,
          recipient: recipientUserPublicId,
          body: 'Hello',
          messageType: 'text',
          encryptionMode: 'plaintext',
        }),
      }),
    );
  });

  it('accepts a pending send receipt when the same session refreshes', async () => {
    const { api, fetch } = setup();
    let finishSend!: (value: ReturnType<typeof response>) => void;
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishSend = resolve;
        }),
    );
    fetch.mockResolvedValueOnce(
      response({ ok: true, ...authResponse, accessToken: 'new-access' }),
    );
    await api.login(login);

    const pending = api.sendMessage({
      conversationId: '11111111-1111-4111-8111-111111111111',
      recipientUserPublicId: '22222222-2222-4222-8222-222222222222',
      body: 'Hello',
    });
    await api.refresh();
    const receipt = { id: 42, publicId: 'message-id' };
    finishSend(response({ ok: true, message: receipt }, 201));
    await expect(pending).resolves.toEqual(receipt);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('polls only the signed-in inbox with an explicit cursor', async () => {
    const { api, fetch } = setup();
    const wireRow = {
      id: 8,
      publicId: 'message-id',
      conversationPublicId: 'conversation-id',
      sender: 'bob-id',
      recipient: user.publicId,
      body: 'Hello',
      created_at: '2026-01-01 00:00:00',
      message_type: 'text',
      encryption_mode: 'plaintext',
      secureMode: null,
      deletedForEveryone: false,
      unrelatedTransportField: true,
    };
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    fetch.mockResolvedValueOnce(
      response({
        ok: true,
        messages: [wireRow, { ...wireRow, id: 9, message_type: 'unsupported' }],
      }),
    );
    fetch.mockResolvedValueOnce(response({ ok: true, messages: [] }));

    await api.login(login);
    const page = await api.pollMessages({ sinceId: 7, limit: 5 });
    expect(page).toEqual({
      messages: [
        {
          id: 8,
          publicId: 'message-id',
          conversationPublicId: 'conversation-id',
          senderUserPublicId: 'bob-id',
          recipientUserPublicId: user.publicId,
          body: 'Hello',
          createdAt: wireRow.created_at,
        },
      ],
      nextSinceId: 9,
    });
    await expect(
      api.pollMessages({ sinceId: page.nextSinceId }),
    ).resolves.toEqual({ messages: [], nextSinceId: 9 });
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      `${origin}/message/poll?recipient=alice-id&sinceId=7&limit=5`,
      expect.objectContaining({
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: 'Bearer fixture-access',
        },
      }),
    );
    expect(fetch).toHaveBeenNthCalledWith(
      3,
      `${origin}/message/poll?recipient=alice-id&sinceId=9&limit=50`,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('validates message input and never substitutes an inbox for a malformed reply', async () => {
    const { api, fetch } = setup();
    fetch.mockResolvedValueOnce(response({ ok: true, ...authResponse }));
    await api.login(login);
    await expect(api.pollMessages({ sinceId: -1 })).rejects.toMatchObject({
      kind: 'input',
    });
    await expect(api.pollMessages({ limit: 201 })).rejects.toMatchObject({
      kind: 'input',
    });
    await expect(
      api.sendMessage({
        conversationId: '11111111-1111-4111-8111-111111111111',
        recipientUserPublicId: '22222222-2222-4222-8222-222222222222',
        body: ' ',
      }),
    ).rejects.toMatchObject({ kind: 'input' });
    expect(fetch).toHaveBeenCalledTimes(1);

    fetch.mockResolvedValueOnce(response({ ok: true, data: { messages: [] } }));
    await expect(api.pollMessages()).rejects.toMatchObject({
      kind: 'protocol',
    });
  });

  it('reports HTTP failure without reflecting the response body', async () => {
    const { api, fetch } = setup();
    const json = jest.fn();
    fetch.mockResolvedValueOnce({ status: 429, json });
    await expect(api.login(login)).rejects.toMatchObject({
      kind: 'http',
      status: 429,
    });
    expect(json).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
