# GlowTalk Authoritative Interface Specification

Source of truth: attached GlowTalk board image only.
Status: authoritative reverse-engineered interface spec.
Scope: specification and tokens only. No runtime, backend, dashboard, crypto, or payment implementation changes.

## 1. Board-level layout

### Canvas
- Authoritative board size: **1536 × 1024 px**
- Attached reference in chat was a scaled JPEG preview; measurements below are normalized back to the 1536 × 1024 board.
- Orientation: landscape
- Theme: dark secure messaging product board

### Safe margins
- Outer left margin: **20 px**
- Outer right margin: **24 px**
- Outer top margin: **18 px**
- Outer bottom margin: **14 px**
- Practical content-safe zone: **x 20–1512, y 18–1010**

### Major board regions
- Left branding column: **x 0–185 px**, width **185 px**
- Top row bounds: **y 42–448 px**, height **406 px**
- Bottom row bounds: **y 516–920 px**, height **404 px**
- Footer feature strip: **x 168–1388 px, y 936–1004 px**, size **1220 × 68 px**

### Phone frame grid
- Top row phone count: **6**
- Bottom row phone count: **8**
- Standard outer phone frame width: **176 px**
- Standard outer phone frame height: **400 px**
- Standard inner live-screen width: **160 px**
- Standard inner live-screen height: **384 px**
- Standard horizontal gap between top-row phones: **18 px**
- Standard horizontal gap between bottom-row phones: **16 px**
- Inner screen inset inside frame: **8 px**
- Frame border visual weight: **2 px**
- Phone corner radius: **24 px**
- Inner screen radius: **20 px**

### Notch
- Width: **50 px**
- Height: **12 px**
- Radius: **6 px**
- Top offset from inner screen edge: **8 px**

### Screen labels and numbering
- Number badge size: **18 × 18 px**
- Number badge baseline x-offset from each title start: **0 px**
- Number badge y-position top row: **18 px** above frame top
- Number badge y-position bottom row: **18 px** above frame top
- Screen title start x-offset from badge right edge: **8 px**
- Screen title label baseline: **14 px** below badge top edge
- Title area block height: **20 px**

### Approximate frame placements
#### Top row
1. Splash Screen: **x 165, y 48**
2. Login Screen: **x 365, y 48**
3. Register Screen: **x 560, y 48**
4. Chats List: **x 755, y 48**
5. Active Conversation: **x 950, y 48**
6. Locked Secure Message: **x 1145, y 48**

#### Bottom row
7. Unlock Animation: **x 14, y 520**
8. Unlocked Verified Message: **x 192, y 520**
9. Contacts Screen: **x 370, y 520**
10. Calls Screen: **x 548, y 520**
11. Updates Screen: **x 726, y 520**
12. Settings Screen: **x 904, y 520**
13. Wallet Screen: **x 1082, y 520**
14. Security Center: **x 1260, y 520**

### Left branding column
- Column width: **185 px**
- Logo lockup top inset: **34 px**
- GlowTalk wordmark size block: **120 × 64 px**
- Tagline block width: **132 px**
- Feature bullets vertical region: **y 248–548 px**
- Mockup descriptor block: **y 600–662 px**

### Footer feature strip
- Container size: **1220 × 68 px**
- Radius: **14 px**
- Internal horizontal padding: **24 px**
- Internal vertical padding: **12 px**
- Six feature cells, average width: **190–196 px**
- Icon circle size: **22 px**
- Heading-to-description gap: **2 px**

## 2. Colour system

All colors are visually sampled/approximated from the board.

