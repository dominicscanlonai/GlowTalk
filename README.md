<p align="center"><img src="docs/brand/platform-banner.svg" alt="GlowTalk communications platform — Secure. Private. Yours." width="100%"></p>

<p align="center">
<img src="https://img.shields.io/badge/ENGINEERING-PHASE%2002-7CFF4F?style=for-the-badge&labelColor=09130D" alt="Phase 2 functional engineering">
<img src="https://img.shields.io/badge/PLATFORM-ANDROID%20FIRST-7CFF4F?style=for-the-badge&labelColor=09130D" alt="Android first">
<img src="https://img.shields.io/badge/STATUS-ACTIVE%20DEVELOPMENT-45D9AD?style=for-the-badge&labelColor=09130D" alt="Active development">
</p>

<p align="center"><a href="#platform">Platform</a> · <a href="#architecture">Architecture</a> · <a href="#engineering-programme">Roadmap</a> · <a href="#development">Development</a> · <a href="#security-and-trust">Security</a></p>

## Communication, identity and trust

**GlowTalk is a mobile-first communications platform being engineered around everyday conversations, user-controlled identity, privacy preferences and verifiable message states.** Its architecture brings messaging, contacts, groups, calling and account management together with a separate research layer for secure workflows and Stellar reconciliation.

Ordinary communication is designed to work without payment. The product is under active development; its brand promise expresses an objective, not a certified security guarantee.

## Platform

<table>
<tr><td width="50%"><h3>01 / Communication</h3>Direct conversations, group messaging, attachments, message history, delivery states, voice and video calling.</td><td width="50%"><h3>02 / Identity</h3>GlowID, profiles, account lifecycle, contact relationships, authorised devices and session management.</td></tr>
<tr><td><h3>03 / Privacy &amp; trust</h3>Privacy controls, blocked contacts, permission boundaries, secure-message research and evidence-driven verification.</td><td><h3>04 / Application control</h3>Dashboard, notifications, storage and data, localisation, accessibility, appearance and release information.</td></tr>
<tr><td><h3>05 / Infrastructure</h3>React Native client, Node.js services, SQLite state, CLI and operational diagnostics.</td><td><h3>06 / Ledger research</h3>Optional transaction-linked communication concepts and Stellar observation. Current wallet experience is disconnected and synthetic.</td></tr>
</table>

## Current engineering checkpoint

**30 November 2026 · Phase 2 / Functional engineering**

| Workstream | Current position |
|---|---|
| Native application | 14 of 14 primary screen compositions locally reviewed |
| Android runtime | Standalone ARM64 preview demonstrated on physical hardware |
| Core services | Recovered Micro, Heavy, Watcher, CLI and dashboard baseline |
| Regression evidence | Historical isolated Micro: 77 checks reported passed |
| Functional engineering | Codex assigned preservation, navigation and Settings implementation |
| Production messaging | Independent two-device native acceptance outstanding |
| Security | Production E2EE and authenticated peer-key design not independently verified |
| Release | No production release or live financial operation |

The latest local mobile source and artwork have not yet been synchronized to this public repository. Screen review is not functional acceptance.

[Full engineering status and evidence boundaries →](docs/STATUS.md)

## Architecture

```mermaid
flowchart LR
    M[Mobile application] --> A[Typed API and session layer]
    A --> B[Micro API]
    B --> D[(SQLite)]
    C[CLI] --> B
    O[Operations dashboard] --> B
    O --> H[Heavy API]
    H --> W[Watcher]
    W -. research boundary .-> S[Stellar]
    classDef core fill:#10251a,stroke:#7cff4f,color:#ffffff
    class M,A,B,C,D,O,H,W core
```

Conceptual architecture; individual connections and security properties require verification.

| Layer | Technology | Responsibility |
|---|---|---|
| Client | React Native, TypeScript | Native application, navigation, preferences and API integration |
| Micro | Node.js, SQLite | Identity, accounts, contacts, conversations and groups |
| Heavy | Node.js | Secure workflow research and supporting services |
| Watcher | Node.js, Stellar research | Observation and reconciliation |
| Engineering | CLI, local dashboard | Diagnostics, verification and development workflows |

[Architecture →](docs/ARCHITECTURE.md) · [API specification →](docs/API-SPEC.md) · [Database schema →](docs/DATABASE-SCHEMA.md)

## Engineering programme

The current priority is functional completeness, not additional visual mockups. Every application control must have a defined destination, data source, permission boundary and acceptance test.

| Sprint | Delivery objective |
|---|---|
| 000–001 | Preserve baseline, audit controls, typed navigation and secondary routes |
| 002 | Persistent Settings, language, privacy, storage, account and device pages |
| 003 | Authentication and account lifecycle |
| 004 | Contacts and ordinary messaging; two-client native verification |
| 005 | Groups and secure-message lifecycle |
| 006 | Calling and notifications |
| 007 | Updates, dashboard and service status |
| 008 | Disconnected wallet interface |
| 009 | Reliability, accessibility, security and release hardening |
| 010 | Final visual precision and owner acceptance |

**Immediate assignment:** Sprints 000–002. Completion has not yet been reported.

[Complete functional roadmap →](docs/ROADMAP.md) · [Product scope →](docs/product/PRODUCT-SCOPE.md)

## Security and trust

GlowTalk distinguishes implemented behaviour from proposed capability. The recovered ordinary messaging API is not represented as end-to-end encrypted. Historical secure-message experiments require authenticated peer keys, client-held secrets, threat modelling and independent review before production E2EE claims.

Demonstration identities, verification states and wallet records are synthetic. No live payments or financial activation are authorised in the current programme. Production deployment requires separate review, privacy and abuse-reporting controls, and verified release acceptance.

## Development

| Repository area | Purpose |
|---|---|
| [apps/mobile](apps/mobile) | Native React Native client |
| [services/micro](services/micro) | Application API and persistence |
| [services/heavy](services/heavy) | Heavy API and Watcher |
| [services/client](services/client) | Engineering CLI |
| [apps/dashboard](apps/dashboard) | Local operational interface |
| [docs](docs) | Technical documentation and development evidence |

Start with [AGENTS.md](AGENTS.md), the [engineering roadmap](docs/ROADMAP.md) and [status register](docs/STATUS.md). Use isolated synthetic fixtures and record actual test results. Preserve local checkpoints and keep secrets, private databases and unrelated assets outside public Git history.

<details>
<summary>Visual identity and historical development references</summary>

The original GlowTalk mark, aurora artwork and neon-green identity remain protected. Native design references are maintained separately from functional engineering.

- [Production V2 visual baseline](docs/design/production-v2/README.md)
- [Original design boards](docs/design/reference-v1/)
- [Implementation standard](docs/design/IMPLEMENTATION-STANDARD.md)
- [Project Phoenix recovery handover](docs/phoenix/CODEX-HANDOVER.md)

These references are not runtime evidence.

</details>

---

<p align="center"><strong>GLOWTALK</strong><br>Communication · Identity · Trust<br><sub>Engineering the platform, one verified capability at a time.</sub></p>
