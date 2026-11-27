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
