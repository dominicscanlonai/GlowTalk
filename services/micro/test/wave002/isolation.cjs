'use strict';

const { spawn } = require('node:child_process');
const { randomBytes, X509Certificate } = require('node:crypto');
const fs = require('node:fs');
const https = require('node:https');
const { homedir } = require('node:os');
const path = require('node:path');
const tls = require('node:tls');

const micro = path.resolve(__dirname, '../..');
const node = process.execPath;
const macOS = process.platform === 'darwin';
const sandbox = '/usr/bin/sandbox-exec';
const loopback = '127.0.0.1';
const profile = `(version 1)
(allow default)
(deny network*)
(deny file-write*)
(allow file-write* (subpath (param "RUN_DIR")) (literal "/dev/null"))`;
const loopbackProfile = `${profile}
(allow network-bind (local ip "localhost:*"))
(allow network-inbound (local ip "localhost:*"))`;

function bounded(promise, ms, signal) {
  let abort;
  let timer;
  return new Promise((resolve, reject) => {
    abort = () => reject(new Error('cancelled'));
    timer = setTimeout(() => reject(new Error('deadline exceeded')), ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject);
  }).finally(() => {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  });
}

function start(profileText, root, executable, args, options) {
  const command = macOS ? sandbox : '/usr/bin/python3';
  const launchArgs = macOS
    ? ['-p', profileText, '-D', `RUN_DIR=${root}`, executable, ...args]
    : [path.join(__dirname, 'linux-no-connect.py'), executable, ...args];
  const proc = spawn(command, launchArgs, options);
  let exited = false;
  let spawnError = false;
  proc.on('error', () => { spawnError = true; });
  const done = new Promise((resolve) => {
    proc.once('close', (code, signal) => {
      exited = true;
      resolve({ code, signal, spawnError });
    });
  });
  return { proc, done, get exited() { return exited; } };
}

async function killAndReap(child) {
  if (!child.exited && child.proc.exitCode === null && child.proc.signalCode === null && child.proc.pid) {
    child.proc.kill('SIGKILL');
  }
  try {
    return await bounded(child.done, 5000);
  } catch {
    if (child.proc.connected) child.proc.disconnect();
    child.proc.unref();
    throw new Error('child could not be reaped', { cause: 'unreaped-child' });
  }
}

async function runTool(root, executable, args, options, timeout, signal) {
  signal?.throwIfAborted();
  const child = start(profile, root, executable, args, options);
  try {
    const result = await bounded(child.done, timeout, signal);
    if (result.code !== 0 || result.signal !== null || result.spawnError) throw new Error('tool failed');
  } finally {
    if (!child.exited) await killAndReap(child);
  }
}

function requestTo(port, trust, signal, method, endpoint, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const headers = { accept: 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    if (payload !== undefined) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = Buffer.byteLength(payload);
    }
    const timeout = AbortSignal.timeout(5000);
    const req = https.request({
      hostname: loopback, port, method, path: endpoint, headers, agent: false,
      rejectUnauthorized: true, minVersion: 'TLSv1.2', ...trust,
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    }, (res) => {
      let size = 0;
      const chunks = [];
      res.on('error', reject);
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > 1024 * 1024) return req.destroy(new Error('response limit'));
        chunks.push(chunk);
      });
      res.on('end', () => {
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* not JSON */ }
        resolve({ status: res.statusCode, data });
      });
    });
    req.on('error', reject);
    req.end(payload);
  });
}

