# Current feature verification

Each row has one current status. `VERIFIED` is bounded to the evidence in the row and does not imply release readiness. See [PROJECT-STATUS.md](PROJECT-STATUS.md) for commands and proof locations.

| ID | Capability / owner | Status | Source / evidence | Dependency or next action |
|---|---|---|---|---|
| F01 | Two account registration and password login / 02 | VERIFIED | Micro `server.js`; authenticated smoke with synthetic rows | Refresh/recovery coverage separate |
| F02 | Logout, expiry, refresh and revocation / 02 | IMPLEMENTED BUT UNVERIFIED | Micro auth routes, `db.js` | Add isolated lifecycle tests |
| F03 | Profiles and accepted contacts / 02 | VERIFIED | Micro `server.js`; ordinary smoke | Expand privacy/discovery and removal coverage |
| F04 | Blocking and interaction enforcement / 02 | IMPLEMENTED BUT UNVERIFIED | Micro `server.js`, CLI; historical docs | Verify actor scoping defensively |
| F05 | Ordinary bidirectional direct send/poll / 02 | VERIFIED | Synthetic two-user smoke; no Stellar network | Device/restart/offline and realtime separate |
| F06 | Conversation creation and scoped state / 02 | PARTIALLY VERIFIED | Create accepted in smoke; legacy route authorization unproven | Review before mobile integration |
| F07 | Message actions and search / 02 | IMPLEMENTED BUT UNVERIFIED | Micro message/search routes and historical scripts | Portable regression suite |
| F08 | Device-derived CLI secure-session keys / 04 | IMPLEMENTED BUT UNVERIFIED | CLI + Micro; historic X25519/HKDF path | Authenticated negotiation/key lifecycle review |
| F09 | Session rotation and message expiry / 04 | IMPLEMENTED BUT UNVERIFIED | Micro and CLI; former test script | Deterministic synthetic test and key lifecycle review |
| F10 | Secure group session simulation / 04 | MOCKED | Recovered group session and secure-sim paths | No production crypto or verified per-device fanout |
| F11 | Group roles, membership, drift and rotation prompts / 02 | IMPLEMENTED BUT UNVERIFIED | Micro groups and notifications routes | Recovered tests, not runtime verified |
| F12 | Attachment metadata and transitions / 02 | IMPLEMENTED BUT UNVERIFIED | Micro attachment endpoints and schema | Verify authorization and lifecycle |
| F13 | Binary attachment transport / 02 | MISSING | Metadata-only source and docs | Design vetted storage and encryption first |
| F14 | Wallet metadata/transaction interfaces / 05 | IMPLEMENTED BUT UNVERIFIED | Heavy API, Micro and CLI; no financial activity | Non-transactional fixtures; separate reviews |
| F15 | Stellar PUBLIC payment and message linkage / 05 | HISTORICALLY DOCUMENTED | State/working-truth docs; no fresh contact, signing or payment | Inactive for recovery |
| F16 | Watcher HTTP startup / 05 | VERIFIED | Offline `/status`, stream disabled | No inference of live stream or reconciliation |
| F17 | Watcher stream and reconciliation / 05 | IMPLEMENTED BUT UNVERIFIED | `services/heavy/src/watcher.js`; local HTTP only | Synthetic ingress fixture and durable replay gate |
| F18 | Administrative dashboard basics / 07 | PARTIALLY VERIFIED | Loopback HTML and token-authenticated live status | Admin controls and stream truth gate |
| F19 | CLI runtime end-to-end / 02 | RECOVERED | `services/client/src/index.js`, lockfile and syntax check | Recover portable contract tests |
| F20 | 14-screen mobile UI / 03+08 | MOCKED | `App.tsx`, `src/screens`, prior Pixel screenshots and Jest previews | Do not market fixture behavior |
| F21 | Fresh native APK and authorized current device / 03 | BLOCKED | Gradle 9.3.1 launched on isolated JDK 17; required SDK packages unavailable; no ADB device | Verified JDK/SDK and authorized device |
| F22 | Mobile real auth, messaging, wallet, notification delivery / 03 | MISSING | Prototype only; no integrated acceptance evidence | PHX-401 and subsequent integration |
| F23 | Two-device E2EE, replay resistance and secure storage / 04 | BLOCKED | No reviewed two-device acceptance evidence | Threat model, vetted protocol, key lifecycle and independent verification |
| F24 | Production billing / 05 | DEFERRED | Simulation only; no activation | Separate review and timeline |
| F25 | Calling and communities / 03+08 | DEFERRED | Placeholder/planning, not a real service | After core restoration |
| F26 | Production PQC / 04 | DEFERRED | Research references only | Review before any product claims |
| F27 | Backup/readback of local evidence / 01+06 | VERIFIED | Archive checksum, extracted byte compare and copied DB integrity checks | Verify independent backup and restore drills later |
| F28 | Offline/restart retrieval and realtime delivery / 02+03 | NOT DISCOVERED | Polling smoke is neither real-time delivery nor offline recovery | Audit reconnect/retry/dedup APIs and mobile storage |
