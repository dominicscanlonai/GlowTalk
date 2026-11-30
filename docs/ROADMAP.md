# GlowTalk | Functional engineering roadmap

**Active programme: Phase 2 · 30 November 2026**

GlowTalk is a communications platform under development, not a design-only project. Ordinary communication does not require payment. The local Android composition baseline has been reviewed across fourteen screens; the next objective is working application behaviour, persistent state and verified service integration.

## Delivery programme

| Sprint | Scope | Acceptance gate |
|---|---|---|
| 000 | Preserve local source, APK and artwork; inventory every control and API | Recoverable checkpoint and evidence-backed registry |
| 001 | Typed navigation, nested routes, back behaviour, active tabs, modals | Every destination reachable or explicitly gated |
| 002 | Settings and persistent preferences | Restart persistence, real storage measurements, localisation, privacy enforcement where supported |
| 003 | Authentication and account lifecycle | Isolated registration, login, refresh, logout and recovery tests |
| 004 | Contacts and ordinary messaging | Requests, blocking, history, drafts, delivery, two independent native clients |
| 005 | Groups and secure messaging | Membership enforcement, key lifecycle, failure and tamper tests; independent security review |
| 006 | Calls and notifications | Permission-aware signalling, media and notification delivery in test environment |
| 007 | Updates and dashboard | Actual service health, counters, activity and trusted release metadata |
| 008 | Wallet interface | Navigable disconnected preview, synthetic records only |
| 009 | Hardening | Accessibility, offline behaviour, authorisation, reproducibility, privacy and performance |
| 010 | Visual precision | Owner review against original artwork, without breaking functionality |

## Settings scope

Profile editing; account lifecycle; security and encryption; privacy and blocked contacts; notifications and quiet hours; appearance and accessibility; language resources and RTL; storage and data management; linked devices; updates and version history; about, licences, policies and redacted diagnostics.

Language selection must change translated content and persist. Storage usage must be measured rather than invented. Cache deletion must preserve credentials, keys, messages and unrelated files. Server-enforced privacy controls require actual server enforcement.

## Application scope

- Authentication: registration, sign-in, verification, recovery, session lifecycle and logout.
- Chats: filters, search, conversation lifecycle, read state, drafts, archive, mute and pin.
- Conversations: ordinary send/receive, history, attachments, replies, reactions, timestamps and permission-aware actions.
- Contacts: discovery, requests, acceptance, rejection, removal, blocking and reporting.
- Groups: creation, invitations, roles, membership, group conversations and secure-session lifecycle.
- Calls: history, voice/video, permissions, call controls and failure states.
- Security: authenticated peer identity, device keys, verification, session revocation and honest error states.
- Updates: release, security and activity feeds with detail pages.
- Dashboard: meaningful counters, quick actions, recent activity and verified service availability.
- Wallet: disconnected visual research only; no live transactions.

## Acceptance contract

Every control needs a defined action, route, data source, validation, permissions, persistence where appropriate, error states, accessibility and regression coverage. Missing dependencies remain explicitly gated. Local preferences are distinct from server-enforced policy; demonstration state is distinct from live state.

Codex has been given the Phase 2 implementation directive; initial assignment is Sprints 000–002. Completion is not yet reported. Preserve the working five-tab navigation until the owner approves a unified alternative.

See [project status](STATUS.md), [architecture](ARCHITECTURE.md), [product scope](product/PRODUCT-SCOPE.md) and [agent instructions](../AGENTS.md).
