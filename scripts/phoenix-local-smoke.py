#!/usr/bin/env python3
"""Verify recovered services with disposable state and loopback-only networking (macOS)."""
import contextlib
from dataclasses import dataclass
import errno
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import socket
import sqlite3
import ssl
import subprocess
import sys
import tempfile
import time
from urllib.request import HTTPSHandler, HTTPRedirectHandler, OpenerDirector, Request, ProxyHandler, build_opener

ROOT = Path(__file__).resolve().parent.parent
SEATBELT = ('(version 1) (allow default) (deny network*)'
            ' (allow network-bind (local ip "localhost:*"))'
            ' (allow network-outbound (remote ip "localhost:*"))'
            ' (allow network-inbound (local ip "localhost:*"))')
SERVICE_SPECS = (
    ('micro', 'services/micro', 'src/server.js', '/health'),
    ('heavy-api', 'services/heavy', 'src/api.js', '/status'),
    ('watcher', 'services/heavy', 'src/watcher.js', '/status'),
    ('dashboard', 'apps/dashboard', 'server.js', '/health'),
)
PROBE = ('const n=require("node:net").connect(443,"192.0.2.1");'
         'n.setTimeout(1200,()=>process.exit(1));n.on("connect",()=>process.exit(1));'
         'n.on("error",e=>process.exit(["EPERM","EACCES"].includes(e.code)?0:1));')


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def check(condition, description):
    if not condition:
        raise AssertionError(description)


class OwnedGroup:
    """An isolated process group whose ID stays reserved until cleanup finishes."""

    def __init__(self, argv, **kwargs):
        self._leader = subprocess.Popen(argv, start_new_session=True, **kwargs)

    @property
    def pid(self):
        return self._leader.pid

    def poll(self):
        # Popen.poll()/wait() would reap the leader and let its numeric ID be reused
        # once the last group member exits. Observe exits without releasing that ID.
        if self._leader.returncode is not None:
            return self._leader.returncode
        status = os.waitid(os.P_PID, self.pid, os.WEXITED | os.WNOHANG | os.WNOWAIT)
        if status is not None:
            return status.si_status if status.si_code == os.CLD_EXITED else -status.si_status
        return None

    def send(self, signum):
        if self._leader.returncode is not None:
            raise RuntimeError('Cannot signal a released process group')
        self.poll()  # Fail closed if the leader is no longer our waitable child.
        try:
            os.killpg(self.pid, signum)
        except ProcessLookupError:
            pass
        except PermissionError:
            # macOS can return EPERM for a group containing only zombies.
            # Do not suppress it when any live member still belongs to the group.
            if self._has_live_members():
                raise

    def _has_live_members(self):
        result = subprocess.run(['/bin/ps', '-axo', 'pgid=,stat='], check=True,
                                capture_output=True, text=True, timeout=3,
                                env={'PATH': '/usr/bin:/bin', 'LC_ALL': 'C'})
        members = [line.split() for line in result.stdout.splitlines() if line.strip()]
        if not members or any(len(fields) != 2 for fields in members):
            raise RuntimeError('Could not verify process group membership')
        return any(pgid == str(self.pid) and not state.startswith('Z') for pgid, state in members)

    def _wait_for_empty_group(self, timeout, *, force=False):
        deadline = time.monotonic() + timeout
        while True:
            if force:
                self.send(signal.SIGKILL)
            if not self._has_live_members():
                return True
            if time.monotonic() >= deadline:
                return False
            time.sleep(0.05)

    def stop(self, *, grace=1):
        try:
            try:
                self.send(signal.SIGTERM)
                self._wait_for_empty_group(grace)
            finally:
                # Kill remaining members even if the leader exited before TERM or
                # process-table verification failed. The group ID is still pinned.
                if not self._wait_for_empty_group(4, force=True):
                    raise RuntimeError(f'Process group {self.pid} still running after SIGKILL')
        finally:
            self._leader.wait(timeout=4)


