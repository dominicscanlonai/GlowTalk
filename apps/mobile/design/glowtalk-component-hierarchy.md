# GlowTalk Mobile Design Pack – Component Hierarchy

## App shell
- App
  - Hero summary card
  - PhoneFrame
    - active screen renderer
  - Screen selector chip rail

## Shared primitives
- BrandLockup
  - AppLogo
  - brand text block
- HeaderBar
- BottomNav
- SoftInput
- PrimaryButton
- Composer
- avatar / status / quick-action cards

## Screen hierarchy

### 01 Splash
- SplashScreen
  - glow background layers
  - BrandLockup
  - feature list
  - footer note

### 02 Login
- LoginScreen
  - BrandLockup
  - heading/subheading
  - email input
  - password input
  - verification/forgot row
  - primary CTA
  - social auth row
  - register footer

### 03 Register
- RegisterScreen
  - BrandLockup
  - heading/subheading
  - display name input
  - handle input
  - email input
  - password input
  - confirm password input
  - policy check row
  - create account CTA

### 04 Chats
- ChatsScreen
  - HeaderBar
  - filter chips
  - chat list rows
  - BottomNav

### 05 Conversation
- ConversationScreen
  - conversation top bar
  - message list
    - inbound bubble
    - outbound bubble
    - locked secure message card bubble
  - Composer

### 06 Locked Secure Message
- LockedScreen
  - title
  - lock card
    - red lock glyph
    - secure copy
    - decrypt fee pill
    - decrypt CTA
  - Composer

### 07 Secure Unlock Flow
- UnlockScreen
  - title
  - concentric unlock rings
  - fee status
  - progress slider
  - cancel CTA

### 08 Verified Message
- VerifiedScreen
  - verified card
    - shield icon
    - verified heading
    - settled fee pill
    - unlocked content
  - green flash layer
  - Composer

### 09 Contacts
- ContactsScreen
  - HeaderBar
  - quick action cards
  - recent contact rows
  - BottomNav

### 10 Calls
- CallsScreen
  - HeaderBar
  - quick action cards
  - recent call rows
  - BottomNav

### 11 Updates
- UpdatesScreen
  - HeaderBar
  - status card
  - channel/update rows
  - BottomNav

### 12 Settings
- SettingsScreen
  - HeaderBar
  - profile card
  - settings rows
  - BottomNav

### 13 Wallet
- WalletScreen
  - HeaderBar
  - balance card
  - send/receive/history actions
  - transaction rows
  - BottomNav

### 14 Security Center
- SecurityScreen
  - HeaderBar
  - security hero
  - posture/status rows
  - hidden advanced security row
  - BottomNav

## GlowTalk-specific UX cues represented
- Secure message red lock state
- 0.0001 XLM encrypt/decrypt fee language
- TTL indicator on conversation flow
- green verified flash after unlock
- hidden advanced security treatment
- wallet and security as first-class product surfaces
