# Phase 4A Authoritative Visual Brief

## Critical Rule
The supplied GlowTalk mockup image is the **AUTHORITATIVE DESIGN SPECIFICATION**.

It is **not**:
- inspiration
- a mood board
- a concept
- a redesign prompt
- a suggestion

It must be treated as a professional production UI spec to reproduce with **pixel-perfect visual fidelity**.

## Objective
**VISUAL REPRODUCTION** only.

Do not:
- redesign
- reinterpret
- modernise
- simplify
- improve stylistically
- introduce alternate layouts
- introduce alternate spacing
- introduce alternate typography
- introduce alternate navigation

## Fidelity Threshold
- Target fidelity: **95% minimum**
- Below **90%** is a failed implementation

## Source of Truth
Use the supplied GlowTalk mockup image as the **sole visual authority**.

Primary authoritative asset:
- `apps/mobile/design/glowtalk-authoritative-spec.jpg`

Supporting extracted docs:
- `apps/mobile/design/phase-4a-visual-reverse-engineering.md`
- `apps/mobile/design/design-tokens.ts`
- `apps/mobile/design/visual-fidelity-report.md`
- `apps/mobile/design/fidelity-validation.md`

## Screens That Must Match
1. Splash Screen
2. Login Screen
3. Register Screen
4. Chats List
5. Active Conversation
6. Locked Secure Message
7. Unlock Animation
8. Verified Message
9. Contacts Screen
10. Calls Screen
11. Updates Screen
12. Settings Screen
13. Wallet Screen
14. Security Center

## Engineering Constraints
Modify only:
- `apps/mobile/*`
- supporting design assets if required

Do not touch:
- `services/micro`
- `services/heavy`
- `services/client`
- payment architecture
- crypto architecture
- transaction binding
- wallet logic
- TTL logic
- database schemas

## Required Process Before and During Build
1. Reverse-engineer the source image
2. Measure and document visual statistics
3. Centralize tokens
4. Build real RN views/components
5. Generate screenshots
6. Compare implementation beside source
7. Compute visual fidelity per screen
8. Keep refining until >=95% overall and no major screen is below threshold

## Non-Negotiable Review Standard
A designer should be able to switch between:
- source image
- implemented screen

…and struggle to identify meaningful differences.

## Verification Commands
- `npm --prefix apps/mobile run lint`
- `cd apps/mobile/android && ./gradlew assembleDebug`

## Reminder for Every Step
If a change makes the implementation more different from the source image, it is the wrong change.
