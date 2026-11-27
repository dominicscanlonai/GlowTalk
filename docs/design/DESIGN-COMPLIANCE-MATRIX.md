# GlowTalk visual engineering baseline v1.0

**Source comparison only; all native rows NOT RUN.** Primary target: Pixel 8 Pro, portrait, dark theme, fixed OS/build, density, font scale, locale and synthetic fixtures. Use a second narrower viewport and enlarged text; no clipped text or overlapping controls. Proposed tolerances below need owner approval before gating: stable anchors within 2 dp, text baseline within 2 dp, interactive targets at least 48 dp, consistent per-role color sampling from approved reference regions. Never compare an entire board directly to a native screenshot. Require a comparable approved crop and record its coordinates, size and masks. For a matched native baseline, report changed-pixel ratio and RGB error; identical pixels are not a substitute for responsive and accessibility checks.

## Reference map

01–02 overview/components; 03 identity (logo source); 04 system overview; 05–06 primary/alternate palette; 07 typography; 08 layout; 09 components; 10 iconography/effects; 11 messaging; 12–13 trust and finance variants; 14 featured master board; 15 consolidated alternative. Board crops are content references, not measured device grids.

## Screen-by-screen gates

| Screen source under `apps/mobile/src/screens/` | Board | Measure against approved crop | Native status |
|---|---|---|---|
| `SplashScreen.tsx` | 11 | Artwork bounds and mark anchor; compare stretch against aspect-preserving reference | Not run |
| `LoginScreen.tsx` | 11 | Title baseline, field heights, footnote and CTA alignment | Not run |
| `RegisterScreen.tsx` | 11 | Field rhythm, validation reserve and keyboard-safe CTA | Not run |
| `ChatsScreen.tsx` | 11 | Avatar bounds, row height, unread count and tab baseline | Not run |
| `ConversationScreen.tsx` | 11 | Bubble widths, timestamp baseline, composer and keyboard inset | Not run |
| `LockedSecureMessageScreen.tsx` | 11 | Red state, icon padding, no protected content exposed in the fixture | Not run |
| `UnlockFlowScreen.tsx` | 11 | Capture deterministic start, progress and failure; check reduced motion | Not run |
| `VerifiedMessageScreen.tsx` | 11 | Icon, label and verified-bubble geometry; fixture only | Not run |
| `ContactsScreen.tsx` | 12–13 | Rows and request actions align; check long names | Not run |
| `CallsScreen.tsx` | 12–13 | Row rhythm, affordance alignment and unavailable state | Not run |
| `UpdatesScreen.tsx` | 12–13 | Card spacing and empty-state alignment | Not run |
| `SettingsScreen.tsx` | 12–13 | Section headers, row dividers and switch affordances | Not run |
| `WalletScreen.tsx` | 12–13 | Card bounds, numeric baseline and synthetic balance label | Not run |
| `SecurityCenterScreen.tsx` | 12–13 | Card spacing and trust indicators; no unsupported live claim | Not run |

## Reusable component gates

Use board 09 for component anatomy, 08 for layout, 10 for icons and effects, and 11–13 for screen context. Record bounding boxes, padding, text alignment and evaluated state. Apply the global tolerances, touch and accessibility gates above.

| Component | Specific check | Native status |
|---|---|---|
| `ActionCard.tsx` | card padding and action target | Not run |
| `BottomTabNavigation.tsx` | tab target size and icon/label baseline | Not run |
| `ChatRow.tsx` | avatar, text baseline and unread badge | Not run |
| `MessageBubble.tsx` | padding, radius, wrapping and timestamp | Not run |
| `PhoneFrame.tsx` | review frame only; exclude from app crop | Not run |
| `ScreenHeader.tsx` | title baseline and inset | Not run |
| `SecureLockedBubble.tsx` | icon spacing and concealed fixture state | Not run |
| `SecureUnlockPanel.tsx` | stage alignment and reduced motion | Not run |
| `SecurityCard.tsx` | heading baseline and truthful state label | Not run |
| `SettingsRow.tsx` | divider, alignment and target size | Not run |
| `StatusBarMock.tsx` | exclude from content comparison only with documented mask | Not run |
| `VerifiedMessageBubble.tsx` | icon-label spacing and fixture label | Not run |
| `WalletCard.tsx` | amount baseline and contrast | Not run |

## Brand and token evidence

- Exact mark crop: board 03, `(143,130,305,274)` in original pixel coordinates (right/bottom exclusive), no resizing or resampling. [Crop](gallery/lock-chat-board03.png) · [Original](reference-v1/03-brand-design-dna.png). This is a crop on its original background, not a new transparent master or a replacement app icon. Source SHA-256 `daadd57df027d55d6c2b7d1660351a59e83eb5d787f59dea64f8c9c9c7b17e27`; crop SHA-256 `932a93c9b161a0940acb543dce880769641198f0e3acadea88d2c91ec00bb898`.
- [Exact token inventory](TOKEN-INVENTORY.md) distinguishes recovered runtime values from review and interface-spec values. [Proposed canonical decisions](CANONICAL-TOKEN-PROPOSAL.md) lists source-level differences and owner gates. Runtime screen differences beyond source inspection are **not measured**.
- [Capture and compare](NATIVE-VISUAL-RUNBOOK.md) records device evidence and evaluates comparable images. Android SDK/build and device readiness remain prerequisites.
