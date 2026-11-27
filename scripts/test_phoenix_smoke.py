"""macOS integration checks for the disposable Phoenix backend smoke runner."""
import contextlib
import errno
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from unittest import mock

SCRIPT = Path(__file__).resolve().with_name('phoenix-local-smoke.py')
RUNNER = runpy.run_path(str(SCRIPT))
SCRATCH = Path(os.environ.get('PHOENIX_TEST_TMPDIR', SCRIPT.parent))
STARTED = re.compile(r'PASS (\S+) HTTP startup \(loopback:(\d+), pid:(\d+)\)')
DESCENDANT = '''
import os, pathlib, signal, sys, time
ready, release = map(pathlib.Path, sys.argv[1:])
signal.signal(signal.SIGTERM, signal.SIG_IGN)
pending = ready.with_suffix('.tmp')
pending.write_text(str(os.getpid()))
pending.rename(ready)
deadline = time.monotonic() + 30
while not release.exists() and time.monotonic() < deadline:
    time.sleep(0.03)
'''


@contextlib.contextmanager
def group_process(cmd, env, cwd=None, *, grace=12):
    with tempfile.TemporaryFile(dir=SCRATCH) as output:
        parent = RUNNER['OwnedGroup'](cmd, env=env, cwd=cwd, stdout=output, stderr=subprocess.STDOUT)
        try:
            yield parent, output
        finally:
            parent.stop(grace=grace)


def wait_until(predicate, timeout=5):
    deadline = time.monotonic() + timeout
    while not predicate():
        if time.monotonic() >= deadline:
            return False
        time.sleep(0.03)
    return True


def wait_for_exit(parent, timeout):
    if not wait_until(lambda: parent.poll() is not None, timeout):
        raise subprocess.TimeoutExpired(f'PID {parent.pid}', timeout)
    return parent.poll()


def running(pid):
    result = subprocess.run(['/bin/ps', '-p', str(pid), '-o', 'stat='],
                            capture_output=True, text=True, timeout=3)
    status = result.stdout.strip()
    if result.returncode == 1 and not (status or result.stderr):
        return False
    result.check_returncode()
    return bool(status) and not status.startswith('Z')


class DescendantTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory(dir=SCRATCH)))
        self.ready, self.release = (self.root / name for name in ('ready', 'release'))
        self.addCleanup(self.release_descendant)
        self.descendant = [sys.executable, '-c', DESCENDANT, str(self.ready), str(self.release)]

    def release_descendant(self):
        self.release.touch()
        if self.ready.exists():
            pid = int(self.ready.read_text())
            self.assertTrue(wait_until(lambda: not running(pid)), f'fixture {pid} failed to exit')

    def descendant_pid(self):
        self.assertTrue(wait_until(self.ready.exists), 'portless fixture never started')
        return int(self.ready.read_text())

    def test_wrapper_cleans_portless_descendant_after_leader_exits(self):
        leader = '''
import pathlib, subprocess, sys, time
subprocess.Popen(sys.argv[2:], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                 stderr=subprocess.DEVNULL)
while not pathlib.Path(sys.argv[1]).exists():
    time.sleep(0.01)
'''
        cmd = [sys.executable, '-c', leader, str(self.ready), *self.descendant]
        with group_process(cmd, os.environ, grace=0.2) as (parent, _):
            self.assertEqual(wait_for_exit(parent, timeout=10), 0)
            self.assertFalse(running(parent.pid), 'fixture leader still running')
            pid = self.descendant_pid()
            self.assertTrue(running(pid))
        with self.assertRaises(ChildProcessError):
            os.waitpid(parent.pid, os.WNOHANG)
        self.assertTrue(wait_until(lambda: not running(pid), timeout=1),
                        f'wrapper leaked portless descendant {pid}')

    def test_wrapper_timeout_reaps_its_group_without_signaling_another(self):
        leader = '''
import signal, subprocess, sys
signal.signal(signal.SIGTERM, signal.SIG_IGN)
subprocess.Popen(sys.argv[1:], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                 stderr=subprocess.DEVNULL)
signal.pause()
'''
        with subprocess.Popen(['/bin/sleep', '30'], start_new_session=True) as unrelated:
            try:
                with self.assertRaises(subprocess.TimeoutExpired):
                    with group_process([sys.executable, '-c', leader, *self.descendant],
                                       os.environ, grace=0.2) as (parent, _):
                        pid = self.descendant_pid()
                        self.assertTrue(running(pid))
                        wait_for_exit(parent, timeout=0.1)
                self.assertTrue(wait_until(lambda: not running(pid), timeout=1),
                                f'wrapper timed out but leaked portless descendant {pid}')
                self.assertIsNone(unrelated.poll(), 'unrelated process was signaled')
            finally:
                unrelated.terminate()

    def run_standalone_fixture(self, *, crash):
        entry = self.root / 'fixture.cjs'
        entry.write_text('const fs = require("node:fs");\n'
                         'const {spawn} = require("node:child_process");\n'
                         f'const [bin, ...args] = {json.dumps(self.descendant)};\n'
                         'spawn(bin, args, {stdio: "ignore"}).unref();\n'
                         f'const ready = {json.dumps(str(self.ready))};\n'
                         f'const crash = {json.dumps(crash)};\n'
                         'setInterval(() => { if (crash && fs.existsSync(ready)) process.exit(23); }, 20);\n'
                         'setTimeout(() => process.exit(24), 20_000).unref();\n')
        # No outer group wrapper: only the standalone runner can clean this child.
        fixture = '''
import runpy, sys
main = runpy.run_path(sys.argv[1])['main']
main.__globals__['SERVICE_SPECS'] = (('fixture', sys.argv[2], 'fixture.cjs', '/health'),)
sys.argv = [sys.argv[1], sys.argv[2]]
main()
'''
        result = subprocess.run([sys.executable, '-c', fixture, str(SCRIPT), str(self.root)],
                                capture_output=True, text=True, timeout=25)
        transcript = result.stdout + result.stderr
        self.assertNotEqual(result.returncode, 0, transcript)
        self.assertIn('fixture exited' if crash else 'fixture did not become reachable', transcript)
        self.assertIn('PASS cleanup verified for 1 started service process groups', transcript)
        pid = self.descendant_pid()
        self.assertFalse(running(pid), f'standalone runner leaked portless descendant {pid}')

    @unittest.skipUnless(sys.platform == 'darwin', 'uses the macOS service launcher')
    def test_standalone_cleans_portless_descendant_after_service_crash(self):
        self.run_standalone_fixture(crash=True)

    @unittest.skipUnless(sys.platform == 'darwin', 'uses the macOS service launcher')
    def test_standalone_cleans_portless_descendant_after_startup_timeout(self):
        self.run_standalone_fixture(crash=False)


