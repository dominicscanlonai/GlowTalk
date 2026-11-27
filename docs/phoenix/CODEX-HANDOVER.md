# Codex handover

Repository: `dominicscanlonai/GlowTalk`, branch `main`. This snapshot derives from privately verified Wave 003 `2890b32`; use `git rev-parse HEAD` to identify the public snapshot. Read `AGENTS.md`, `PROJECT-STATUS.md`, and `../design/ASSET-INVENTORY.md`.

## Layout

Micro owns auth, contacts, groups, message and SQLite state (`services/micro`). Heavy API and Watcher are in `services/heavy`. The CLI is `services/client`, the local dashboard is `apps/dashboard`, and React Native is `apps/mobile`. The ordinary client in `apps/mobile/src/api` is wired into the existing auth, contact, chat and conversation screens when an Android debug build has a Micro origin. The review selector remains available in a separate build mode.

## Build and checks

Use the [development and acceptance procedure](DEVELOPMENT.md) for the
fresh-clone commands, compiled-client test, Linux and macOS boundaries,
and licensed Android fixture setup. The [project status](PROJECT-STATUS.md)
records current results and release blockers.

The [Catalina build report](NATIVE-ANDROID-REPORT.md) records the verified debug APK. It requires Metro at runtime; the ordinary messaging fixture needs its own Micro-origin configuration.

## Next milestone

Run the debug APK on two authorized Android instances against the disposable
HTTPS fixture and verify delivery in both directions, reconnection, restart
and sign-out. Capture Pixel 8 Pro review evidence separately. Keep claims
limited to checks actually run. Wallet and secure-message simulations remain
separate from the ordinary flow.
