# Exact recovered token inventory

Source checkpoint `9ee3940`. Runtime tokens, review-board tokens and interface-spec tokens are separate; none is promoted by this inventory. Values include nested opacity, shadow and effect definitions where declared. Unset values are not zero.

## `apps/mobile/src/design/tokens.ts`

```ts
export const COLORS = {
  BACKGROUND: '#050809',
  BACKGROUND_ELEVATED: '#091011',
  SURFACE: '#0c1214',
  SURFACE_RAISED: '#12181b',
  SURFACE_PANEL: '#10171a',
  TEXT_PRIMARY: '#f2f6f2',
  TEXT_SECONDARY: '#c6ceca',
  TEXT_MUTED: '#8e9794',
  TEXT_DISABLED: '#67706d',
  GLOW_GREEN: '#5ee05a',
  GLOW_GREEN_HOT: '#8cff78',
  DEEP_GREEN: '#15331c',
  SUCCESS_GREEN: '#62d84f',
  SECURE_RED: '#c92c37',
  SECURE_RED_DARK: '#2b0f14',
  SECURE_RED_HOT: '#ff5a62',
  WARNING: '#f2bf5b',
  BORDER: '#253033',
  BORDER_SOFT: '#171f22',
  PHONE_FRAME: '#d5dbd8',
  BLACK: '#000000',
} as const;

export const TYPOGRAPHY = {
  HERO: {fontSize: 30, fontWeight: '700' as const},
  SCREEN_TITLE: {fontSize: 24, fontWeight: '700' as const},
  SECTION_TITLE: {fontSize: 18, fontWeight: '600' as const},
  BODY: {fontSize: 14, fontWeight: '400' as const},
  BODY_SMALL: {fontSize: 11, fontWeight: '400' as const},
  CAPTION: {fontSize: 10, fontWeight: '500' as const},
  MICRO: {fontSize: 8, fontWeight: '500' as const},
  LABEL: {fontSize: 11, fontWeight: '600' as const},
  NUMERIC: {fontSize: 22, fontWeight: '700' as const},
} as const;

export const SPACING = {
  4: 4,
  8: 8,
  16: 16,
  24: 24,
  32: 32,
  40: 40,
  48: 48,
  64: 64,
} as const;

export const RADII = {
  BUTTON: 16,
  CARD: 24,
  WALLET: 24,
  MESSAGE: 20,
  PILL: 16,
  AVATAR: 16,
  HERO: 32,
} as const;

export const SHADOWS = {
  SOFT: {opacity: 0.18, radius: 16},
  CARD: {opacity: 0.24, radius: 24},
  GLOW_GREEN: {opacity: 0.38, radius: 28},
  GLOW_RED: {opacity: 0.26, radius: 22},
} as const;

export const GLOW = {
  SPLASH_HALO_OPACITY: 0.36,
  VERIFIED_HALO_OPACITY: 0.32,
  SECURE_RING_OPACITY: 0.44,
  RED_CARD_HALO_OPACITY: 0.28,
} as const;

export const SIZING = {
  HEADER_HEIGHT: 40,
  TAB_BAR_HEIGHT: 48,
  CHAT_ROW_HEIGHT: 48,
  AVATAR: 32,
  QUICK_ACTION: 40,
  INPUT_HEIGHT: 40,
  PRIMARY_BUTTON_HEIGHT: 40,
  BALANCE_CARD_HEIGHT: 176,
  SECURITY_CARD_HEIGHT: 144,
} as const;
```

## `apps/mobile/design/design-tokens.ts`

