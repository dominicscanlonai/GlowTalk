# GlowTalk engineering instructions

## Active programme: Phase 2 functional engineering

Start with [roadmap](docs/ROADMAP.md), [status](docs/STATUS.md), [architecture](docs/ARCHITECTURE.md) and [product scope](docs/product/PRODUCT-SCOPE.md). The current assignment is preservation, control inventory, typed navigation and persistent Settings (Sprints 000–002), followed by the remaining roadmap. Do not restart recovery or replace working local source with older public source.

- Inspect current working tree, branches, untracked files and existing APIs before changes. Preserve recoverable local checkpoints; never discard manual changes.
- Maintain stable feature IDs, route registry, API capability matrix, test evidence and explicit blockers.
- Every control must work or expose a genuine unavailable dependency. Do not fabricate backend responses, security status, release metadata or storage measurements.
- Separate local preferences from server-enforced privacy; separate credentials, keys, messages and cache. Cache clearance must preserve account and message data.
- Preserve authenticated boundaries, block enforcement, accessibility, offline and failure states. Two independent native clients exchanging ordinary messages remains a required acceptance gate.
- Keep demo and live modes separate. Production E2EE is unverified; financial operation stays disconnected and synthetic.
- Run relevant TypeScript, lint, Jest, backend regression and native tests. Record exact results; do not carry historical results forward as new tests.
- Preserve existing five-tab navigation until owner approval of a unified alternative. Preserve Catalina-compatible preview build; temporary lint exclusions are not full lint acceptance.
- Public repository: exclude credentials, personal data, databases, keys, keystores, private logs and recovery archives. No force push, unaudited publication, production deployment or live payment activation.

## Visual preservation

The fourteen locally reviewed primary screens are the visual baseline. Preserve approved animated splash, adaptive launcher, Chats alignment and existing artwork. Wallet and Dashboard require later visual refinement. New secondary screens inherit existing components and design tokens; do not substitute screenshots for native controls or invent replacement branding.

Before UI changes consult [Production V2 baseline](docs/design/production-v2/README.md), [implementation standard](docs/design/IMPLEMENTATION-STANDARD.md), [visual fidelity SOP](docs/design/VISUAL-FIDELITY-SOP.md) and [original reference boards](docs/design/reference-v1/). Preserve original bytes and distinguish reference art from actual native evidence.

## Publication

Use logical local commits and reviewed branches. Keep current engineering status and documentation updated. The public repository is behind local native development; do not treat documentation changes as source synchronization.
