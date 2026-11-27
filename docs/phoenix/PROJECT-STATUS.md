# Project Phoenix verification status

Verified 27 November 2026 from a fresh clone of public `main` at
`aa684dff1e4106d59f7e1904e6777239b5a3840d`. The published branch matched
the requested checkpoint and its Git object integrity check passed. The
development checkpoints below build on that history.

| Checkpoint | Work |
|---|---|
| `dc324a3` | Independent board inspection and comparison arithmetic |
| `6eff2be` | Direct-conversation authorization, history and refresh-response hygiene |
| `dc8d936` | Linux Micro isolation, portable Watcher fixtures, compiled-client and native fixture runners |
| `6d877d2` | Ordinary React Native flow, Android transport and debug build configuration |

## Results

| Check | Result |
|---|---|
| Fresh installs | All five lockfiles installed under Node 22.22.2 using `npm ci --ignore-scripts` |
| Micro synthetic regression | 85 passed, 0 failed, 0 skipped on Linux. Includes account, contact and block flows, conversation authorization, cursor pagination, disposable SQLite restart and cleanup |
| Compiled mobile client | Passed over pinned loopback TLS using two distinct accounts and separate session objects. Verified accepted contacts, bidirectional ordinary messages, inbox and history cursors, refresh, logout, and re-login and recovery after Micro restarted |
| Offline Watcher | 5 passed. Synthetic operations, SQLite identity and replay persistence, no Watcher process or Stellar transport |
| Mobile | 31 Jest checks passed across 4 suites. ESLint and TypeScript passed. Metro produced an Android JavaScript bundle. The existing SafeAreaView deprecation appears in Jest |
| Service syntax | Micro, Heavy, CLI and dashboard checks passed |
| Python process lifecycle | 2 passed on Linux, 7 macOS Seatbelt cases skipped |
| Native fixture | Launcher served trusted loopback HTTPS and cleaned up its disposable state after SIGTERM |
| Native APK | Gradle 9.3.1 and Temurin 17.0.21.1 archives verified. Gradle reached app configuration and stopped with `SDK location not found`. No APK, signing verification or device run |
| Visual comparison | All 15 SHA-256 digests matched. Original board 03 mark crop reproduced exactly. Comparison test passed. Source measurements are in [Visual Verification](VISUAL-VERIFICATION.md) |
| Native visuals and accessibility | Pending for all 14 screens and 13 components. No current screenshot, Pixel 8 Pro run, or rendered accessibility result |

## Remaining release blockers

- A licensed Android SDK with platform 36, build tools 36.0.0, NDK
  27.1.12297006, and platform tools. Two authorized Android instances and
  a Pixel 8 Pro reference configuration are needed for native acceptance.
- The Android transport module and UI flows require APK/runtime acceptance.
  Restart currently requires sign-in again. Native protected session
  storage, device session revocation, and offline send/retry are open.
- Refresh credentials are reusable until expiry or revocation. Logout
  revokes the refresh credential, while already-issued access JWTs can
  remain valid until expiry. Production session guarantees require
  lifecycle changes and independent verification.
- The independent security review identified CLI key-handling and peer
  identity trust gaps. Ordinary messaging was verified. Simulation UI and
  historical CLI behavior do not establish demonstrated secure messaging
  for this build. Production E2EE and native secure-message behavior remain
  unverified.
- Resolve mark, typography and palette alternatives with owner approval
  after native measurement. No canonical proposal has been approved.

Independent agents inspected the original reference boards and reviewed the
backend authorization, authentication and key ownership. Live Stellar,
wallet funds and deployment were outside the acceptance runs. Use the
[development and acceptance procedure](DEVELOPMENT.md) to reproduce the
checks.