```ts
export const COLORS = {
  BACKGROUND: '#040607',
  SURFACE: '#0c1014',
  SURFACE_RAISED: '#12171d',
  TEXT_PRIMARY: '#f2f5f7',
  TEXT_SECONDARY: '#cfd7dd',
  TEXT_MUTED: '#8d969e',
  GLOW_GREEN: '#66de47',
  GLOW_GREEN_HOT: '#8eff66',
  DEEP_GREEN: '#13251a',
  SUCCESS_GREEN: '#6fe552',
  SECURE_RED: '#e84b4f',
  SECURE_RED_DARK: '#52171a',
  WARNING: '#f2bf5b',
  BORDER: '#2a3037',
  BORDER_SOFT: '#171c22',
  PHONE_FRAME: '#aeb7c2',
  BLACK: '#000000',
} as const;

export const TYPOGRAPHY = {
  DISPLAY: { fontSize: 42, fontWeight: '700' },
  TITLE: { fontSize: 24, fontWeight: '700' },
  SUBTITLE: { fontSize: 16, fontWeight: '500' },
  BODY: { fontSize: 13, fontWeight: '400' },
  CAPTION: { fontSize: 10, fontWeight: '400' },
  LABEL: { fontSize: 11, fontWeight: '600' },
} as const;

export const SPACING = {
  2: 2,
  4: 4,
  8: 8,
  12: 12,
  16: 16,
  20: 20,
  24: 24,
  32: 32,
} as const;

export const RADII = {
  SM: 8,
  MD: 12,
  LG: 18,
  XL: 24,
  XXL: 34,
} as const;

export const SHADOWS = {
  SOFT: { opacity: 0.18, radius: 18 },
  CARD: { opacity: 0.22, radius: 24 },
  GLOW_GREEN: { opacity: 0.38, radius: 28 },
  GLOW_RED: { opacity: 0.26, radius: 22 },
} as const;

export const GLOW = {
  SPLASH_HALO_OPACITY: 0.36,
  VERIFIED_HALO_OPACITY: 0.32,
  SECURE_RING_OPACITY: 0.44,
  RED_CARD_HALO_OPACITY: 0.28,
} as const;

export const SIZING = {
  PHONE_FRAME_WIDTH: 147,
  PHONE_FRAME_HEIGHT: 344,
  PHONE_INNER_WIDTH: 131,
  PHONE_INNER_HEIGHT: 318,
  NOTCH_WIDTH: 43,
  NOTCH_HEIGHT: 11,
  HEADER_HEIGHT: 28,
  TAB_BAR_HEIGHT: 24,
  FILTER_PILL_HEIGHT: 14,
  CHAT_ROW_HEIGHT: 34,
  AVATAR: 18,
  QUICK_ACTION: 26,
  INPUT_HEIGHT: 22,
  PRIMARY_BUTTON_HEIGHT: 18,
  PRIMARY_BUTTON_RADIUS: 7,
  BALANCE_CARD_HEIGHT: 85,
  SECURITY_CARD_HEIGHT: 65,
  MESSAGE_RADIUS: 10,
  MESSAGE_PADDING_X: 8,
  MESSAGE_PADDING_Y: 6,
} as const;
```

## `apps/mobile/design/glowtalk-interface-tokens.ts`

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
} as const;

export const typography = {
  fontFamily: 'system',
  titleLarge: {
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  titleMedium: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  titleSmall: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  body: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
    color: colors.textPrimary,
  },
  bodySmall: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '400',
    color: colors.textSecondary,
  },
  caption: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '500',
    color: colors.textMuted,
  },
  micro: {
    fontSize: 8,
    lineHeight: 10,
    fontWeight: '500',
    color: colors.textMuted,
  },
  numericLarge: {
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.textPrimary,
  },
} as const;

export const spacing = {
  boardOuterLeft: 20,
  boardOuterRight: 24,
  boardOuterTop: 18,
  boardOuterBottom: 14,
  frameGapTopRow: 18,
  frameGapBottomRow: 16,
  frameInset: 8,
  titleGapFromBadge: 8,
  sectionGap: 12,
  itemGap: 10,
  bubbleGap: 8,
  rowGap: 6,
  microGap: 4,
  footerHorizontal: 24,
  footerVertical: 12,
  screenPaddingHorizontal: 10,
  screenPaddingTop: 34,
  screenPaddingBottom: 8,
} as const;

