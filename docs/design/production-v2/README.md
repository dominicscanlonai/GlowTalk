# GlowTalk | Production V2

**Secure. Private. Yours.**  
Development checkpoint · 30 November 2026 · Native Android visual preview

> [!IMPORTANT]
> This document records local development progress, not a published production build. Preview identities, security results, transactions and release announcements are synthetic.

## Current position

**14 / 14 screens** have undergone initial native composition and owner review. Wallet V1.3 was rated 6/10; Dashboard V1.1 (formerly Security Center) was rated 5/10. Both are retained as working visual baselines. The active programme is now [Phase 2 functional engineering](../../ROADMAP.md).

The animated aurora splash and adaptive launcher are owner-approved and protected. Chats V1.3 alignment was explicitly approved after adopting the shared TabScreen container. Updates was positively reviewed. Other screens remain subject to precision refinement.

## Native screen register

| ID | Screen | Local checkpoint | Remaining work |
|---|---|---|---|
| 01 | Splash | Approved / locked | Preserve animation and artwork |
| 02 | Login | V1.2 inspected | Apple and fingerprint icons, illumination |
| 03 | Registration | Initial composition inspected | Fine spacing and logo fidelity |
| 04 | Chats | V1.3 alignment approved | Photography, artwork comparison |
| 05 | Conversation | Initial composition inspected | Bubble and composer fidelity |
| 06 | Locked message | V1.1 inspected | Red atmospheric effects |
| 07 | Decrypting | V1.1 sequence demonstrated | Motion and exact reference comparison |
| 08 | Verified message | V1.1 inspected | Footer clearance and illumination |
| 09 | Contacts | V1.1 inspected | Photography and add-button clearance |
| 10 | Calls | V1.1 inspected | Scroll clearance, filter validation |
| 11 | Updates | V1.1 positively reviewed | Full release card scroll and artwork effects |
| 12 | Settings | V1.1 inspected | Scroll, navigation and toggle checks |
| 13 | Wallet | V1.3 reviewed, 6/10 | Artwork blending, illumination and layout; sample data only |
| 14 | Dashboard / Security | V1.1 reviewed, 5/10 | Visual precision and verified data integration |

## Design authority

- Original 15 V1 boards remain published in [reference-v1](../reference-v1/).
- Fourteen V2 individual reference images were staged locally; the agent reported byte-for-byte verification against Downloads originals. The separate overview board remains unlocated.
- Canonical local screen filenames are listed below. V2 binaries and native evidence have not been published or independently checksum-verified through GitHub.
- Preserve approved artwork; do not generate replacements or substitute full-screen mockups for native controls.

| ID | Staged filename |
|---|---|
| 01 | 01-splash.png |
| 02 | 02-login.png |
| 03 | 03-register.png |
| 04 | 04-chats.png |
| 05 | 05-conversation.png |
| 06 | 06-locked-message.png |
| 07 | 07-decrypting.png |
| 08 | 08-verified-message.png |
| 09 | 09-contacts.png |
| 10 | 10-calls.png |
| 11 | 11-updates.png |
| 12 | 12-settings.png |
| 13 | 13-wallet.png |
| 14 | 14-security-center.png |

## Native implementation standard

| Foundation | Standard |
|---|---|
| Brand | Original lock-in-chat-bubble mark, white wordmark, green tagline |
| Accent | #7CFF4F; red locked state #FF4D4D; amber intermediate #FFC107 |
| Layout | Shared TabScreen, real native insets, one system status bar, pinned footer, scrollable content |
| Navigation | Updates, Calls, Contacts, Chats, Settings; Wallet and Security Center via Settings |
| Controls | Native text, vector icons, accessible labels and touch targets |
| Security | Locked → simulated progress → verified sample; no plaintext before verified demonstration |
| Assets | Preserve originals; record dimensions, SHA-256 and approval status |

Generated reference navigation varies between screens; reconcile it globally before changing the working five-tab architecture.

## Build and verification

Local branch: `phoenix/production-v2-visual`. Agent-reported checkpoints: `6e4f928`, `1c0b5a3`, `390b03c`, `4c9b236`, `10eb844`. Later manual edits are not yet synchronized. These hashes are local reports, not verified remote commits.

Earlier Sprint 002 reported TypeScript and ESLint passed, 31 Jest tests across four suites, signed ARM64 preview with embedded Hermes bundle. Do not carry those results forward as a fresh test of subsequent manual changes.

Target: Pixel 8 Pro, 1344 × 2992 physical pixels, density 480; measured window approximately 448 × 997.3 dp. React Native 0.86.0, safe-area-context 5.8.0, Hermes and Fabric. Standalone preview uses empty Micro origin and release dependency fallback.

```bash
cd apps/mobile/android
./gradlew :app:assemblePreview \
  -PreactNativeArchitectures=arm64-v8a \
  -x :react-native-safe-area-context:lintVitalAnalyzeRelease \
  -x :app:lintVitalAnalyzePreview \
  -x :app:lintVitalReportPreview \
  -x :app:lintVitalPreview \
  --console=plain
```

The lint exclusions are a temporary Catalina preview workaround. Full Android lint remains outstanding.

## Next milestones

1. Preserve the completed initial visual baseline; proceed with functional engineering before final visual refinement.
2. Stage 2: compare every screen against canonical artwork; refine typography, icons, profile imagery, gradients, illumination, scrolling and navigation.
3. Stage 3: run full regression, native cold starts, keyboard and accessibility checks; verify APK signature and checksum; obtain owner sign-off.
4. Audit and publish local source and approved assets via a reviewed branch. Never force-push or include credentials, keys, recovered databases, private screenshots or unrelated downloads.
5. Separately validate authorized ordinary messaging, production E2EE and test-network reconciliation. No live financial activation or security certification is implied.

See [product scope](../../product/PRODUCT-SCOPE.md) and [implementation standard](../IMPLEMENTATION-STANDARD.md).