```ts
export const colors = {
  boardBackground: '#040707',
  appBackgroundTop: '#091011',
  appBackgroundBottom: '#050809',
  panelDark: '#0C1214',
  panelDarker: '#090D0F',
  cardDark: '#12181B',
  cardBorder: '#1F2A2D',

  glowGreen: '#5EE05A',
  activeGreen: '#49C94D',
  buttonGreen: '#62D84F',
  textGreen: '#7BE36D',
  mutedGreen: '#2D6E38',
  successGlow: '#8CFF78',

  dangerRed: '#F13A43',
  secureRed: '#C92C37',
  lockedRed: '#A41E2C',
  unlockRed: '#FF5757',
  redGlow: '#FF5A62',
  redBorder: '#7A1D24',

  textPrimary: '#F2F6F2',
  textSecondary: '#C6CECA',
  textMuted: '#8E9794',
  textDisabled: '#67706D',
  textInverse: '#08100B',

  softBorder: '#253033',
  phoneFrameBorder: '#D5DBD8',
  greenGlowStrong: 'rgba(94, 224, 90, 0.48)',
  greenGlowSoft: 'rgba(94, 224, 90, 0.20)',
  redGlowStrong: 'rgba(241, 58, 67, 0.46)',
  redGlowSoft: 'rgba(241, 58, 67, 0.18)',
}
```

### Usage meaning
- **Green** = verified, secure, success, active, enabled, money/identity confirmed
- **Red** = locked, encrypted, decrypt path, fee gating, warning, progress toward unlock
- **Blue-black / charcoal** = privacy, premium depth, secure product identity

## 3. Typography system

Font family assumption from board appearance: **system sans-serif** with iOS-like weight/rendering.

### Type tokens
| Token | Size | Line Height | Weight | Color |
|---|---:|---:|---:|---|
| titleLarge | 28 px | 32 px | 700 | textPrimary |
| titleMedium | 18 px | 22 px | 600 | textPrimary |
| titleSmall | 14 px | 18 px | 600 | textPrimary |
| body | 13 px | 18 px | 400 | textPrimary |
| bodySmall | 11 px | 14 px | 400 | textSecondary |
| caption | 10 px | 12 px | 500 | textMuted |
| micro | 8 px | 10 px | 500 | textMuted |
| numericLarge | 22 px | 24 px | 700 | textPrimary |

### Measured application of type
- Brand title “GlowTalk”: **28 px / 700**
- Brand tagline: **12 px / 400**
- Screen titles above phones: **14 px / 600**
- Form field labels: **9 px / 500**
- Input text: **11 px / 400**
- Chat/contact names: **10–11 px / 600**
- Message text: **10 px / 400**
- Timestamps: **7–8 px / 500**
- Wallet balance: **22 px / 700**
- Card headings: **12 px / 600**
- Bottom nav labels: **8 px / 500**
- Footer headings: **10 px / 600**
- Footer descriptions: **8 px / 400**

## 4. Radius system

- phoneFrameRadius: **24 px**
- screenRadius: **20 px**
- inputRadius: **11 px**
- buttonRadius: **11 px**
- messageBubbleRadius: **12 px**
- secureCardRadius: **16 px**
- walletCardRadius: **16 px**
- settingsRowRadius: **12 px**
- footerStripRadius: **14 px**
- avatarRadius: **16 px**
- statusPillRadius: **10 px**
- micButtonRadius: **16 px**

## 5. Shadow and glow system

### Reusable shadow/glow tokens
| Token | Color | Opacity | Blur | Spread/Elevation | React Native approximation |
|---|---|---:|---:|---:|---|
| phoneOuterShadow | #000000 | 0.45 | 18 px | 0 / 10 | shadowColor '#000', shadowOpacity 0.45, shadowRadius 18, elevation 10 |
| greenGlowSoft | #5EE05A | 0.20 | 14 px | 0 / 0 | shadowColor glowGreen, shadowOpacity 0.2, shadowRadius 14 |
| greenGlowStrong | #5EE05A | 0.48 | 24 px | 0 / 0 | shadowColor glowGreen, shadowOpacity 0.48, shadowRadius 24 |
| redGlowSoft | #F13A43 | 0.18 | 16 px | 0 / 0 | shadowColor dangerRed, shadowOpacity 0.18, shadowRadius 16 |
| redGlowStrong | #F13A43 | 0.46 | 28 px | 0 / 0 | shadowColor dangerRed, shadowOpacity 0.46, shadowRadius 28 |
| cardDepth | #000000 | 0.28 | 10 px | 0 / 4 | shadowColor '#000', shadowOpacity 0.28, shadowRadius 10, elevation 4 |
| footerGlow | #5EE05A | 0.10 | 10 px | 0 / 0 | shadowColor glowGreen, shadowOpacity 0.1, shadowRadius 10 |
| verifiedPulseGlow | #8CFF78 | 0.42 | 26 px | 0 / 0 | animated shadowRadius 26 |
| unlockRingGlow | #FF5757 | 0.50 | 32 px | 0 / 0 | animated shadowRadius 32 |