@dataclass
class Service:
    name: str
    process: OwnedGroup
    client: OpenerDirector
    port: int = 0

    def owned_port(self):
        check(self.process.poll() is None, f'{self.name} exited before serving')
        result = subprocess.run(
            ['/usr/sbin/lsof', '-nP', '-a', '-p', str(self.process.pid), '-iTCP', '-sTCP:LISTEN', '-Fpn'],
            capture_output=True, text=True, timeout=5,
            env={'PATH': '/usr/sbin:/usr/bin:/bin', 'LC_ALL': 'C'},
        )
        if result.returncode == 1 and not (result.stdout or result.stderr):
            return 0
        check(result.returncode == 0, f'{self.name}: listener ownership lookup failed')
        fields = result.stdout.splitlines()
        names = [f[1:] for f in fields if f.startswith('n')]
        pids = [f for f in fields if f.startswith('p')]
        check(pids == [f'p{self.process.pid}'] and len(names) == 1,
              f'{self.name}: expected one verified listener for its PID')
        match = re.fullmatch(r'127\.0\.0\.1:(\d+)', names[0])
        check(match, f'{self.name}: listener is not IPv4 loopback')
        return int(match[1])


def request(service, route, *, payload=None, token=None, admin=None, expected=200, raw=False):
    check(service.port and service.owned_port() == service.port,
          f'{service.name}: will not use an unverified listener')
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    if admin:
        headers['x-dashboard-admin-token'] = admin
    body = None if payload is None else json.dumps(payload).encode()
    req = Request(f'https://127.0.0.1:{service.port}{route}', body, headers)
    try:
        with service.client.open(req, timeout=4) as response:
            check(response.status == expected, f'{route}: expected {expected}, got {response.status}')
            data = response.read()
    except OSError as error:
        raise RuntimeError(f'{route}: {error}') from None
    if raw:
        return data
    data = json.loads(data)
    check(data.get('ok') is True, f'{route}: missing success field')
    return data


def stop_services(services):
    errors = []
    for service in reversed(services):
        try:
            service.process.stop()
        except (RuntimeError, OSError, subprocess.SubprocessError) as error:
            errors.append(f'{service.name}: {error}')
    for service in services:
        try:
            if service.port:
                with socket.socket() as probe:
                    probe.settimeout(0.5)
                    result = probe.connect_ex(('127.0.0.1', service.port))
                    if result == 0:
                        errors.append(f'{service.name}: listener remains at loopback:{service.port}')
                    elif result != errno.ECONNREFUSED:
                        errors.append(f'{service.name}: inconclusive listener check (errno {result})')
        except OSError as error:
            errors.append(f'{service.name}: cleanup verification failed: {error}')
    if errors:
        raise RuntimeError('Cleanup incomplete: ' + '; '.join(errors))
    if services:
        print(f'PASS cleanup verified for {len(services)} started service process groups', flush=True)


def exercise(services, admin, guard):
    micro, heavy, watcher, dashboard = services
    guard()
    check(request(heavy, '/ping')['microReachable'], 'Heavy API must reach Micro')
    check(b'GlowTalk' in request(dashboard, '/', raw=True), 'Dashboard HTML marker missing')
    status = request(dashboard, '/api/status/all', admin=admin)
    check(status['activeServices'] == len(services) and
          {item['port'] for item in status['services']} == {s.port for s in services},
          'Dashboard failed to observe all four run-specific services')
    check(status['walletSyncStatus'] == 'not connected', 'Dashboard mislabels HTTP-only Watcher as connected')
    print('PASS Heavy API → Micro; dashboard authenticated status and inactive watcher labeling')

    password = secrets.token_urlsafe(24)
    actors = []
    for username in ('phoenix_a', 'phoenix_b'):
        guard()
        reg = request(micro, '/auth/register', expected=201, payload={
            'username': username, 'displayName': username,
            'email': f'{username}@example.invalid', 'password': password,
        })
        login = request(micro, '/auth/login', payload={'emailOrUsername': username, 'password': password})
        check(login['user']['publicId'] == reg['user']['publicId'], 'login identity mismatch')
        actors.append((login['user']['publicId'], login['accessToken']))
        check(request(micro, f'/profile/{username}', token=login['accessToken']).get('profile'),
              'registered user lacks a profile')
    (alice, a_token), (bob, b_token) = actors
    guard()
    pending = request(micro, '/contacts/request', payload={'recipientUserPublicId': bob},
                      token=a_token, expected=201)['contactRequest']
    accepted = request(micro, '/contacts/request/accept', payload={'id': pending['id']},
                       token=b_token)['contactRequest']
    check(accepted['status'] == 'accepted', 'contact did not move to accepted')
    print('PASS two synthetic registrations, password logins, profiles and contact acceptance')

    guard()
    cid = request(micro, '/conversation/create', expected=201, token=a_token,
                  payload={'type': 'direct', 'title': 'Phoenix test', 'createdByUserId': alice,
                           'recipientUserPublicId': bob})['conversation']['publicId']
    for sender, receiver, send_token, receive_token in ((alice, bob, a_token, b_token),
                                                       (bob, alice, b_token, a_token)):
        guard()
        note = f'Phoenix synthetic message {secrets.token_hex(6)}'
        msg = request(micro, '/message/send', expected=201, token=send_token, payload={
            'conversationId': cid, 'sender': sender, 'recipient': receiver, 'body': note,
        })['message']
        polled = request(micro, f'/message/poll?recipient={receiver}', token=receive_token)['messages']
        check(any(m.get('publicId') == msg['publicId'] and m.get('body') == note for m in polled),
              'recipient failed to read sent message')
    print('PASS one direct conversation; ordinary messages exchanged and polled both ways')


