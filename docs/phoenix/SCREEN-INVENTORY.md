# Recovered mobile screen inventory

`apps/mobile/App.tsx` controls a 14-screen React Native review shell. Login/Register are not editable product forms; bottom tabs are visual. Historical Pixel 8 Pro captures: `apps/mobile/runtime-screenshots/pixel8pro/phase-4c-evidence/` in original archive. Screenshots are not keyed to a freshly built APK. All screens below are `MOCKED` as product flows.

| Review screen | Source in `apps/mobile/src/screens/` | Integration gap |
|---|---|---|
| Splash | `SplashScreen.tsx` | Bundled reference crop; product onboarding/navigation separate |
| Login | `LoginScreen.tsx` | Functional form, errors, session storage |
| Register | `RegisterScreen.tsx` | Real registration and recovery links |
| Chats | `ChatsScreen.tsx` | Real summaries, pagination, sync and empty states |
| Conversation | `ConversationScreen.tsx` | Real messages/composer/read state |
| Locked Secure Message | `LockedSecureMessageScreen.tsx` | Verified envelope, no plaintext before authentication |
| Unlock Flow | `UnlockFlowScreen.tsx` | Device key lifecycle and real authorization |
| Verified Message | `VerifiedMessageScreen.tsx` | Verified recipient result; never infer from a visual state |
| Contacts | `ContactsScreen.tsx` | Real requests, contacts and privacy |
| Calls | `CallsScreen.tsx` | Future scope; fixture only |
| Updates | `UpdatesScreen.tsx` | Real notification/subscription states |
| Settings | `SettingsScreen.tsx` | Account, privacy and device actions |
| Wallet | `WalletScreen.tsx` | Fixture balances/history; no transactions in recovery baseline |
| Security Center | `SecurityCenterScreen.tsx` | Report only authenticated trust/status facts |

Brand sources: `apps/mobile/design/glowtalk-authoritative-spec.jpg`, `docs/design/design-pack-2026-06-22/`, and the CAD Splash reference. Preserve palette, lock mark, aurora and brand, with status text that distinguishes verified features from previews. Separate UI/accessibility follow-up: native semantics, contrast, dynamic type, reduced motion, touch targets and keyboard/focus. Five parsed JSON renders now exist in sandbox evidence; the historic files contained literal `null`; the five previews do not cover all screens.
