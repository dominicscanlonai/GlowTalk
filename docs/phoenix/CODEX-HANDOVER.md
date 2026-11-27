# Codex handover

Repository: `dominicscanlonai/GlowTalk`, branch `main`. This snapshot derives from privately verified Wave 003 `2890b32`; use `git rev-parse HEAD` to identify the public snapshot. Read `AGENTS.md`, `PROJECT-STATUS.md`, and `../design/ASSET-INVENTORY.md`.

## Layout

Micro owns auth, contacts, groups, message and SQLite state (`services/micro`). Heavy API and Watcher are in `services/heavy`. The CLI is `services/client`, the local dashboard is `apps/dashboard`, and React Native is `apps/mobile`. The mobile ordinary API client is in `apps/mobile/src/api`; it is not wired into the demo screens.

## Build and checks

Use Node 22.22.2. Run `npm ci --ignore-scripts` in `services/micro`, `services/heavy`, `services/client`, `apps/dashboard`, and `apps/mobile`. The macOS Micro regression uses a populated npm cache and `node services/micro/test/wave002/run.cjs` from the repository root. For mobile, run `npm test -- --runInBand --testTimeout=20000`, `npm run lint`, and `./node_modules/.bin/tsc --noEmit` from `apps/mobile`. The macOS process suite is `PHOENIX_TEST_TMPDIR=<existing-private-directory> python3 scripts/test_phoenix_smoke.py -v`. The Watcher fixture expects an existing `../evidence/watcher` relative to the checkout root; run `node --test scripts/phoenix-watcher-persistence.test.cjs` with networking disabled.

Android needs JDK 17, Gradle wrapper 9.3.1, platforms;android-36, build-tools;36.0.0 and ndk;27.1.12297006. Use a licensed SDK and fresh isolated debug signing; no native APK has been verified.

## Next milestone

Build reproducible compiled-client acceptance against isolated Micro over pinned loopback TLS and disposable SQLite. Use synthetic accounts and reviewed setup; legacy direct-conversation authorization needs review before live wiring. Then connect the existing screens, verify native redirect handling and secure session storage, and exchange ordinary messages between two app instances. Keep demo mode distinct. Preserve original assets and UI; do not redesign. No public deployment, live payments, recovered data, or E2EE claims.
