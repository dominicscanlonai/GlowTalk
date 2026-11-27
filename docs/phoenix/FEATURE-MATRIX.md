# Current feature verification

Each row has one current status. `VERIFIED` is bounded to the evidence in the row and does not imply release readiness. See [PROJECT-STATUS.md](PROJECT-STATUS.md) for commands and proof locations.

| ID | Capability / owner | Status | Source / evidence | Dependency or next action |
|---|---|---|---|---|
| F01 | Two account registration and password login / 02 | VERIFIED | Micro `server.js`; authenticated smoke with synthetic rows | Refresh/recovery coverage separate |
| F02 | Refresh, logout and access expiry / 02 | PARTIALLY VERIFIED | Micro and compiled-client refresh and logout passed | Rotate refresh credentials and verify immediate access revocation |
| F03 | Profiles and accepted contacts / 02 | VERIFIED | Micro `server.js`; ordinary smoke | Expand privacy/discovery and removal coverage |
| F04 | Blocking and interaction enforcement / 02 | VERIFIED | Isolated Micro contact and relationship block cases | Native block and reporting UI pending |
| F05 | Ordinary bidirectional direct messages / 02 | VERIFIED | Two compiled clients, pinned loopback TLS, paginated SQLite history | Native acceptance pending |
| F06 | Conversation creation and scoped state / 02 | VERIFIED | Micro direct-pair creation and reuse, membership checks and history | Broader legacy client contract and native acceptance pending |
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
| F20 | 14-screen mobile design review / 03+08 | MOCKED | Snapshot screens and 15 verified reference assets | Native comparison remains pending for 14 screens and 13 components |
| F21 | Fresh native APK and authorized device / 03 | BLOCKED | Gradle 9.3.1 reached app configuration on isolated JDK 17 | Licensed SDK and authorized device targets required |
| F22 | Mobile ordinary auth, contacts and messaging / 03 | PARTIALLY VERIFIED | React Native wiring, Jest, Metro and compiled-client acceptance | Kotlin build and native transport/device acceptance pending |
| F23 | Two-device E2EE, replay resistance and secure storage / 04 | BLOCKED | No reviewed two-device acceptance evidence | Threat model, vetted protocol, key lifecycle and independent verification |
| F24 | Production billing / 05 | DEFERRED | Simulation only; no activation | Separate review and timeline |
| F25 | Calling and communities / 03+08 | DEFERRED | Placeholder/planning, not a real service | After core restoration |
| F26 | Production PQC / 04 | DEFERRED | Research references only | Review before any product claims |
| F27 | Backup/readback of local evidence / 01+06 | VERIFIED | Archive checksum, extracted byte compare and copied DB integrity checks | Verify independent backup and restore drills later |
| F28 | Offline/restart retrieval and real-time delivery / 02+03 | PARTIALLY VERIFIED | Compiled clients recovered history after Micro restart | Native reconnection, offline send and real-time delivery remain open |
