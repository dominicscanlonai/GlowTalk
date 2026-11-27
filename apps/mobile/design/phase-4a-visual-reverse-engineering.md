# Phase 4A Visual Reverse-Engineering Pass

Source of truth: `apps/mobile/design/glowtalk-authoritative-spec.jpg`
Source image size: **1280 × 853 px**

This pass treats the supplied GlowTalk mockup as the authoritative production design specification.
All measurements below are extracted relative to the 1280×853 reference board.

## 1) Board Composition

- Overall board canvas: **1280 × 853**
- Left explainer rail width: **~118 px**
- Top row phone count: **6**
- Bottom row phone count: **8**
- Top row title band height: **~24 px**
- Footer feature strip height: **~77 px**
- Inter-row gap: **~26 px**
- Horizontal phone gutter: **~13–16 px**
- Vertical offset between title labels and phone frame top: **~10 px**

## 2) Device Frame Measurements (reference phone module)

Measured from the board art, using the average phone in the top row:

- Outer phone frame width: **~147 px**
- Outer phone frame height: **~344 px**
- Frame corner radius: **~16 px**
- Frame stroke thickness: **~2 px**
- Inner screen width: **~131 px**
- Inner screen height: **~318 px**
- Inner screen corner radius: **~12 px**
- Top island / notch width: **~43 px**
- Top island / notch height: **~11 px**
- Notch top offset from frame: **~8 px**

## 3) Screen Chrome / Safe Areas

- Screen aspect ratio inside frame: **~131:318 ≈ 0.412**
- Top safe area (status + notch clearance): **~20 px**
- Header block height: **~28 px**
- Bottom tab bar height: **~24 px**
- Bottom inset beneath tab bar: **~6 px**
- Average horizontal screen padding: **~10–12 px**

## 4) Icon / Avatar / Control Sizing

- Top header action icons: **~10–12 px**
- Bottom nav icons: **~10–11 px**
- Avatar diameter in lists: **~18 px**
- Status circles in Updates: **~18–20 px**
- Quick action circles/cards: **~26–28 px**
- Unread badge diameter: **~11 px**
- Settings row chevron size: **~8 px**
- Wallet action pills: **~18–20 px high**
- Shield graphic zone in Security card: **~26–30 px**

## 5) Card / Field / Button Measurements

### Login / Register
- Input width: **~108–110 px**
- Input height: **~22 px**
- Input radius: **~7 px**
- Primary CTA width: **~72–76 px**
- Primary CTA height: **~18 px**
- Primary CTA radius: **~7 px**
- Social auth icon diameter: **~14 px**

### Locked Secure Message
- Red secure card width: **~79 px**
- Red secure card height: **~145 px**
- Card radius: **~10 px**
- Lock icon size: **~17–20 px**
- Red CTA width: **~52 px**
- Red CTA height: **~17 px**

### Wallet
- Wallet balance card width: **~111 px**
- Wallet balance card height: **~85 px**
- Wallet card radius: **~11 px**
- Wallet action row top inset: **~10 px**
- Transaction row height: **~20–22 px**

### Security Center
- Security hero card width: **~112 px**
- Security hero card height: **~65 px**
- Security row height: **~18–19 px**
- Status indicator dot: **~5 px**

## 6) Message Bubble Measurements

- Incoming bubble radius: **~10 px**
- Outgoing bubble radius: **~10 px**
- Bubble vertical padding: **~6 px**
- Bubble horizontal padding: **~8 px**
- Incoming bubble max width: **~67 px**
- Outgoing bubble max width: **~77 px**
- Secure inline red card bubble height: **~28 px**

## 7) Spacing Scale / Rhythm

Observed effective spacing tokens:

- 2 px micro separators
- 4 px micro gaps
- 8 px internal text spacing
- 12 px standard padding
- 16 px section gap
- 20 px card-to-card gap
- 24 px major vertical break
- 32 px editorial spacing

## 8) Typography Hierarchy

Approximate hierarchy in source board:

- Board section labels (`1 Splash Screen`, etc.): **12–13 px**, bold
- App titles (`GlowTalk`, `Chats`, `Wallet`): **18–22 px**, bold
- Form headings (`Welcome Back`, `Create Your GlowTalk Account`): **15–18 px**, bold
- Body labels / list rows: **8–10 px**, medium
- Metadata / timestamps / helper text: **6–8 px**, regular
- Footer feature strip titles: **9–11 px**, medium
- Footer feature strip body: **7–8 px**, regular

## 9) Colour Palette

Primary visual palette extracted from source:

- Background: **#040607**
- Surface: **#0c1014**
- Raised surface: **#12171d**
- Border: **#2a3037**
- Primary text: **#f2f5f7**
- Secondary text: **#cfd7dd**
- Muted text: **#8d969e**
- Glow green: **#66de47**
- Hot green highlight: **#8eff66**
- Deep green: **#13251a**
- Success green: **#6fe552**
- Secure red: **#e84b4f**
- Dark secure red: **#52171a**
- Warning / gold: **#f2bf5b**
- Frame silver: **#aeb7c2**

## 10) Glow / Shadow / Opacity

- Splash glow halo opacity: **~0.36**
- Verified green halo opacity: **~0.32**
- Secure unlock ring opacity: **~0.44**
- Red card glow opacity: **~0.28**
- General card shadow softness: **low to moderate**, blur-like falloff
- Frame highlight strength: **subtle**, not glossy chrome

## 11) Screen-by-Screen Critical Fidelity Notes

- Splash: mountain/night background + centered green lock mark + footer lockup
- Login/Register: tight vertical rhythm, dark rounded inputs, bright green CTA, tiny social row
- Chats: small pills, dense list rows, subtle separators, bright unread badge
- Conversation: compact bubbles, low-height header, green outgoing, red secure strip
- Locked Message: narrow centered red card, generous empty space, red CTA at card bottom
- Unlock: central lock, concentric red rings, horizontal progress, tiny cancel button
- Verified: centered green reveal card, bright green glow, secure reveal copy beneath
- Contacts/Calls/Updates: dense utility layouts, small action clusters, thin bottom tab bar
- Settings: top profile tile + grouped rows, all compact, no oversized cards
- Wallet: tall green balance card with miniature action pills and compressed rows
- Security Center: hero shield card + stacked verification rows with green status text

## 12) Implementation Lock for This Pass

To ensure 95%+ parity during the lockdown pass, the authoritative board image is also preserved as a direct implementation asset. Any regenerated review screenshots should be compared against this exact board spec before approval.