## 6. Component dimensions

### PhoneFrame
- outer width: **176 px**
- outer height: **400 px**
- border: **2 px**
- radius: **24 px**
- background: **boardBackground**
- inner padding: **8 px**

### StatusBar
- height: **20 px**
- clock size: **8 px**
- icon size: **8 px**
- horizontal padding: **10 px**

### Notch
- width: **50 px**
- height: **12 px**
- radius: **6 px**
- top offset: **8 px**

### BottomTabNavigation
- height: **42 px**
- item width: **31–32 px** across five items
- icon size: **14 px**
- label size: **8 px**
- active colour: **glowGreen**
- inactive colour: **textMuted**
- vertical alignment: icon top, label beneath with **3 px** gap

### InputBar
- height: **24 px**
- radius: **12 px**
- icon size: **10 px**
- mic button size: **20 px**
- attachment button size: **12 px**
- horizontal padding: **8 px**

### MessageBubble
- max width: **104 px**
- padding: **7 px horizontal / 6 px vertical**
- border radius: **12 px**
- left bubble colour: **#1A2024**
- right bubble colour: **#2C7B36**
- timestamp size: **7 px**
- delivery mark size: **7 px**

### SecureLockedBubble
- width: **112 px**
- height: **40 px**
- border colour: **redBorder**
- red glow: **redGlowSoft**
- lock icon size: **10 px**
- title size: **9 px**
- subtitle size: **7 px**
- fee text size: **7 px**
- button height: **18 px**

### SecureUnlockPanel
- layout: vertically centered single-column focus state
- outer ring diameter: **116 px**
- middle ring diameter: **84 px**
- inner ring diameter: **52 px**
- lock icon size: **20 px**
- progress dot size: **5 px**
- cancel button: **68 × 22 px**

### VerifiedMessageBubble
- card width: **112 px**
- card height: **88 px**
- border: **1.5 px glowGreen**
- glow: **greenGlowStrong**
- shield size: **16 px**
- verified text placement: centered beneath shield, with body copy and amount beneath

### WalletCard
- width: **132 px**
- height: **78 px**
- gradient: top **#1F6E30**, bottom **#0F3119**
- balance typography: **numericLarge**
- action button size: **22 × 22 px** circular icons
- transaction row height: **22 px**

### SecurityCenterCard
- shield icon size: **28 px**
- hero glow radius: **24 px**
- row height: **22 px**
- status pill size: **34 × 14 px**

## 7. Screen-by-screen specification

## 7.1 Splash Screen
- Purpose: brand-first secure product entry.
- Root layout: full-screen dark gradient with centered hero lock/chat mark and bottom status line.
- Key components:
  - top notch/status area
  - centered emblem with soft green aura
  - GlowTalk wordmark
  - tagline
  - bottom microcopy
- Visual hierarchy:
  1. Green glowing emblem
  2. GlowTalk title
  3. Tagline
  4. Powered-by line
- Spacing:
  - top safe inset to emblem: **72 px**
  - emblem to wordmark: **18 px**
  - wordmark to tagline: **6 px**
  - bottom copy from lower edge: **22 px**
- Important colours: appBackgroundTop/appBackgroundBottom, glowGreen, textPrimary, textMuted.
- Interactive states: static loading/splash only.
- Data placeholders: none.
- RN notes: use centered flex column with radial glow simulated by layered views.

## 7.2 Login Screen
- Purpose: existing-user auth entry.
- Root layout: stacked content with title, subtitle, two inputs, primary CTA, divider, social buttons, registration prompt.
- Key components:
  - title block
  - email input
  - password input with “Forgot?” action
  - Login button
  - social row
  - bottom text link
