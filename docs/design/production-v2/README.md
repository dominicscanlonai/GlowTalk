# Production visual engineering V2 — 30 November 2026

## Status and authority

The owner approved the working local animated aurora splash and adaptive launcher icon. Preserve those implementations byte-for-byte where practical. A standalone ARM64 preview (com.glowtalkmobile.preview) was built and installed on a Pixel 8 Pro; after aligning the non-debuggable preview dependency fallback to release, the immediate Fabric safe-area startup crash no longer reproduced in the reported test, and a sustained process check succeeded. The owner subsequently confirmed animation and launcher appearance. These are local session observations, not a published reproducible build or complete native acceptance.

The V2 overview and individual concepts now cover all fourteen screens. The PNGs are reported downloaded locally; their import, exact identity, dimensions, checksums and canonical selection are pending. Do not claim the gallery is published until verified. Original v1 boards remain intact and govern technical tokens; V2 screen compositions govern the intended visual direction once reconciled and imported.

## Screen inventory and proposed import names

| ID | Screen | Proposed local source filename |
|---|---|---|
| 01 | Splash | GlowTalk Aurora Secure Splash.png |
| 02 | Login | GlowTalk Secure Login Screen.png |
| 03 | Registration | GlowTalk Secure Account Registration.png |
| 04 | Chats | GlowTalk Chats in Neon Aurora.png |
| 05 | Conversation | GlowTalk Chat_ Encrypted File Transfer.png |
| 06 | Locked message | GlowTalk Secure Message Lock Screen.png |
| 07 | Decrypting | GlowTalk Secure Decryption Screen.png |
| 08 | Verified message | GlowTalk Verified Secure Message.png |
| 09 | Contacts | GlowTalk Secure Contacts Dashboard.png |
| 10 | Calls | GlowTalk Encrypted Calls Dashboard.png |
| 11 | Updates | GlowTalk Updates_ Secure Release Feed.png |
| 12 | Settings | GlowTalk Neon Security Settings.png |
| 13 | Wallet | GlowTalk Wallet_ Neon Stellar Finance.png |
| 14 | Security Center | GlowTalk Neon Security Dashboard.png |

All mappings provisional until visually inspected. Archive alternate chats, wallet, dashboard, groups and profile concepts separately; exclude personal data and reject off-brand purple/cyan decryption variants. The existing native splash takes precedence over new splash concepts.

## Import and lock

Under this directory create overview/, screens/, branding/, alternatives/, extended-scope/ and implementation-evidence/. Copy original bytes; record stable numbered paths, original names, dimensions, SHA256 and approval/implementation status in MANIFEST.json and SHA256SUMS.txt. Add DESIGN-LOCK.md, IMPLEMENTATION-MATRIX.md and VISUAL-REGRESSION-PLAN.md. Publish only reviewed assets; do not include private identifiers, real accounts, unrelated downloads, recovered data or keys. Do not add broken gallery links before images exist.

## Initial Codex build

1. Preserve local uncommitted changes and working APK with checksum; create a dedicated working branch. Do not reset the recovery workspace or force-push.
2. Inspect the original design boards, reconcile competing tokens, fonts and navigation explicitly. Original chat-lock mark, primary #7CFF4F, background #0A0A0A, 4-point grid, 8-point rhythm, consistent 24-unit outline icons. Use licensed Android-compatible typography.
3. Correct shared full-height native shell: real window insets, one system status bar, anchored bottom tabs, scrollable content, keyboard-aware composer, responsive logical dimensions, consistent typography and touch targets. No screenshot-based zoom or full-screen image substitutes.
4. Preserve five tabs: Updates, Calls, Contacts, Chats, Settings. Groups via messaging/contacts; Wallet and Security Center via Settings. Additional tabs in generated concepts are not approved scope changes.
5. Implement authentication, chats/conversation, three secure-message states, contacts/calls/updates, settings/wallet/security. Keep approved splash and launcher unchanged.
6. Preserve RN 0.86.0, safe-area-context 5.8.0, Fabric and Hermes engine, standalone preview with empty Micro origin, release dependency fallback. Catalina Java AWT lint failure requires temporary preview-only lint exclusions; full lint remains outstanding.
7. Run TypeScript, ESLint, Jest, native build, bundle/signature/checksum verification, cold starts, stability, screenshots for all screens, keyboard/insets, enlarged fonts and narrow viewport. Compare measured native renderings to canonical art and seek owner approval.
8. Keep synthetic preview separate from live integration. Do not claim production E2EE, post-quantum algorithms, authenticated decryption, identity verification or Stellar settlement without actual evidence. Ordinary messaging remains independent of payment. No real funds or recovered production databases.

Codex sign-in is reported complete; local workspace access, implementation and new remote source commits are not yet independently verified. Public repository documentation only is being synchronized at this checkpoint.