def run_smoke(directory, guard):
    os.umask(0o077)
    run = Path(tempfile.mkdtemp(prefix='backend-', dir=directory.resolve(strict=True)))
    print(f'Evidence: {run}', flush=True)
    with tempfile.TemporaryDirectory(prefix='tls-', dir=run) as temporary:
        run_isolated(run, Path(temporary), guard)


def create_fixture_tls(directory, env):
    key, cert, config = (directory / name for name in ('key.pem', 'cert.pem', 'openssl.cnf'))
    config.write_text('''[req]
distinguished_name = subject
prompt = no
x509_extensions = extensions
[subject]
CN = Phoenix local smoke
[extensions]
basicConstraints = critical, CA:TRUE
keyUsage = critical, digitalSignature, keyEncipherment, keyCertSign
extendedKeyUsage = serverAuth
subjectAltName = IP:127.0.0.1
''')
    subprocess.run(['/usr/bin/openssl', 'req', '-new', '-newkey', 'rsa:2048', '-nodes',
                    '-x509', '-sha256', '-days', '1', '-config', str(config),
                    '-keyout', str(key), '-out', str(cert)],
                   check=True, timeout=10, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                   env=env, cwd=directory)
    empty_ca_dir = directory / 'empty-ca-dir'
    empty_ca_dir.mkdir()
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.load_verify_locations(cafile=str(cert))
    env.update(PHOENIX_SMOKE_TLS_KEY=str(key), SSL_CERT_FILE=str(cert), SSL_CERT_DIR=str(empty_ca_dir))
    return build_opener(ProxyHandler({}), NoRedirects(), HTTPSHandler(context=ctx))


def verify_tls_fixture(service):
    # With no trusted CA, this must fail during TLS, before any HTTP request is sent.
    untrusted = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    with socket.create_connection(('127.0.0.1', service.port), timeout=3) as wire:
        try:
            with untrusted.wrap_socket(wire, server_hostname='127.0.0.1'):
                pass
        except ssl.SSLCertVerificationError:
            print('PASS run-specific TLS peer identity (unknown certificate rejected)', flush=True)
            return
    raise AssertionError('Smoke transport did not reject an untrusted TLS peer')


