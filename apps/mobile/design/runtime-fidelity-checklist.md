# Runtime Fidelity Checklist

Source of truth: `apps/mobile/design/glowtalk-authoritative-spec.jpg`
Reference board size: `1280 × 853`
Implementation mode: native React Native component reconstruction of the full board composition.

## Shared board measurements
- Left explainer rail: `~118 px`
- Top-row phone shell: `147 × 344 px`
- Inner screen: `131 × 318 px`
- Phone corner radius: `16 px`
- Inner screen radius: `12 px`
- Notch: `43 × 11 px`
- Horizontal gutter: `14 px`
- Inter-row gap: `26 px`
- Footer strip height: `~65 px visible / 77 px board allocation`

## 1. Splash Screen
- implemented: yes
- source reference: board tile `1 Splash Screen`
- measured dimensions: phone `147×344`, centered logo zone `~48×48`, halo `~112×112`
- deviations from board: starfield and mountain haze are approximated with native glow layers rather than a literal painted background

## 2. Login Screen
- implemented: yes
- source reference: board tile `2 Login Screen`
- measured dimensions: inputs `110×22`, CTA `76×18`, social icons `14×14`
- deviations from board: exact glyphs/logo typography are approximated with system text rendering

## 3. Register Screen
- implemented: yes
- source reference: board tile `3 Register Screen`
- measured dimensions: inputs `110×22`, CTA `76×18`, checkbox `7×7`
- deviations from board: long helper/legal copy is compressed to fit native text metrics

## 4. Chats Screen
- implemented: yes
- source reference: board tile `4 Chats List`
- measured dimensions: filter pills `14 px` high, avatars `18 px`, row height `34 px`, unread badge `11 px`
- deviations from board: per-row illustration/avatar art is represented by initial avatars only

## 5. Active Conversation
- implemented: yes
- source reference: board tile `5 Active Conversation`
- measured dimensions: bubble radius `10 px`, bubble padding `8×6`, secure strip height `~28 px`, composer height `18 px`
- deviations from board: iconography in header/composer is text-glyph based, not custom vector art

## 6. Locked Secure Message
- implemented: yes
- source reference: board tile `6 Locked Secure Message`
- measured dimensions: red card `79×145`, lock icon `~20 px`, CTA `52×17`
- deviations from board: red glow softness is approximated through layered views/shadows

## 7. Unlock Animation
- implemented: yes
- source reference: board tile `7 Unlock Animation`
- measured dimensions: outer ring `84 px`, mid ring `58 px`, core `31 px`, progress bar `82×5`
- deviations from board: concentric-ring animation is presented as a static native state, not animated timing

## 8. Verified Message
- implemented: yes
- source reference: board tile `8 Unlocked Verified Message`
- measured dimensions: verified card `84×88`, shield `24 px`, follow-up message bubble max width `72 px`
- deviations from board: green flash is approximated as a static glow layer

## 9. Contacts Screen
- implemented: yes
- source reference: board tile `9 Contacts Screen`
- measured dimensions: quick action cards `26 px`, dense contact rows `~22 px`
- deviations from board: contact portrait art is represented by initial avatars

## 10. Calls Screen
- implemented: yes
- source reference: board tile `10 Calls Screen`
- measured dimensions: quick action cards `26 px`, recent call rows `~24 px`
- deviations from board: call-type icons use text arrows instead of custom icon assets

## 11. Updates Screen
- implemented: yes
- source reference: board tile `11 Updates Screen`
- measured dimensions: status circles `18 px`, channel rows `~22 px`, discover card radius `8 px`
- deviations from board: status thumbnails are simplified to uniform circles without photo fills

## 12. Settings Screen
- implemented: yes
- source reference: board tile `12 Settings Screen`
- measured dimensions: profile card top block `~112×30`, row height `18 px`, chevrons `~7 px`
- deviations from board: profile image is a native colored circle instead of a photographic avatar

## 13. Wallet Screen
- implemented: yes
- source reference: board tile `13 Wallet Screen`
- measured dimensions: wallet card `111×85`, action pills `~30×18`, transaction rows `20 px`
- deviations from board: green gradient is approximated with a flat deep-green surface plus glow halo

## 14. Security Center
- implemented: yes
- source reference: board tile `14 Security Center`
- measured dimensions: hero card `112×65`, shield zone `28 px`, status rows `18 px`
- deviations from board: shield artwork is reconstructed with text/icon geometry rather than custom vector drawing

## Overall known deviations
- Runtime implementation uses system fonts; exact source typography cannot be matched without the original font file.
- Several board illustrations/glows appear hand-painted in the source image; these are approximated with layered RN views and shadows.
- No board image crops or full-screen rendered image overlays are used in the runtime UI.
