# GlowTalk Mobile Implementation Reference Index

Use this file as the quick reference checkpoint before every visual implementation pass.

## Always Consult
- Authoritative brief: `apps/mobile/design/phase-4a-authoritative-brief.md`
- Reverse engineering: `apps/mobile/design/phase-4a-visual-reverse-engineering.md`
- Tokens: `apps/mobile/design/design-tokens.ts`
- Source image: `apps/mobile/design/glowtalk-authoritative-spec.jpg`

## What Must Be Preserved
- device frame proportions
- safe area usage
- header/tab bar heights
- typography hierarchy
- spacing rhythm
- dark premium surface treatment
- green glow behavior
- secure red state styling
- verified green state styling
- compact dense UI composition

## Current Real RN Scope
Implemented in RN so far:
- `PhoneFrame`
- `StatusBarMock`
- `BottomTabNavigation`
- `ChatsScreen`
- `ConversationScreen`
- `SecureLockedBubble`
- `SecureUnlockPanel`
- `VerifiedMessageBubble`

## Remaining Screens To Implement in RN
- Splash Screen
- Login Screen
- Register Screen
- Contacts Screen
- Calls Screen
- Updates Screen
- Settings Screen
- Wallet Screen
- Security Center

## Build Rule
Do not rely on full-screen image mockups for implementation.
Use actual React Native view hierarchies.

## Audit Rule
Every new screen pass should eventually produce:
- screenshot output
- source-vs-implementation comparison
- fidelity estimate
- remaining gap notes