async function withIsolatedMicro(callback, record = () => {}, signal) {
  let root;
  let active;
  let mayRemoveRoot = true;
  let bootCount = 0;
  let stage = 'prerequisites';
  try {
    if ((!macOS && process.platform !== 'linux') || process.version !== 'v22.22.2') {
      throw new Error('requires macOS or Linux and Node v22.22.2');
    }
    signal?.throwIfAborted();
    root = fs.realpathSync(fs.mkdtempSync(path.join(micro, '.wave002-')));
    const cwd = path.join(root, 'micro');
    const home = path.join(root, 'home');
    const tmp = path.join(root, 'tmp');
    for (const dir of [home, tmp, path.join(cwd, 'src')]) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    for (const file of ['src/server.js', 'src/db.js', 'package.json', 'package-lock.json']) {
      fs.copyFileSync(path.join(micro, file), path.join(cwd, file), fs.constants.COPYFILE_EXCL);
    }
    const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin`, HOME: home, TMPDIR: tmp, LC_ALL: 'C' };
    const options = { cwd, stdio: 'ignore', env };

    stage = 'offline-dependencies';
    if (macOS) {
      await runTool(root, node, [path.join(path.dirname(node), 'npm'), 'ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'], {
        ...options, env: { ...env, NPM_CONFIG_CACHE: path.join(homedir(), '.npm'),
          NPM_CONFIG_USERCONFIG: path.join(home, 'user.npmrc'), NPM_CONFIG_GLOBALCONFIG: path.join(home, 'global.npmrc'),
          NPM_CONFIG_LOGS_DIR: tmp, NPM_CONFIG_UPDATE_NOTIFIER: 'false' },
      }, 60000, signal);
    } else {
      const dependencies = path.join(micro, 'node_modules');
      if (!fs.statSync(dependencies).isDirectory()) throw new Error('run npm ci in services/micro');
      fs.symlinkSync(dependencies, path.join(cwd, 'node_modules'), 'dir');
      await runTool(root, node, ['-e', `
        const socket = require('node:net').connect(1, '127.0.0.1');
        socket.on('error', error => process.exit(error.code === 'EPERM' ? 0 : 1));
        socket.on('connect', () => process.exit(1));
      `], options, 5000, signal);
    }
    record(stage, true);

    stage = 'ephemeral-tls-identity';
    fs.writeFileSync(path.join(cwd, 'tls.cnf'), `[ext]\nsubjectAltName=IP:${loopback}\nbasicConstraints=critical,CA:FALSE\nextendedKeyUsage=serverAuth\n`, { mode: 0o600 });
    fs.writeFileSync(path.join(cwd, 'ca.cnf'), '[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\nCN=GlowTalk local test CA\n[ext]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\n', { mode: 0o600 });
    await runTool(root, '/usr/bin/openssl', ['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-x509',
      '-days', '1', '-sha256', '-config', 'ca.cnf',
      '-keyout', 'ca.key', '-out', 'ca.crt'], options, 15000, signal);
    await runTool(root, '/usr/bin/openssl', ['req', '-new', '-newkey', 'rsa:2048', '-nodes',
      '-sha256', '-subj', '/CN=GlowTalk local test Micro', '-keyout', 'tls.key', '-out', 'tls.csr'],
      options, 15000, signal);
    await runTool(root, '/usr/bin/openssl', ['x509', '-req', '-in', 'tls.csr', '-CA', 'ca.crt',
      '-CAkey', 'ca.key', '-CAcreateserial', '-days', '1', '-sha256', '-extfile', 'tls.cnf',
      '-extensions', 'ext', '-out', 'tls.crt'], options, 15000, signal);
    fs.unlinkSync(path.join(cwd, 'ca.key'));
    const cert = fs.readFileSync(path.join(cwd, 'tls.crt'));
    const caFile = path.join(cwd, 'ca.crt');
    const fingerprint = new X509Certificate(cert).fingerprint256;
    const trust = { ca: fs.readFileSync(caFile), checkServerIdentity(host, peer) {
      return tls.checkServerIdentity(host, peer) ||
        (peer.fingerprint256 === fingerprint ? undefined : new Error('TLS peer mismatch'));
    } };
    record(stage, true);

    const db = path.join(root, 'micro.sqlite');
    const childEnv = { ...env, NODE_ENV: 'production', LOG_LEVEL: 'silent', MICRO_HOST: loopback,
      MICRO_PORT: '0', MICRO_DB_PATH: db, JWT_SECRET: randomBytes(32).toString('hex') };

    function stop() {
      if (!active) return Promise.resolve();
      const owned = active;
      owned.stopping ??= (async () => {
        const { child, closed, number } = owned;
        let clean = false;
        try {
          if (child.proc.connected) child.proc.send({ type: 'stop' }, () => {});
          const result = await bounded(child.done, 5000);
          clean = closed() && result.code === 0 && result.signal === null && !result.spawnError;
        } finally {
          try {
            if (!child.exited) await killAndReap(child);
          } finally {
            if (child.exited) active = undefined;
            record(`micro-${number}-clean-exit`, clean);
          }
        }
        if (!clean) throw new Error('unclean Micro exit');
      })();
      return owned.stopping;
    }

    async function boot() {
      if (active) throw new Error('an owned child is already active');
      signal?.throwIfAborted();
      const number = ++bootCount;
      stage = `micro-${number}-isolated-listener-ready`;
      const child = start(loopbackProfile, root, node, [path.join(__dirname, 'child.cjs')], {
        cwd, env: childEnv, stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      });
      let closed = false;
      active = { child, closed: () => closed, number };
      const ready = new Promise((resolve) => {
        child.proc.on('message', (message) => {
          if (message?.type === 'ready') resolve(message);
          if (message?.type === 'closed') closed = true;
        });
      });
      const info = await bounded(Promise.race([ready, child.done.then(() => null)]), 15000, signal);
      if (!info || info.address !== loopback || !Number.isInteger(info.port) || info.port < 1 || info.port > 65535) {
        throw new Error('no sandboxed listener');
      }
      record(stage, true);

      stage = `micro-${number}-disposable-sqlite-opened`;
      const fd = fs.openSync(db, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try {
        const header = Buffer.alloc(16);
        if (fs.readSync(fd, header) !== header.length || header.toString('ascii') !== 'SQLite format 3\0') {
          throw new Error('disposable file is not SQLite');
        }
      } finally {
        fs.closeSync(fd);
      }
      record(stage, true);

      stage = `micro-${number}-untrusted-tls-rejected`;
      const rejected = await requestTo(info.port, {}, signal, 'GET', '/health').then(
        () => false, (error) => error.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
      );
      if (!rejected) throw new Error('unexpected untrusted TLS result');
      record(stage, true);
      stage = 'contract-execution';
      const request = (method, endpoint, inputs) => requestTo(info.port, trust, signal, method, endpoint, inputs);
      const origin = `https://${loopback}:${info.port}`;
      // Single request to the pinned peer. A redirect is returned to the API as an HTTP error.
      const fetch = async (url, init) => {
        const parsed = new URL(url);
        if (parsed.origin !== origin || init.redirect !== 'error' || init.credentials !== 'omit') {
          throw new Error('Unexpected compiled-client request target');
        }
        const token = init.headers.Authorization?.slice('Bearer '.length);
        const body = init.body === undefined ? undefined : JSON.parse(init.body);
        const response = await request(init.method, parsed.pathname + parsed.search, { token, body });
        return { status: response.status, json: async () => response.data };
      };
      return { request, origin, fetch, caFile };
    }

    try {
      await callback({
        ...await boot(),
        restart: async () => { await stop(); return (await boot()).request; },
        restartTransport: async () => { await stop(); return boot(); },
      });
    } finally {
      await stop();
    }
  } catch (error) {
    if (error?.cause === 'unreaped-child') mayRemoveRoot = false;
    if (stage !== 'contract-execution') record(stage, false);
    throw error;
  } finally {
    if (root && (active || !mayRemoveRoot)) {
      record('disposable-state-removed', false);
    } else if (root) {
      let removed = false;
      try {
        fs.rmSync(root, { recursive: true, force: true });
        removed = !fs.existsSync(root);
        if (!removed) throw new Error('disposable state remains');
      } finally {
        record('disposable-state-removed', removed);
      }
    }
  }
}

module.exports = { withIsolatedMicro };
