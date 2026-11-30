<p align="center"><img src="docs/design/gallery/lock-chat-board03.png" alt="GlowTalk lock-in-chat-bubble mark from the original Brand DNA board" width="162"></p>

<h1 align="center">GlowTalk</h1>
<p align="center"><strong>Secure. Private. Yours.</strong></p>
<p align="center">Private communication · Verifiable message states · User-controlled identity<br>React Native · Node.js · SQLite · Stellar research</p>

<p align="center">
  <img alt="Design system v1.0" src="https://img.shields.io/badge/DESIGN%20SYSTEM-v1.0-58D12F?style=for-the-badge&labelColor=0A0A0A">
  <img alt="React Native" src="https://img.shields.io/badge/MOBILE-React%20Native-7CFF4F?style=for-the-badge&labelColor=121212">
  <img alt="Development status" src="https://img.shields.io/badge/STATUS-In%20development-374151?style=for-the-badge&labelColor=0A0A0A">
</p>
<p align="center"><a href="#design-authority">Design authority</a> · <a href="#product-vision">Product vision</a> · <a href="#application-experience">Application</a> · <a href="#engineering-roadmap">Roadmap</a> · <a href="#project-phoenix">Status</a> · <a href="#development">Development</a></p>

> [!IMPORTANT]
> Experimental reconstruction. The brand tagline expresses design intent, not a security guarantee. A local standalone Android preview has been demonstrated; full native acceptance, production E2EE and live Stellar operation remain unverified.

## Production V2 | Native development

<p align="center">
<img alt="Native composition 12 of 14" src="https://img.shields.io/badge/NATIVE%20COMPOSITION-12%20%2F%2014-7CFF4F?style=for-the-badge&labelColor=0A0A0A">
<img alt="Pixel 8 Pro local preview" src="https://img.shields.io/badge/ANDROID-Pixel%208%20Pro-58D12F?style=for-the-badge&labelColor=0A0A0A">
</p>

**30 November 2026 · Stage 1 native composition · 85.7% locally reviewed**

| Suite | Initial visual review | Status |
|---|---:|---|
| Authentication & launch | 3 / 3 | Splash locked; precision refinement pending |
| Messaging & security states | 5 / 5 | Chats alignment approved; simulated security sequence |
| Communication & preferences | 4 / 4 | Contacts, Calls, Updates and Settings inspected |
| Wallet & Security Center | 0 / 2 | Wallet patch supplied; Security Center next |

**Design milestones:** approved animated splash and adaptive launcher; consistent branded headers; shared native insets and pinned five-tab navigation; red-to-amber-to-green simulated verification sequence.

[Full V2 screen register, design authority and engineering handover](docs/design/production-v2/README.md)

> Local progress is ahead of the public source. The latest manual patches, fourteen V2 artwork files and APK are not synchronized to GitHub. The gallery below remains the original V1 reference, not screenshots of the current build.

## Product vision

GlowTalk brings together everyday messaging, privacy controls, verifiable message states and optional transaction-linked communication concepts in one premium mobile experience. Ordinary messages must work without payment. The long-term objective is to give users meaningful control over their identity, conversations and security settings.

### What GlowTalk is designed to do

| Capability | Product direction | Current position |
|---|---|---|
| Accounts | Registration, sign-in, profiles, device/session management | Isolated backend and typed client |
| Conversations | Direct chats, groups, history, delivery/read indicators, offline sync | Ordinary backend paths tested; native wiring pending |
| Contacts | Discovery, invitations, acceptance, blocking and reporting | Contact backend tested; live UI pending |
| Attachments | Authorized file transfer, metadata, integrity and retention | Metadata tested; transfer pending |
| Secure messaging | Authenticated peer keys, client-held secrets, locked/unlocked/verified message experience | Historical/demo flows; production E2EE unverified |
| Transaction-bound messages | Optional Stellar-linked state and independently verified reconciliation | Offline Watcher fixtures; live operation unverified |
| Calls and updates | Voice/video and release, security and activity feed | Local synthetic UI previews; live functionality pending |
| Privacy and security | Device management, verification, session revocation, privacy controls | Design concepts and partial backend foundations |
| Wallet | Future self-custody and Stellar-linked functionality | V2 preview patch supplied; no live payment activation |

[Explore the complete product scope and acceptance gates](docs/product/PRODUCT-SCOPE.md).

## Design authority

<a href="docs/design/reference-v1/14-master-reference-board.png?raw=true"><img src="docs/design/reference-v1/14-master-reference-board.png" alt="GlowTalk master design reference board" width="100%"></a>