- Visual hierarchy:
  1. Welcome Back
  2. Inputs
  3. Green CTA
  4. Alternate sign-in
- Spacing:
  - top header inset: **42 px**
  - label-to-input gap: **4 px**
  - input vertical gap: **10 px**
  - CTA top margin: **14 px**
- Important colours: panelDark, cardDark, buttonGreen, textPrimary, textMuted.
- Interactive states: normal, focused, disabled, social hover/press analogue.
- Data placeholders: `you@example.com`, obscured password.
- RN notes: custom dark input component; avoid default Material fields.

## 7.3 Register Screen
- Purpose: create account.
- Root layout: extended auth form with five fields and green CTA.
- Key components:
  - title/subtitle
  - full form stack
  - terms checkbox row
  - create account button
  - bottom login link
- Visual hierarchy: title → fields → legal consent → CTA.
- Spacing:
  - top header inset: **34 px**
  - stacked field gap: **8 px**
  - checkbox to CTA: **10 px**
- Important colours: same auth palette, with active checkbox in glowGreen.
- Interactive states: empty, active input, checkbox checked, submit ready.
- Data placeholders: Name, OpenClaw, email, password, confirm password.
- RN notes: preserve compact dense form proportions from board.

## 7.4 Chats List
- Purpose: primary inbox.
- Root layout: title header, segmented tabs, search icon, list rows, bottom nav.
- Key components:
  - “Chats” header
  - segmented filter pills: All / Unread / Groups / Secure
  - chat rows with avatar, name, preview, time, badges
  - bottom navigation
- Visual hierarchy: title → filters → chat list → nav.
- Spacing:
  - header top inset: **34 px**
  - filter row top margin: **10 px**
  - row height: **42 px**
  - list side padding: **10 px**
- Important colours: panelDark, cardDark, glowGreen for active filter, textPrimary.
- Interactive states: selected filter, unread badge, secure row emphasis.
- Data placeholders: Alice Johnson, Dev Team, etc.
- RN notes: list rows need custom avatars and metadata alignment; not stock chat UI.

## 7.5 Active Conversation
- Purpose: normal chat thread with embedded secure message card.
- Root layout: top app bar, scrollable bubble list, secure locked inline card, bottom composer.
- Key components:
  - header with avatar/name/status/actions
  - left and right bubbles
  - secure locked bubble
  - input composer with mic action
- Visual hierarchy: current thread → secure card contrast → composer.
- Spacing:
  - app bar height: **34 px**
  - bubble vertical gap: **8 px**
  - secure card top/bottom margin: **8 px**
  - composer bottom inset: **8 px**
- Important colours: left bubble dark neutral, right bubble green-tint, secure card red accent.
- Interactive states: message sent, secure card tappable, input idle.
- Data placeholders: casual conversation plus secure launch info.
- RN notes: secure card is an inline special bubble, not modal.

## 7.6 Locked Secure Message
- Purpose: focused locked-card state before payment/decrypt.
- Root layout: same conversation shell but centered red secure card as dominant object.
- Key components:
  - red secure card
  - large lock icon
  - title/subtitle
  - fee amount `0.0001 XLM`
  - Decrypt button
- Visual hierarchy: lock → title → explanation → fee → CTA.
- Spacing:
  - card width: **118 px**
  - card height: **188 px**
  - internal vertical padding: **16 px**
- Important colours: secureRed, lockedRed, unlockRed, textPrimary.
- Interactive states: locked idle, button pressed.
- Data placeholders: Bob Smith / online.
- RN notes: centered card should retain pronounced red vignette glow.

## 7.7 Unlock Animation
- Purpose: payment verification + decrypt progress.
- Root layout: full-screen red focus mode over dark background.
- Key components:
  - concentric animated rings
  - centered lock icon
  - decrypting message
  - amount line
  - payment verification progress rail/dots
  - cancel button
- Visual hierarchy: animated rings → decrypting text → amount → progress → cancel.
- Spacing:
  - ring cluster vertical center: **y ~152 px within phone**
  - amount below title: **8 px**
  - progress rail below amount: **18 px**
