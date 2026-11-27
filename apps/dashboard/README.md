# GlowTalk Operations Dashboard

Phase 3D Step 9 operator/testing/demo surface.

## Goals

- live status + live data panels only
- local-only admin actions for safe test flows
- no private keys stored in Micro / Heavy / dashboard
- no secure plaintext stored server-side
- no live payment execution by default

## Data sources

- live service status: Micro / Heavy API / Heavy Watcher / dashboard health endpoints
- live metadata: direct read-only inspection of `projects/glowtalk/data/micro.db`
- operator-scoped UX data: authenticated Micro reads through local dashboard-owned CLI session files
- local test actions: allowlisted `services/client/src/index.js` commands only

## Local admin mode

Mutating dashboard actions are enabled only when the dashboard is bound locally and the request originates from loopback.

This protects:

- demo actor bootstrap
- test conversation / secure session / secure message flows
- wallet registration / sync metadata flows
- message actions
- security notification triage actions
- allowlisted regression script runs

## Sensitive material handling

- client session files live under `apps/dashboard/data/sessions/`
- local device keystore lives under `apps/dashboard/data/.dashboard-device-keystore.json`
- dashboard action responses sanitize tokens, secrets, and negotiated session secret material
- `xlm-generate-testnet-wallet` may be used internally to create public test wallets, but secret keys are discarded immediately and never shown in the dashboard

## Search rules

- metadata search is live
- txHash search spans messages, payment intents, and transactions
- secure plaintext is intentionally excluded from dashboard search

## Available action groups

- bootstrap demo actors
- device register / revoke
- conversation create / read / archive / pin / mute
- legacy secure session create
- device-originated secure session establish / rotate
- secure send / local decrypt / wrong-txHash proof
- wallet register / sync / payment intent create
- attachment metadata add / lifecycle transition
- message edit / react / unreact / delete-for-me / delete-for-everyone
- security notification acknowledge / triage
- allowlisted regression script execution