[Visual engineering baseline and compliance matrix](docs/design/DESIGN-COMPLIANCE-MATRIX.md)

**The owner-supplied GlowTalk Design Ready Pack v1.0 is the visual direction for all future application work.** Retain the original aurora artwork, lock-in-chat-bubble identity, dark surfaces, deliberate green illumination and compact messaging hierarchy. The existing app is the implementation baseline; reconcile reference variants before changing tokens or assets.

| Visual foundation | Reference |
|---|---|
| Primary / trust | ![Primary](https://img.shields.io/badge/Primary-7CFF4F-7CFF4F?style=flat-square&labelColor=121212) |
| Dark surfaces | ![Background](https://img.shields.io/badge/Background-0A0A0A-0A0A0A?style=flat-square&labelColor=374151) ![Surface](https://img.shields.io/badge/Surface-121212-121212?style=flat-square&labelColor=374151) |
| Verified / success | ![Verified](https://img.shields.io/badge/Verified-4CFF88-4CFF88?style=flat-square&labelColor=121212) |
| Locked / danger | ![Locked](https://img.shields.io/badge/Locked-FF4D4D-FF4D4D?style=flat-square&labelColor=121212) |
| Warning / information | ![Warning](https://img.shields.io/badge/Warning-FFC107-FFC107?style=flat-square&labelColor=121212) ![Info](https://img.shields.io/badge/Info-4DA3FF-4DA3FF?style=flat-square&labelColor=121212) |
| Wallet concept | ![Wallet](https://img.shields.io/badge/Wallet-00E5A8-00E5A8?style=flat-square&labelColor=121212) |

These are reference palette values, not a claim that current code implements them.

[Design Ready Brief](docs/design/DESIGN-READY-BRIEF.md) · [Implementation standard](docs/design/IMPLEMENTATION-STANDARD.md) · [Asset inventory](docs/design/ASSET-INVENTORY.md) · [Preservation policy](docs/design/PRESERVATION.md)

Select a board for its full-resolution original. These are design references, not runtime evidence.

<table>
<tr>
<td align="center" width="33%"><a href="docs/design/reference-v1/01-designer-ready-overview.png?raw=true"><img src="docs/design/reference-v1/01-designer-ready-overview.png" alt="Designer Ready Overview" width="300"><br>01 Designer Ready Overview</a></td>
<td align="center" width="33%"><a href="docs/design/reference-v1/02-designer-ready-components.png?raw=true"><img src="docs/design/reference-v1/02-designer-ready-components.png" alt="Designer Ready Components" width="300"><br>02 Designer Ready Components</a></td>
<td align="center" width="33%"><a href="docs/design/reference-v1/03-brand-design-dna.png?raw=true"><img src="docs/design/reference-v1/03-brand-design-dna.png" alt="Brand Design Dna" width="300"><br>03 Brand Design Dna</a></td>
</tr>
<tr>
<td align="center" width="33%"><a href="docs/design/reference-v1/04-system-overview.png?raw=true"><img src="docs/design/reference-v1/04-system-overview.png" alt="System Overview" width="300"><br>04 System Overview</a></td>
<td align="center" width="33%"><a href="docs/design/reference-v1/05-colour-system.png?raw=true"><img src="docs/design/reference-v1/05-colour-system.png" alt="Colour System" width="300"><br>05 Colour System</a></td>
<td align="center" width="33%"><a href="docs/design/reference-v1/06-colour-system-alternate.png?raw=true"><img src="docs/design/reference-v1/06-colour-system-alternate.png" alt="Colour System Alternate" width="300"><br>06 Colour System Alternate</a></td>
</tr>
<tr>
<td align="center" width="33%"><a href="docs/design/reference-v1/07-typography-system.png?raw=true"><img src="docs/design/reference-v1/07-typography-system.png" alt="Typography System" width="300"><br>07 Typography System</a></td>
<td align="center" width="33%"><a href="docs/design/reference-v1/08-layout-system.png?raw=true"><img src="docs/design/reference-v1/08-layout-system.png" alt="Layout System" width="300"><br>08 Layout System</a></td>
<td align="center" width="33%"><a href="docs/design/reference-v1/09-component-system.png?raw=true"><img src="docs/design/reference-v1/09-component-system.png" alt="Component System" width="300"><br>09 Component System</a></td>
</tr>
<tr>
<td align="center" width="33%"><a href="docs/design/reference-v1/10-iconography-effects.png?raw=true"><img src="docs/design/reference-v1/10-iconography-effects.png" alt="Iconography Effects" width="300"><br>10 Iconography Effects</a></td>
<td align="center" width="33%"><a href="docs/design/reference-v1/11-messaging-suite.png?raw=true"><img src="docs/design/reference-v1/11-messaging-suite.png" alt="Messaging Suite" width="300"><br>11 Messaging Suite</a></td>
<td align="center" width="33%"><a href="docs/design/reference-v1/12-trust-finance-suite.png?raw=true"><img src="docs/design/reference-v1/12-trust-finance-suite.png" alt="Trust Finance Suite" width="300"><br>12 Trust Finance Suite</a></td>
</tr>
<tr>
<td align="center" width="33%"><a href="docs/design/reference-v1/13-trust-finance-alternate.png?raw=true"><img src="docs/design/reference-v1/13-trust-finance-alternate.png" alt="Trust Finance Alternate" width="300"><br>13 Trust Finance Alternate</a></td>
<td align="center" width="33%"><a href="docs/design/reference-v1/14-master-reference-board.png?raw=true"><img src="docs/design/reference-v1/14-master-reference-board.png" alt="Master Reference Board" width="300"><br>14 Master Reference Board</a></td>
<td align="center" width="33%"><a href="docs/design/reference-v1/15-consolidated-design-authority.png?raw=true"><img src="docs/design/reference-v1/15-consolidated-design-authority.png" alt="Consolidated Design Authority" width="300"><br>15 Consolidated Design Authority</a></td>
</tr>
</table>

## Application experience

| Messaging suite | Trust & identity suite |
|---|---|
| 01 Splash | 09 Contacts |
| 02 Login | 10 Calls |
| 03 Register | 11 Updates |
| 04 Chats | 12 Settings |
| 05 Conversation | 13 Wallet |
| 06 Locked message | 14 Security Centre |
| 07 Unlock flow | |
| 08 Verified message | |

The 14 screens are the existing design scope, not a feature-completion claim. Ordinary messaging comes first; unverified security, calls and wallet experiences remain gated or clearly labelled demonstration content.

## Project Phoenix

| Area | Status |
|---|---|
| Sanitized Wave 003 source | Published |
| Pre-publication Micro regression | 77 checks reported passed |
| Fresh-clone regression | Outstanding |
| Compiled mobile client acceptance | Pending |
| Native Android standalone preview | Locally demonstrated; source sync and reproducibility pending |
| Two-instance live messaging | Unverified |
| Animated splash and adaptive launcher | Owner-approved local implementation |
| V2 individual artwork | 14/14 staged locally; public asset import pending |
| Native UI fidelity | 12/14 initial compositions locally reviewed; Stage 2 precision and final acceptance pending |
| Production E2EE and live Stellar | Unverified |

## Engineering roadmap

| Phase | Objective |
|---|---|
| 01 Recovery | Preserve sanitized source and original visual references |
| 02 Reproducibility | Fresh-clone regression and compiled-client acceptance |
| 03 Functional app | Authorized direct conversations and real screen integration |
| 04 Native Android | Licensed toolchain, APK, verified transport and two-instance messaging |
| 05 Security | Independently reviewed key ownership, peer authentication and secure-message verification |
| 06 Stellar research | Synthetic test-network reconciliation, no live funds |
| 07 Release | Privacy, abuse reporting, accessibility, independent review and controlled beta |
| 08 Expansion | iOS and additional platforms/features following separate review |

## System architecture

```mermaid
flowchart TD
    A[React Native app] --> B[Micro API]
    C[CLI] --> B
    B --> D[(SQLite)]
    E[Local dashboard] --> B
    E --> F[Heavy API]
    F --> G[Stellar Watcher]
    G -. future verified integration .-> H[Stellar test network]
    classDef core fill:#15331c,stroke:#7cff4f,color:#ffffff
    class A,B,C,D,E,F,G core
```

Conceptual component map; it does not certify live service connectivity.

## Development

Hermes and Codex must start with [AGENTS.md](AGENTS.md), [Production V2 handover](docs/design/production-v2/README.md), [Codex handover](docs/phoenix/CODEX-HANDOVER.md) the [design implementation standard](docs/design/IMPLEMENTATION-STANDARD.md) and [product scope](docs/product/PRODUCT-SCOPE.md).

React Native client: apps/mobile. Node/SQLite Micro: services/micro. Heavy and Watcher: services/heavy. CLI: services/client. Dashboard: apps/dashboard.

Public repository: publish only audited material. Never commit credentials, private keys, personal data, recovered databases or recovery archives. No production deployment or real payment activation.

<p align="center"><strong>Designed for trust. Built for privacy. Made for you.</strong></p>
