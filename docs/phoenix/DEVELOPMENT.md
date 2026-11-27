# Project Phoenix development and acceptance

Use Node v22.22.2, git, OpenSSL and Python 3. Install packages from each lockfile
at the top of a clean clone.

```sh
for package in services/micro services/heavy services/client apps/dashboard apps/mobile; do
  npm --prefix "$package" ci --ignore-scripts || exit
done
node services/micro/test/wave002/run.cjs
node --test scripts/phoenix-compiled-client.test.cjs
node --test scripts/phoenix-watcher-persistence.test.cjs
(cd apps/mobile && npm test -- --runInBand --testTimeout=20000 && npm run lint && npx --no-install tsc --noEmit)
python3 -m unittest discover -s scripts/design -v
```

Micro and compiled-client acceptance use disposable SQLite and a pinned loopback
TLS peer. See [the isolation requirements](../../services/micro/test/wave002/README.md).
The Watcher suite loads static SQL and synthetic events without launching a
Watcher, connecting to Stellar or provisioning a wallet. The process harness
uses an existing private `PHOENIX_TEST_TMPDIR`. Its service-launch cases require
macOS Seatbelt and report skips on Linux.

## Android debug acceptance

Use JDK 17, the checked-in Gradle 9.3.1 wrapper, Android platform 36, build tools
36.0.0, NDK 27.1.12297006, and platform tools. Provision these through the Android
SDK managed by its license holder. Use an isolated Gradle cache and Android
user directory so debug signing is generated locally. The project supplies a
debug build only for the fixture; release build signing requires separate
configuration.

1. Run `node scripts/phoenix-native-fixture.cjs` from the repo root. Keep it
   running. Record the loopback host port it prints and install its public
   `caFile` as a user CA on two dedicated Android test devices. The test CA is
   accepted by the app only on debug builds for `127.0.0.1`. Remove it after
   acceptance. Use only disposable test devices and accounts.
2. Start Metro from `apps/mobile` with `npm start`. From
   `apps/mobile/android`, run
   `./gradlew :app:assembleDebug -PglowtalkMicroOrigin=https://127.0.0.1:4443`.
   Select the device architecture via `-PreactNativeArchitectures=x86_64` or
   `arm64-v8a` if building for a single test architecture.
3. Verify the APK with the SDK's `apksigner verify --print-certs` and record
   its SHA-256. For each device, reverse `tcp:4443` to the fixture host port
   and `tcp:8081` to Metro using `adb -s <serial> reverse`. Install
   `app/build/outputs/apk/debug/app-debug.apk` on both.
4. Register distinct synthetic accounts. Send and accept a contact request,
   open the conversation on each device, send in both directions, and verify
   the thread after backgrounding, transient disconnection, and restarting
   each app. The current client keeps credentials in memory, so restarting
   requires signing in again. Verify sign-out and reopen the thread with the
   same account. Record actual UI results privately.
5. Build without the origin property for the design review mode. The five-tap
   upper-right selector opens the sample screens. Follow the
   [Native Visual Runbook](../design/NATIVE-VISUAL-RUNBOOK.md) for native evidence.

The Android ordinary transport uses the configured HTTPS origin, certificate
and hostname validation, no cookies, no redirect following and no automatic
retry after transport failures. Metro uses its local debug transport. The
ordinary flow exposes no wallet or secure-message simulation screens.
