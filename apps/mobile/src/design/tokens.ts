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
