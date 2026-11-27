<p align="center"><img src="docs/design/gallery/historical-splash.png" alt="Original GlowTalk aurora splash, historical device capture" width="190"></p>

<h1 align="center">GlowTalk</h1>
<p align="center"><strong>Secure. Private. Yours.</strong></p>
<p align="center">A conversation-first messaging experience · Project Phoenix</p>

<p align="center">
  <img alt="Design system v1.0" src="https://img.shields.io/badge/DESIGN%20SYSTEM-v1.0-58D12F?style=for-the-badge&labelColor=0A0A0A">
  <img alt="React Native" src="https://img.shields.io/badge/MOBILE-React%20Native-7CFF4F?style=for-the-badge&labelColor=121212">
  <img alt="Development status" src="https://img.shields.io/badge/STATUS-In%20development-374151?style=for-the-badge&labelColor=0A0A0A">
</p>
<p align="center"><a href="#design-authority">Design authority</a> · <a href="#application-experience">Application</a> · <a href="#project-phoenix">Status</a> · <a href="#development">Development</a></p>

> [!IMPORTANT]
> Experimental reconstruction. The brand tagline expresses design intent, not a security guarantee. Native Android acceptance, production E2EE and live Stellar operation remain unverified.

## Design authority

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

The 15 original visual boards await binary import into docs/design/reference-v1/. The historical splash above is a real recovered capture, not a new build. Do not confuse concept artwork with runtime evidence.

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
| Native Android and two-instance messaging | Unverified |
| Production E2EE and live Stellar | Unverified |

## Development

Hermes and Codex must start with [AGENTS.md](AGENTS.md), [Codex handover](docs/phoenix/CODEX-HANDOVER.md) and the [design implementation standard](docs/design/IMPLEMENTATION-STANDARD.md).

React Native client: apps/mobile. Node/SQLite Micro: services/micro. Heavy and Watcher: services/heavy. CLI: services/client. Dashboard: apps/dashboard.

Public repository: publish only audited material. Never commit credentials, private keys, personal data, recovered databases or recovery archives. No production deployment or real payment activation.

<p align="center"><strong>Designed for trust. Built for privacy. Made for you.</strong></p>
