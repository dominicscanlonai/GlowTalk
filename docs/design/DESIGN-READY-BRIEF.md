# GlowTalk Design Ready Brief v1.0

**Owner-supplied visual direction · Design reference, not release evidence**

Secure. Private. Yours.

This brief governs Hermes and Codex UI work. The fifteen supplied design boards are the visual reference collection; all 15 original PNGs are imported. Keep the existing recovered splash artwork, launcher assets and implementation intact until a reviewed reconciliation is complete.

## Design pillars

| Area | Direction |
|---|---|
| Brand | Near-black premium interface, green illuminated lock-in-chat-bubble mark, aurora landscape splash, restrained glow. Some later boards show a shield-G variant; do not replace the existing mark without approval. |
| Colour | Near-black surfaces, layered charcoal cards, vivid green primary actions, green verified state, teal wallet accents, red locked/error state, amber warnings and blue information. |
| Typography | Clear hierarchy, compact readable messaging. Detailed typography board specifies SF Pro 34/40 hero, 28/34 screen title, 20/26 section, 16/24 large body, 14/20 body, 12/16 small, 11/14 caption, 10/12 micro. A later board specifies Inter; reconcile with existing tokens and platform font licensing before changes. |
| Layout | 4-point foundation, 8-point rhythm, responsive safe areas, Pixel 8 Pro reference. Do not hardcode physical pixel dimensions. |
| Components | Primary/secondary/ghost/danger buttons, cards, chips, tabs, inputs, incoming/outgoing/locked/verified bubbles, switches, banners, modals, loading and empty states. |
| Effects | Purposeful green/red/blue/amber glow, rounded outline icons, subtle elevation and gradients. |
| Messaging | Splash, login, register, chats, conversation, locked message, unlock flow, verified message. |
| Trust suite | Contacts, calls, updates, settings, wallet, security centre. Additional finance/identity concepts in alternate boards are future design scope, not required Wave 004 implementation. |

## Reference palette (proposed from detailed colour boards)

- Primary green: #7CFF4F; darker gradient endpoint #58D12F.
- Background: #0A0A0A; surfaces #121212 and #1C1C1E.
- Verification: #4CFF88; alternate board #67E83B.
- Locked/danger: #FF4D4D; alternate #FF3B30.
- Information: #4DA3FF; alternate #3B82F6.
- Warning: #FFC107; alternate #FFB020.
- Wallet: #00E5A8; alternate wallet gradient #56F6C1.

Do not silently choose conflicting values from the boards. Compare against apps/mobile/src/design/tokens.ts and the original splash asset. Record proposed changes and require design approval for identity, typography and token changes. No font binaries should be imported without appropriate licensing.

## Reference collection index

- [01-designer-ready-overview](reference-v1/01-designer-ready-overview.png)
- [02-designer-ready-components](reference-v1/02-designer-ready-components.png)
- [03-brand-design-dna](reference-v1/03-brand-design-dna.png)
- [04-system-overview](reference-v1/04-system-overview.png)
- [05-colour-system](reference-v1/05-colour-system.png)
- [06-colour-system-alternate](reference-v1/06-colour-system-alternate.png)
- [07-typography-system](reference-v1/07-typography-system.png)
- [08-layout-system](reference-v1/08-layout-system.png)
- [09-component-system](reference-v1/09-component-system.png)
- [10-iconography-effects](reference-v1/10-iconography-effects.png)
- [11-messaging-suite](reference-v1/11-messaging-suite.png)
- [12-trust-finance-suite](reference-v1/12-trust-finance-suite.png)
- [13-trust-finance-alternate](reference-v1/13-trust-finance-alternate.png)
- [14-master-reference-board](reference-v1/14-master-reference-board.png)
- [15-consolidated-design-authority](reference-v1/15-consolidated-design-authority.png)

## Agent acceptance

Read this brief, existing preservation policy, asset inventory, and original boards before UI edits. Compare screenshots to references using synthetic data, preserve the approved README styling, and do not redesign the app to resemble WhatsApp. Keep reference boards distinct from actual runtime screenshots. Mock security badges, balances, payment flows, encryption and zero-knowledge claims in the artwork are design concepts, not verified capabilities. No live payments or production E2EE claims. Verify contrast and accessibility independently. Prioritize ordinary messaging and keep future features gated.
