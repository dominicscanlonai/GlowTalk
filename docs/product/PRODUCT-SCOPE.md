# GlowTalk | Platform product specification

**Secure. Private. Yours.** is the brand aspiration. This document defines intended product behavior, not a guarantee of current capabilities.

**Current programme: Phase 2 functional engineering · 30 November 2026.** See the [active roadmap](../ROADMAP.md) and [current evidence register](../STATUS.md). Historical delivery gates below remain acceptance requirements, not the sprint order.

## Product vision
GlowTalk is a conversation-first mobile messaging platform intended to unite private communication, verifiable message state, user-controlled identity and optional Stellar-linked workflows in one coherent experience. Ordinary communication must be useful without any payment. Security and financial features must earn their labels through independent verification, not visual presentation.

## Capability matrix

| Domain | Recovered or demonstrated | Planned product capability |
|---|---|---|
| Accounts and profiles | Isolated Micro registration/login/refresh, profiles; typed mobile API | Native onboarding, session persistence, recovery, device management and account deletion |
| Contacts | Request, acceptance, blocking tested on isolated backend | Search, mutual contacts, privacy preferences, reporting and blocking UI |
| Direct messages | Send/poll client exists; isolated ordinary message tests | Authorized direct conversation lifecycle, history, delivery/read state, offline retry and synchronization |
| Groups | Isolated group membership and messaging regressions | Group creation, roles, invites, administration, secure group lifecycle |
| Attachments | Metadata and state transitions tested | Upload/download, authorization, integrity, size controls and safe retention |
| Secure messages | Historical CLI encryption and demonstration UI; server-provided peer keys remain a trust gap | Independently assessed client-held key architecture, authenticated peers, locked/unlocked/verified states, device revocation, replay resistance |
| Transaction-bound message concepts | Historical Stellar workflow and offline Watcher fixtures | Optional test-network validation of message/payment state, idempotent reconciliation, failure recovery; no live activation until approved |
| Calls | Local native preview; live functionality unverified | Voice/video, permissions, call history and secure transport assessment |
| Updates | Local native preview | Release, security and activity feeds, detail pages and trusted metadata |
| Wallet | Design screen with illustrative balances | Future self-custody and Stellar integration subject to security, legal and product review; no real funds in development |
| Security centre | Local Dashboard / Security composition | Actual device/session state, security warnings, verification and privacy controls |
| Settings | Local native preview; functional suite assigned | Privacy, notifications, accessibility, appearance, storage, account lifecycle |
| Operations | Recovered local dashboard and CLI | Authenticated operational health, diagnostics without exposing content or secrets |
| Platforms | Local standalone Android ARM64 preview demonstrated; current source not yet synchronized | Android first, iOS later, desktop/web subject to separate scope |

## Fourteen-screen design contract
1. Splash: original aurora artwork, exact approved lock-in-chat-bubble branding.
2. Login: real sign-in, visible errors, session handling.
3. Register: validation, account creation, clear consent.
4. Chats: real conversation rows, unread state and search/filter controls where supported.
5. Conversation: outgoing/incoming bubbles, timestamps, composition and honest delivery state.
6. Locked message: red locked state; unavailable in live mode until supported.
7. Unlock flow: evidence-driven progress, cancel/failure handling, no simulated success in live mode.
8. Verified message: green confirmation only for actual verified results.
9. Contacts: real relationships, requests, block/report.
10. Calls: clearly labelled unavailable until implemented.
11. Updates: clearly labelled unavailable until implemented.
12. Settings: account, privacy, notifications and preferences.
13. Wallet: demonstration only; no real payment activation.
14. Security Centre: verified facts, not invented scores or guarantees.

## Architecture
- apps/mobile: React Native UI, typed Micro API client, eventual native transport and session storage.
- services/micro: authentication, profiles, contacts, conversations, groups and SQLite state.
- services/heavy: Heavy API and Watcher; payment-linked state and reconciliation research.
- services/client: CLI and engineering test workflows.
- apps/dashboard: local operations/demo interface.
- docs/design: owner reference pack, implementation standard and asset inventory.
- docs/phoenix: recovery status, handover and engineering evidence.

## Delivery gates

| Gate | Acceptance |
|---|---|
| A | Fresh-clone regression, portable test prerequisites, sanitized fixtures |
| B | Authenticated direct-conversation lifecycle and compiled-client acceptance |
| C | Existing screens wired to real account/contact/message state; no mock fallback |
| D | Licensed Android build chain, debug APK and verified native transport/session behavior |
| E | Two independent native instances exchange ordinary messages, with restart/offline/logout tests |
| F | Independent threat model and security review, authenticated keys and verified secure messaging |
| G | Isolated synthetic Stellar test-network workflows, no real funds |
| H | Privacy, accessibility, abuse reporting, release review and controlled beta approval |
| I | Additional platforms and advanced concepts subject to separate review |

## Evidence baseline
Sanitized Wave 003 source published at 41109c5463abb24f5bc0f2dd4880608dd518aa15. Pre-publication Micro regression: 77 checks reported passed; mobile Jest/lint/typecheck reported passed. Earlier integrated baseline: 29 Jest, 9 lifecycle and 5 offline Watcher checks. Fresh-clone verification remains open. A standalone native APK has been demonstrated locally. Current source reproducibility, two-device messaging, production E2EE and live Stellar remain unverified.

## Brand acceptance
Use only the exact owner-approved artwork, not a generated approximation, substitute shield or historical splash capture as a logo. The owner-supplied boards differ in mark, font and palette; preserve the original aurora/lock-in-chat-bubble design and request explicit approval of conflicts. Preserve original image bytes, record SHA-256, identify exact approved crop if used, and compare rendered UI against references. Do not claim pixel-perfect fidelity without measured comparison. Original V1 boards are published; the fourteen individual V2 assets remain local.

See [design brief](../design/DESIGN-READY-BRIEF.md), [implementation standard](../design/IMPLEMENTATION-STANDARD.md) and [Codex handover](../phoenix/CODEX-HANDOVER.md).