@unittest.skipUnless(sys.platform == 'darwin', 'uses macOS process isolation')
class PhoenixSmokeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = self.enterContext(tempfile.TemporaryDirectory(dir=SCRATCH))
        self.directory = Path(self.tmp)
        self.cmd = [sys.executable, str(SCRIPT), str(self.directory)]
        self.env = dict(os.environ, PYTHONUNBUFFERED='1')
        self.env.pop('NODE_OPTIONS', None)

    def run_smoke(self):
        with group_process(self.cmd, self.env) as (parent, output):
            status = wait_for_exit(parent, timeout=60)
            output.seek(0)
            return status, output.read().decode(errors='replace')

    def assert_listeners_stopped(self, transcript):
        listeners = STARTED.findall(transcript)
        self.assertTrue(listeners, transcript)
        self.assertIn('PASS cleanup verified', transcript)
        for _, port, _ in listeners:
            with socket.socket() as s:
                s.settimeout(0.5)
                self.assertEqual(s.connect_ex(('127.0.0.1', int(port))), errno.ECONNREFUSED, transcript)

    def test_private_paths_and_dynamic_service_ports(self):
        path = self.directory / 'private #run?'
        path.mkdir()
        self.cmd[2] = str(path)
        status, transcript = self.run_smoke()
        self.assertEqual(status, 0, transcript)
        self.assertIn('PASS run-specific TLS peer identity', transcript)
        listeners = STARTED.findall(transcript)
        self.assertEqual(len(listeners), 4, transcript)
        ports = {int(port) for _, port, _ in listeners}
        self.assertEqual(len(ports), 4)
        self.assertFalse(ports & {3100, 4100, 4160, 5200})
        runs = list(path.glob('backend-*'))
        self.assertEqual(len(runs), 1)
        self.assertTrue((runs[0] / 'dashboard-data' / 'sessions').is_dir())
        self.assertTrue((runs[0] / 'dashboard-data' / 'runs').is_dir())
        self.assertFalse(list(runs[0].glob('tls-*')), 'temporary TLS key material remained')
        self.assert_listeners_stopped(transcript)

    def test_probe_uses_the_same_clean_environment(self):
        self.env['NODE_OPTIONS'] = '--not-a-node-option'
        status, transcript = self.run_smoke()
        self.assertEqual(status, 0, transcript)
        self.assertIn('PASS non-loopback socket denied', transcript)

    def test_sigterm_cleans_up_started_services(self):
        with group_process(self.cmd, self.env) as (parent, output):
            def transcript():
                fd = output.fileno()
                return os.pread(fd, os.fstat(fd).st_size, 0).decode(errors='replace')

            wait_until(lambda: STARTED.search(transcript()) or parent.poll() is not None, timeout=20)
            self.assertIsNotNone(STARTED.search(transcript()), transcript())
            parent.send(signal.SIGTERM)
            status = wait_for_exit(parent, timeout=20)
            self.assertEqual(status, 128 + signal.SIGTERM, transcript())
            self.assert_listeners_stopped(transcript())

    def test_cleanup_reaps_every_process_before_socket_checks(self):
        processes = [mock.Mock(), mock.Mock()]
        services = [RUNNER['Service']('test', process, None, 50100 + i) for i, process in enumerate(processes)]

        def unavailable_probe():
            for process in processes:
                process.stop.assert_called_once_with()
            raise OSError('probe unavailable')

        with mock.patch.object(socket, 'socket', side_effect=unavailable_probe) as probes:
            with self.assertRaisesRegex(RuntimeError, 'cleanup verification failed'):
                RUNNER['stop_services'](services)
        self.assertEqual(probes.call_count, 2)

    def test_dashboard_local_config_and_environment_precedence_on_state_write(self):
        root = self.directory / 'dashboard-smoke'
        app = root / 'apps' / 'dashboard'
        heavy = root / 'services' / 'heavy'
        app.mkdir(parents=True)
        heavy.mkdir(parents=True)
        (heavy / 'node_modules').symlink_to(SCRIPT.parents[1] / 'services' / 'heavy' / 'node_modules')
        shutil.copy2(SCRIPT.parents[1] / 'apps' / 'dashboard' / 'server.js', app / 'server.js')
        from_file, from_env = root / 'file-config', root / 'env-config'
        (app / '.env.local').write_text(f'DASHBOARD_DATA_DIR={from_file}\n')
        node = shutil.which('node')
        self.assertIsNotNone(node)
        cmd = ['/usr/bin/sandbox-exec', '-p', RUNNER['SEATBELT'], node, 'server.js']
        env = {'PATH': '/usr/bin:/bin', 'HOME': str(root), 'DASHBOARD_BIND_HOST': '127.0.0.1',
               'DASHBOARD_PORT': '0', 'WRITE_DEFAULT_REGRESSION_SUMMARY': '1'}
        for path in (from_file, from_env):
            if path == from_env:
                env['DASHBOARD_DATA_DIR'] = str(from_env)
            with group_process(cmd, env, cwd=app) as (child, _):
                summary = path / 'regressions-summary.json'
                deadline = time.monotonic() + 10
                while not summary.is_file() and child.poll() is None and time.monotonic() < deadline:
                    time.sleep(0.05)
                self.assertTrue(summary.is_file(), f'dashboard summary missing in {path.name}')
                self.assertIn('dashboard-fallback', summary.read_text())
        self.assertFalse((app / 'data').exists(), 'dashboard wrote into the clone default instead of the override')


if __name__ == '__main__':
    unittest.main()
