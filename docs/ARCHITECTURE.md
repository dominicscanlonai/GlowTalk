# GlowTalk | System architecture

The platform separates user experience, application services, secure-session research and ledger observation.

```mermaid
flowchart LR
  M[React Native mobile] --> A[Typed API / session layer]
  A --> B[Micro API]
  C[CLI] --> B
  B --> D[(SQLite)]
  O[Operations dashboard] --> B
  O --> H[Heavy API]
  H --> W[Watcher]
  W -. research boundary .-> S[Stellar]
  classDef core fill:#10251a,stroke:#7cff4f,color:#fff
  class M,A,B,C,D,O,H,W core
```

Conceptual component map, not proof of live connectivity.

| Component | Repository area | Responsibility |
|---|---|---|
| Mobile | apps/mobile | React Native interface, navigation, typed API client |
| Micro | services/micro | Accounts, profiles, contacts, messages, groups, application state |
| Heavy / Watcher | services/heavy | Secure workflow and ledger observation research |
| CLI | services/client | Engineering and test workflows |
| Operations | apps/dashboard | Local diagnostics and operational interface |

## Engineering boundaries

- Ordinary communication must not require a payment.
- Authenticated service calls and server-side authorisation are separate from native controls.
- Preferences, session tokens, cryptographic material and message content have distinct storage and retention requirements.
- Historical secure messaging is not independently verified production E2EE. Ordinary API messages are not represented as E2EE.
- Live financial operations are disabled in the current programme.
- Calling, push notification and social authentication infrastructure require separate integration and evidence.
- The target navigation architecture is pending owner approval; retain the existing five-tab baseline.

See [status](STATUS.md) and [roadmap](ROADMAP.md).