def run_isolated(run, tls_directory, guard):
    node = shutil.which('node')
    check(node, 'Node with node:sqlite must be on PATH')
    launch = ['/usr/bin/sandbox-exec', '-p', SEATBELT, str(Path(node).resolve())]
    internal, jwt, admin = [secrets.token_hex(32) for _ in range(3)]
    env = {
        'PATH': f'{Path(node).parent}:/usr/bin:/bin', 'HOME': str(run), 'TMPDIR': str(run),
        'NODE_ENV': 'production', 'LOG_LEVEL': 'warn', 'SERVICE_BIND_HOST': '127.0.0.1',
        'MICRO_PORT': '0', 'HEAVY_API_PORT': '0', 'HEAVY_WATCHER_PORT': '0',
        'DASHBOARD_BIND_HOST': '127.0.0.1', 'DASHBOARD_PORT': '0',
        'DASHBOARD_DATA_DIR': str(run / 'dashboard-data'),
        'MICRO_DB_PATH': str(run / 'micro.db'), 'HEAVY_DB_PATH': str(run / 'heavy.db'),
        'STELLAR_NETWORK': 'TESTNET', 'HEAVY_API_STELLAR_NETWORK': 'TESTNET',
        'STELLAR_HORIZON_URL': 'https://127.0.0.1:1',
        'HEAVY_API_STELLAR_HORIZON_URL': 'https://127.0.0.1:1',
        'STELLAR_PUBLIC_HORIZON_URL': 'https://127.0.0.1:1',
        'STELLAR_TESTNET_HORIZON_URL': 'https://127.0.0.1:1',
        'JWT_SECRET': jwt, 'INTERNAL_SERVICE_TOKEN': internal,
        'DASHBOARD_ADMIN_TOKEN': admin, 'DASHBOARD_REQUIRE_ADMIN_TOKEN': '1',
    }
    for entry in ('services/micro/.env', 'services/heavy/.env', 'services/client/.env',
                  'apps/dashboard/.env.local'):
        check(not (ROOT / entry).exists(), f'Test refuses to load a local configuration: {entry}')
    subprocess.run([*launch, '-e', PROBE], env=env, cwd=run, check=True, timeout=4)
    print('PASS non-loopback socket denied', flush=True)
    client = create_fixture_tls(tls_directory, env)
    launch.extend(('--use-openssl-ca', '--require', str(ROOT / 'scripts/phoenix-local-tls.cjs')))

    with contextlib.ExitStack() as stack:
        services = []
        try:
            for name, directory, entry, route in SERVICE_SPECS:
                guard()
                log_name = f'{name}.log'
                log = stack.enter_context((run / log_name).open('wb'))
                child = OwnedGroup([*launch, entry], env=env, cwd=ROOT / directory,
                                   stdout=log, stderr=subprocess.STDOUT)
                service = Service(name, child, client)
                services.append(service)
                deadline = time.monotonic() + 12
                while time.monotonic() < deadline:
                    guard()
                    check(child.poll() is None, f'{name} exited; see {log_name}')
                    service.port = service.owned_port()
                    if service.port:
                        result = request(service, route)
                        break
                    time.sleep(0.15)
                else:
                    raise RuntimeError(f'{name} did not become reachable; see {log_name}')
                if name == 'micro':
                    env['MICRO_BASE'] = env['MICRO_BASE_URL'] = f'http://127.0.0.1:{service.port}'
                    env['DASHBOARD_MICRO_PORT'] = str(service.port)
                if name == 'heavy-api':
                    env['DASHBOARD_HEAVY_API_PORT'] = str(service.port)
                if name == 'watcher':
                    env['DASHBOARD_WATCHER_PORT'] = str(service.port)
                    check(not result['streamActive'] and not result['watchAccountConfigured'],
                          'Watcher should be HTTP-only in an offline smoke test')
                print(f'PASS {name} HTTP startup (loopback:{service.port}, pid:{child.pid})', flush=True)
            verify_tls_fixture(services[0])
            exercise(services, admin, guard)
        finally:
            stop_services(services)
    guard()
    for db, table in (('micro.db', 'users'), ('heavy.db', 'watcher_state')):
        with contextlib.closing(sqlite3.connect((run / db).as_uri() + '?mode=ro', uri=True)) as connection:
            check(connection.execute('PRAGMA integrity_check').fetchall() == [('ok',)], f'{db} integrity')
            check(not connection.execute('PRAGMA foreign_key_check').fetchall(), f'{db} foreign keys')
            check(connection.execute('SELECT 1 FROM sqlite_schema WHERE name=? AND type=?',
                                     (table, 'table')).fetchone(), f'{db} missing expected schema')
    print('PASS both disposable databases pass integrity, foreign-key and schema checks')
    print('Not exercised: chain connection/submission, real devices, cryptographic guarantees, or production readiness.')


def main():
    if len(sys.argv) != 2 or sys.platform != 'darwin':
        raise SystemExit('Usage (macOS): python3 scripts/phoenix-local-smoke.py PRIVATE_LOG_DIRECTORY')
    requested = None

    def remember_signum(signum, _frame):
        nonlocal requested
        if requested is None:
            requested = signum

    def guard():
        if requested is not None:
            raise SystemExit(128 + requested)

    signal.signal(signal.SIGTERM, remember_signum)
    signal.signal(signal.SIGINT, remember_signum)
    run_smoke(Path(sys.argv[1]), guard)
    guard()


if __name__ == '__main__':
    main()