export const radii = {
  phoneFrame: 24,
  screen: 20,
  input: 11,
  button: 11,
  messageBubble: 12,
  secureCard: 16,
  walletCard: 16,
  settingsRow: 12,
  footerStrip: 14,
  avatar: 16,
  statusPill: 10,
  notch: 6,
  micButton: 16,
} as const;

export const shadows = {
  phoneOuterShadow: {
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  cardDepth: {
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  footerGlow: {
    shadowColor: colors.glowGreen,
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
} as const;

export const glows = {
  greenGlowSoft: {
    shadowColor: colors.glowGreen,
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
  },
  greenGlowStrong: {
    shadowColor: colors.glowGreen,
    shadowOpacity: 0.48,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
  },
  redGlowSoft: {
    shadowColor: colors.dangerRed,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
  },
  redGlowStrong: {
    shadowColor: colors.dangerRed,
    shadowOpacity: 0.46,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 0 },
  },
  verifiedPulseGlow: {
    shadowColor: colors.successGlow,
    shadowOpacity: 0.42,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 0 },
  },
  unlockRingGlow: {
    shadowColor: colors.unlockRed,
    shadowOpacity: 0.5,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: 0 },
  },
} as const;

export const dimensions = {
  board: {
    width: 1536,
    height: 1024,
    leftBrandColumnWidth: 185,
    topRowY: 42,
    bottomRowY: 516,
    footerX: 168,
    footerY: 936,
    footerWidth: 1220,
    footerHeight: 68,
  },
  phoneFrame: {
    outerWidth: 176,
    outerHeight: 400,
    borderWidth: 2,
    innerWidth: 160,
    innerHeight: 384,
    radius: 24,
    innerRadius: 20,
    padding: 8,
  },
  statusBar: {
    height: 20,
    horizontalPadding: 10,
    clockSize: 8,
    iconSize: 8,
  },
  notch: {
    width: 50,
    height: 12,
    radius: 6,
    topOffset: 8,
  },
  bottomTabNavigation: {
    height: 42,
    iconSize: 14,
    labelSize: 8,
    itemWidth: 31,
  },
  inputBar: {
    height: 24,
    radius: 12,
    iconSize: 10,
    micButtonSize: 20,
    attachmentButtonSize: 12,
    horizontalPadding: 8,
  },
  messageBubble: {
    maxWidth: 104,
    paddingHorizontal: 7,
    paddingVertical: 6,
    radius: 12,
    timestampSize: 7,
    deliveryMarkSize: 7,
  },
  secureLockedBubble: {
    width: 112,
    height: 40,
    lockIconSize: 10,
    titleSize: 9,
    subtitleSize: 7,
    feeTextSize: 7,
    buttonHeight: 18,
  },
  secureUnlockPanel: {
    outerRingDiameter: 116,
    middleRingDiameter: 84,
    innerRingDiameter: 52,
    lockIconSize: 20,
    progressDotSize: 5,
    cancelButtonWidth: 68,
    cancelButtonHeight: 22,
  },
  verifiedMessageBubble: {
    cardWidth: 112,
    cardHeight: 88,
    shieldSize: 16,
  },
  walletCard: {
    width: 132,
    height: 78,
    actionButtonSize: 22,
    transactionRowHeight: 22,
  },
  securityCenterCard: {
    shieldIconSize: 28,
    heroGlowRadius: 24,
    rowHeight: 22,
    statusPillWidth: 34,
    statusPillHeight: 14,
  },
  badges: {
    numberBadgeSize: 18,
    titleAreaHeight: 20,
  },
} as const;

export const zIndex = {
  base: 0,
  content: 10,
  header: 20,
  floatingAction: 30,
  overlay: 40,
  secureFocus: 50,
  glow: 60,
} as const;

export const screenNames = [
  'Splash Screen',
  'Login Screen',
  'Register Screen',
  'Chats List',
  'Active Conversation',
  'Locked Secure Message',
  'Unlock Animation',
  'Unlocked Verified Message',
  'Contacts Screen',
  'Calls Screen',
  'Updates Screen',
  'Settings Screen',
  'Wallet Screen',
  'Security Center',
] as const;
```