- Important colours: dangerRed, unlockRed, redGlowStrong, textPrimary.
- Interactive states: decrypting / verifying / cancellable.
- Data placeholders: `Decrypting Secure Message`, `0.0001 XLM`.
- RN notes: animate opacity/scale rings; avoid spinner defaults.

## 7.8 Unlocked Verified Message
- Purpose: successful verification and revealed secure content.
- Root layout: conversation shell with centered verified card and revealed message beneath.
- Key components:
  - verified green card
  - shield icon
  - “Verified” label
  - secure message unlocked note
  - transaction amount
  - revealed message bubble
- Visual hierarchy: verified card → revealed message content.
- Spacing:
  - verified card top inset from header: **54 px**
  - card to revealed bubble: **12 px**
- Important colours: glowGreen, successGlow, cardDark, textPrimary.
- Interactive states: success flash, settled verified state.
- Data placeholders: secure launch info.
- RN notes: green glow should feel premium, not neon toy-like.

## 7.9 Contacts Screen
- Purpose: browse people and groups.
- Root layout: title, category chips/icons, favorites section, groups section, bottom nav.
- Key components:
  - contacts header
  - quick category icons
  - contact rows with avatars
  - grouped lists
- Visual hierarchy: header → category shortcuts → favorites → groups.
- Spacing:
  - top inset: **34 px**
  - category row height: **40 px**
  - contact row height: **30 px**
- Important colours: panelDark, glowGreen accents, textPrimary/textSecondary.
- Interactive states: selected category, active nav tab.
- Data placeholders: Alice Johnson, Bob Smith, Dev Team, Family Group.
- RN notes: category shortcuts are icon-forward pills, not tabs.

## 7.10 Calls Screen
- Purpose: call history and call actions.
- Root layout: title, large quick action icons, recent call list, bottom nav.
- Key components:
  - calls header
  - top quick actions: new call / team call / link
  - recent calls rows
  - nav
- Visual hierarchy: action row → recent history.
- Spacing:
  - quick action row top margin: **12 px**
  - recent heading top margin: **14 px**
  - row height: **30 px**
- Important colours: glowGreen icons, muted separators, textPrimary.
- Interactive states: missed/incoming/outgoing visual variants.
- Data placeholders: call names and dates.
- RN notes: keep icons circular and roomy; list remains compact.

## 7.11 Updates Screen
- Purpose: status and channels.
- Root layout: title, horizontal avatar stories, channel list, floating compose action, nav.
- Key components:
  - updates header
  - status ring avatars
  - channels list
  - floating add button
- Visual hierarchy: stories/status row → channels.
- Spacing:
  - story row top margin: **10 px**
  - story bubble size: **26 px**
  - channel row height: **28 px**
- Important colours: active green story ring, panelDark, textMuted.
- Interactive states: unread channel, viewed story, floating action.
- Data placeholders: GlowTalk News, Crypto Updates, Dev Announcements.
- RN notes: use horizontal list for stories; keep dark separation subtle.

## 7.12 Settings Screen
- Purpose: profile and configuration hub.
- Root layout: profile card, grouped row list, nav.
- Key components:
  - avatar/profile header row
  - setting rows with leading icons and chevrons
  - small trailing value badges on some rows
- Visual hierarchy: profile header → grouped settings.
- Spacing:
  - top inset: **30 px**
  - profile card height: **48 px**
  - row height: **30 px**
- Important colours: cardDark, panelDark, textPrimary, textSecondary.
- Interactive states: row pressed, selected language, notification state.
- Data placeholders: account, privacy & security, wallet, linked devices, notifications, appearance, language.
- RN notes: grouped rows should look custom and dense, not OS defaults.

## 7.13 Wallet Screen
- Purpose: custody and activity overview.
- Root layout: large wallet card, action row, recent transactions, nav.
- Key components:
  - wallet header
  - balance card
  - send / receive / history action icons
  - transaction list with amounts and descriptors
- Visual hierarchy: balance → actions → recent transactions.
- Spacing:
  - card top inset: **36 px**
  - action row top margin: **10 px**
  - transaction row height: **24 px**
