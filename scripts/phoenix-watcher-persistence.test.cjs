'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, realpathSync, rmSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const { openStore } = require('../services/heavy/src/store.js');
const { createDatabase } = require('../services/micro/src/db.js');
const { payments: [first, second] } = require('./phoenix-watcher-events.fixture.json');

// Read only named static SQL templates. Never import the service entry points.
const watcherSource = readFileSync(join(__dirname, '../services/heavy/src/watcher.js'), 'utf8');
const microSource = readFileSync(join(__dirname, '../services/micro/src/server.js'), 'utf8');
const evidenceDir = resolve(__dirname, '../../evidence/watcher');
function statement(db, source, name) {
  const pattern = '^const ' + name + ' = db\\.prepare\\(`([^`]+)`\\);$';
  const matches = [...source.matchAll(new RegExp(pattern, 'gm'))];
  assert.equal(matches.length, 1, `expected one static SQL statement: ${name}`);
  const sql = matches[0][1].trim();
  assert(!/[;$]/.test(sql), `refusing interpolated or multi-statement SQL: ${name}`);
  return db.prepare(sql);
}

function temporaryDirectory(t) {
  // Require the Wave 002 evidence directory to exist; never use TMPDIR or follow redirects.
  assert.equal(realpathSync(evidenceDir), evidenceDir, 'Watcher evidence directory must not be redirected');
  const dir = mkdtempSync(join(evidenceDir, 'phoenix-watcher-fixture-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function withDatabase(open, path, check) {
  const db = open(path);
  try { return check(db); } finally { db.close(); }
}

function putHeavy(insert, publicId, event) {
  return insert.run(publicId, event.id, event.transaction_hash, event.from, event.to,
    event.amount, event.asset_code, null, JSON.stringify(event), 0).changes;
}

const txPublicId = 'fixture-tx-public-001';
const auditPublicId = 'fixture-audit-public-001';
const messagePublicId = 'fixture-message-public-001';
const checkpoint = 'stellar-main'; // Recovered singleton key: a local DB label only.
const time = '2000-01-01T00:00:00.000Z';
const txFields = (event, relatedMessage = messagePublicId) => [event.transaction_hash, event.id, event.from, event.to,
  event.amount, event.asset_code, null, 'observed', relatedMessage, null, time];

test('Heavy SQL keeps the first operation identity and two operations can share a hash', (t) => {
  withDatabase(openStore, join(temporaryDirectory(t), 'heavy.db'), (db) => {
    const insert = statement(db, watcherSource, 'insertPayment');
    const changes = [putHeavy(insert, 'fixture-heavy-001', first),
      putHeavy(insert, 'fixture-heavy-unused-retry-id', first),
      putHeavy(insert, 'fixture-heavy-002', second)];
    assert.deepEqual(changes, [1, 0, 1]);
    const rows = db.prepare('SELECT public_id, stellar_id, transaction_hash, raw_json FROM payment_events ORDER BY id').all();
    assert.deepEqual(rows.map((r) => [r.public_id, r.stellar_id, r.transaction_hash, JSON.parse(r.raw_json)]), [
      ['fixture-heavy-001', first.id, first.transaction_hash, first],
      ['fixture-heavy-002', second.id, second.transaction_hash, second],
    ]);
    t.diagnostic(JSON.stringify({ changes, rows: rows.length, distinctHashes: new Set(rows.map((r) => r.transaction_hash)).size }));
  });
});

test('Micro SQL enforces each unique transaction identifier independently', (t) => {
  withDatabase(createDatabase, join(temporaryDirectory(t), 'micro.db'), (db) => {
    const insert = statement(db, microSource, 'insertTransaction');
    const otherHash = 'fixture-tx-distinct';
    const otherPublicId = 'fixture-tx-public-002';
    assert.equal(insert.run(txPublicId, ...txFields(first, null)).changes, 1);
    const rejected = [];
    for (const [index, expectedColumn, candidateId, candidateEvent] of [
      ['idx_transactions_public_id', 'public_id', txPublicId, { ...second, transaction_hash: otherHash }],
      ['idx_transactions_tx_hash', 'tx_hash', otherPublicId, second],
      ['idx_transactions_stellar_operation_id', 'stellar_operation_id', otherPublicId, { ...first, transaction_hash: otherHash }],
    ]) {
      const metadata = db.prepare('PRAGMA index_list(transactions)').all().find((i) => i.name === index);
      assert.equal(metadata?.unique, 1, index);
      assert.equal(metadata?.partial, 0, index);
      assert.deepEqual(db.prepare(`PRAGMA index_info(${index})`).all().map((i) => i.name), [expectedColumn]);
      assert.throws(() => insert.run(candidateId, ...txFields(candidateEvent, null)), {
        errcode: 2067, message: `UNIQUE constraint failed: transactions.${expectedColumn}`,
      });
      rejected.push(expectedColumn);
    }
    const rows = db.prepare('SELECT COUNT(*) AS n FROM transactions').get().n;
    assert.equal(rows, 1);
    t.diagnostic(JSON.stringify({ rejected, sqliteExtendedCode: 2067, rows }));
  });
});

test('a fresh Node process reads the checkpoint, relay flags and linked records after writer close', (t) => {
  const dir = temporaryDirectory(t);
  withDatabase(openStore, join(dir, 'heavy.db'), (db) => {
    const state = statement(db, watcherSource, 'upsertWatcherState');
    const insert = statement(db, watcherSource, 'insertPayment');
    assert.equal(putHeavy(insert, 'fixture-heavy-001', first), 1);
    assert.equal(putHeavy(insert, 'fixture-heavy-002', second), 1);
    assert.equal(state.run(checkpoint, first.paging_token, time, null).changes, 1);
    assert.equal(state.run(checkpoint, second.paging_token, time, null).changes, 1);
  });
  withDatabase(createDatabase, join(dir, 'micro.db'), (db) => {
    db.prepare('INSERT INTO messages (public_id, conversation_id, sender, recipient, body) VALUES (?, ?, ?, ?, ?)')
      .run(messagePublicId, 'fixture-conversation', first.from, first.to, 'synthetic fixture');
    assert.equal(statement(db, microSource, 'insertTransaction').run(txPublicId, ...txFields(first)).changes, 1);
    const byOperation = statement(db, microSource, 'findTransactionByOperationId');
    assert.equal(byOperation.get(first.id).public_id, txPublicId);
    assert.equal(statement(db, microSource, 'insertAudit').run(auditPublicId, 'stellar_payment', first.from,
      first.to, first.amount, first.asset_code, first.transaction_hash, null, null, messagePublicId,
      txPublicId, 'observed', JSON.stringify(first)).changes, 1);
    assert.equal(statement(db, microSource, 'updateTransactionAuditLink')
      .run(auditPublicId, messagePublicId, txPublicId).changes, 1);
    // A same-operation update omitting both link fields should retain the stored links.
    assert.equal(statement(db, microSource, 'updateTransactionByPublicId')
      .run(...txFields(first, null), txPublicId).changes, 1);
  });
  withDatabase(openStore, join(dir, 'heavy.db'), (db) => {
    assert.equal(statement(db, watcherSource, 'markRelayed').run(first.id).changes, 1);
  });

  // Separate interpreter and read-only handles; fixed basenames in our private directory.
  const child = spawnSync(process.execPath, ['--input-type=commonjs', '-e', `
    const { DatabaseSync } = require('node:sqlite');
    const heavy = new DatabaseSync('heavy.db', { readOnly: true });
    const micro = new DatabaseSync('micro.db', { readOnly: true });
    try {
      process.stdout.write(JSON.stringify({
        state: heavy.prepare('SELECT watcher_key, last_cursor, last_seen_at, last_error FROM watcher_state').all(),
        flags: heavy.prepare('SELECT stellar_id, relayed_to_micro FROM payment_events ORDER BY id').all(),
        linked: micro.prepare(\`SELECT t.public_id AS tx, t.tx_hash, t.stellar_operation_id AS op,
          a.public_id AS audit, m.public_id AS message
          FROM transactions t JOIN audit_events a ON a.public_id = t.related_audit_event_public_id
            AND a.related_transaction_public_id = t.public_id AND a.transaction_hash = t.tx_hash
          JOIN messages m ON m.public_id = t.related_message_public_id
            AND m.public_id = a.related_message_public_id\`).all(),
        txCount: micro.prepare('SELECT COUNT(*) AS n FROM transactions').get().n,
        auditCount: micro.prepare('SELECT COUNT(*) AS n FROM audit_events').get().n,
        messageCount: micro.prepare('SELECT COUNT(*) AS n FROM messages').get().n,
        integrity: [heavy, micro].map((db) => db.prepare('PRAGMA integrity_check').get().integrity_check),
      }));
    } finally { micro.close(); heavy.close(); }
  `], { cwd: dir, env: {}, encoding: 'utf8', timeout: 10_000 });
  assert.ifError(child.error);
  assert.equal(child.status, 0, child.stderr);
  const persisted = JSON.parse(child.stdout);
  assert.deepEqual(persisted, {
    state: [{ watcher_key: checkpoint, last_cursor: second.paging_token, last_seen_at: time, last_error: null }],
    flags: [{ stellar_id: first.id, relayed_to_micro: 1 }, { stellar_id: second.id, relayed_to_micro: 0 }],
    linked: [{ tx: txPublicId, tx_hash: first.transaction_hash, op: first.id, audit: auditPublicId, message: messagePublicId }],
    txCount: 1,
    auditCount: 1,
    messageCount: 1,
    integrity: ['ok', 'ok'],
  });
  t.diagnostic(JSON.stringify(persisted));
});

test('foreign-key enforcement is on but scoped recovered tables declare no foreign keys', (t) => {
  const dir = temporaryDirectory(t);
  for (const [open, filename, tables] of [
    [openStore, 'heavy.db', ['watcher_state', 'payment_events']],
    [createDatabase, 'micro.db', ['messages', 'transactions', 'audit_events', 'payment_intents']],
  ]) {
    withDatabase(open, join(dir, filename), (db) => {
      const { journal_mode: journalMode } = db.prepare('PRAGMA journal_mode').get();
      const { foreign_keys: foreignKeys } = db.prepare('PRAGMA foreign_keys').get();
      assert.equal(journalMode, 'wal');
      assert.equal(foreignKeys, 1);
      for (const table of tables) {
        assert.equal(db.prepare('SELECT name FROM sqlite_master WHERE type = ? AND name = ?').get('table', table)?.name, table);
        assert.deepEqual(db.prepare(`PRAGMA foreign_key_list(${table})`).all(), [], table);
        assert.deepEqual(db.prepare(`PRAGMA foreign_key_check(${table})`).all(), [], table);
      }
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
      t.diagnostic(JSON.stringify({ database: filename, journalMode, foreignKeys, declarations: 0, violations: 0, tables }));
    });
  }
});

test('separate in-memory control rejects an invalid declared foreign key', () => {
  withDatabase((p) => new DatabaseSync(p, { enableForeignKeyConstraints: true }), ':memory:', (db) => {
    db.exec('CREATE TABLE fixture_parent (id INTEGER PRIMARY KEY); CREATE TABLE fixture_child (parent_id INTEGER REFERENCES fixture_parent(id));');
    assert.equal(db.prepare('PRAGMA foreign_key_list(fixture_child)').all().length, 1);
    assert.throws(() => db.prepare('INSERT INTO fixture_child VALUES (?)').run(100), { errcode: 787 });
    db.prepare('INSERT INTO fixture_parent VALUES (?)').run(100);
    assert.equal(db.prepare('INSERT INTO fixture_child VALUES (?)').run(100).changes, 1);
  });
});
