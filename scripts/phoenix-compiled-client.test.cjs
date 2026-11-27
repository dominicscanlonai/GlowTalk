'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { test } = require('node:test');
const { withIsolatedMicro } = require('../services/micro/test/wave002/isolation.cjs');

test('compiled clients exchange ordinary messages with independent accounts', { timeout: 120000 }, async (t) => {
  const out = mkdtempSync(join(tmpdir(), 'phoenix-compiled-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const mobile = resolve(__dirname, '../apps/mobile');
  execFileSync(process.execPath, [
    join(mobile, 'node_modules/typescript/bin/tsc'), '--strict', '--skipLibCheck',
    '--target', 'ES2022', '--module', 'commonjs', '--outDir', out, 'src/api/index.ts',
  ], { cwd: mobile });

  const { createMicroApi } = require(join(out, 'index.js'));
  const account = (username) => ({
    username, email: `${username}@example.invalid`, displayName: username,
    password: randomBytes(24).toString('base64url'),
  });
  const alice = account('phoenix_alice');
  const bob = account('phoenix_bob');
  await withIsolatedMicro(async ({ origin, fetch, restartTransport }) => {
    const a = createMicroApi({ origin, fetch });
    const b = createMicroApi({ origin, fetch });
    const userA = await a.register(alice);
    const userB = await b.register(bob);
    assert.notEqual(userA.publicId, userB.publicId);
    assert.equal((await a.me()).publicId, userA.publicId);
    assert.equal((await b.me()).publicId, userB.publicId);
    const request = await a.requestContact({ recipientUsername: bob.username });
    assert.equal((await b.listContactRequests('incoming'))[0].id, request.id);
    await b.acceptContactRequest(request.id);
    assert.equal((await a.listContacts())[0].contactUserPublicId, userB.publicId);
    assert.equal((await b.listContacts())[0].contactUserPublicId, userA.publicId);
    const conversationId = await a.openDirectConversation(userB.publicId);
    assert.equal(await b.openDirectConversation(userA.publicId), conversationId);

    const first = await a.sendMessage({ conversationId, recipientUserPublicId: userB.publicId, body: 'Synthetic ping' });
    const second = await b.sendMessage({ conversationId, recipientUserPublicId: userA.publicId, body: 'Synthetic pong' });
    const incoming = await b.pollMessages({ limit: 1 });
    assert.equal(incoming.messages[0].publicId, first.publicId);
    assert.deepEqual((await b.pollMessages({ sinceId: incoming.nextSinceId })).messages, []);
    const page = await a.listConversationMessages(conversationId, { limit: 1 });
    assert.equal(page.messages[0].body, 'Synthetic ping');
    const next = await a.listConversationMessages(conversationId, { sinceId: page.nextSinceId });
    assert.equal(next.messages[0].publicId, second.publicId);
    assert.equal(next.messages[0].body, 'Synthetic pong');
    assert.equal((await a.listDirectConversations())[0].peerId, userB.publicId);
    assert.equal((await b.listDirectConversations())[0].publicId, conversationId);

    assert.equal((await a.refresh()).publicId, userA.publicId);
    await a.logout();
    await assert.rejects(() => a.me(), { kind: 'session' });
    assert.equal((await b.me()).publicId, userB.publicId);

    const restarted = createMicroApi(await restartTransport());
    assert.equal((await restarted.login({ emailOrUsername: alice.username, password: alice.password })).publicId, userA.publicId);
    assert.equal(await restarted.openDirectConversation(userB.publicId), conversationId);
    assert.deepEqual((await restarted.listConversationMessages(conversationId)).messages.map(m => m.publicId), [
      first.publicId, second.publicId,
    ]);
    await restarted.logout();
  }, undefined, t.signal);
});