- Important colours: green gradient wallet card, textPrimary, textMuted, secure green amounts.
- Interactive states: neutral, selected transaction.
- Data placeholders: `1,248.94 XLM`, secure send, secure unlock, receive.
- RN notes: card is a hero object; preserve depth and smooth gradient.

## 7.14 Security Center
- Purpose: trust posture dashboard.
- Root layout: hero shield card, stacked audit rows, nav.
- Key components:
  - security center header
  - hero shield emblem with glow
  - confirmation line
  - audit rows with pills/status labels
- Visual hierarchy: shield hero → “All Secure” → audit checklist.
- Spacing:
  - top inset: **34 px**
  - hero card height: **108 px**
  - row height: **24 px**
- Important colours: glowGreen, mutedGreen, textPrimary, softBorder.
- Interactive states: verified/active/healthy pills.
- Data placeholders: device verification, secure session, payment binding, key management, advanced security.
- RN notes: this screen must feel like a trust dashboard, not a settings clone.

## 8. Interaction states

### Normal message
- Standard left/right bubbles
- Timestamp aligned to lower trailing edge
- Delivery state rendered as tiny check/double-check on outbound messages
- No bubble outline unless selected

### Secure locked message
- Red border and red inner glow
- Lock icon at top of card
- Title: `Secure Message`
- Subtitle: `Tap to decrypt`
- Encrypted/withheld state persists until paid/unlocked

### Decrypting state
- Full-screen red focus mode
- Concentric rings animate outward/inward
- Amount displayed: `0.0001 XLM`
- Payment verification text and progress indicators below
- Cancel affordance at bottom

### Verified state
- Green flash / shield-first success card
- `Verified` emphasized
- `Secure message unlocked` secondary confirmation
- `Transaction verified` implied through green state and amount line
- Returns to dark GlowTalk conversation styling underneath

### Wallet state
- Balance visible at top hero card
- Transaction rows below
- Include secure send/unlock fee rows with positive/negative monetary styles

## 9. Runtime implementation guidance

- Do **not** render the full board image inside the app.
- Recreate the interface with native React Native layout primitives.
- Preserve all **14 screens** from this spec.
- Use a temporary `GlowTalkBoard` reference component only as a development calibration aid until broken into reusable screens.
- Future split path:
  - `src/components/`
  - `src/screens/`
  - `src/navigation/`
  - `src/theme/`
- Theme layer should map directly to `glowtalk-interface-tokens.ts`.
- Avoid WhatsApp or Material defaults; every major surface here is denser, darker, and more glow-driven.

## 10. Pixel validation plan (Pixel 8 Pro)

When the Pixel arrives:
1. Install the APK.
2. Capture screenshots of all 14 screens.
3. Normalize screenshots to design-frame bounds.
4. Compare each screen against the authoritative board.
5. Produce a per-screen deviation table with:
   - layout %
   - colour %
   - typography %
   - spacing %
   - component fidelity %
   - final fidelity score

### Suggested scoring rubric
- Layout: 30%
- Colour: 20%
- Typography: 15%
- Spacing: 15%
- Component fidelity: 20%

### Pass thresholds
- 95–100: near-authoritative
- 90–94: acceptable, polish pass needed
- 80–89: visible mismatch, revise
- <80: reject as non-faithful

## 11. Unresolved design ambiguities

These are visually ambiguous in the board and should stay locked until a higher-resolution source or designer confirmation appears:
- Exact font family beyond “system sans-serif” look
- Exact hex values of gradients and glows
- Exact icon family source for nav/actions
- Exact notch inset and status icon spacing at native scale
- Exact conversation bubble padding in the active conversation screen
- Exact segmented control border treatment on Chats List
- Exact animation timing curve for unlock rings and verified pulse

## 12. Deliverable summary

- File created: `apps/mobile/design/glowtalk-interface-technical-spec.md`
- Companion token file: `apps/mobile/design/glowtalk-interface-tokens.ts`
- Includes board measurements, token system, 14-screen specs, component specs, implementation guidance, and Pixel validation plan.
