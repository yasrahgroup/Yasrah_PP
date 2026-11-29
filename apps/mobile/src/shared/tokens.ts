/**
 * YasrahEnterprise Mobile Design System Tokens
 * Aligned 1:1 with frontend/src/styles/tokens.css
 */

export const Colors = {
  // Brand Colors
  brandPrimary: '#1768D2',
  brandPrimaryHover: '#1058B8',
  brandPrimaryActive: '#0D4A96',
  brandPrimaryLight: '#E0EFFF',
  brandPrimaryText: '#1D68B8',

  // Midnight Navy Header / Drawer
  navyBg: '#0C1F3D',
  navyBgHover: '#132D54',
  navyBgActive: '#1D4373',
  navyTextPrimary: '#FFFFFF',
  navyTextSecondary: '#94B4D6',
  navyTextMuted: '#7EA0C5',
  navyAccent: '#38BDF8',

  // Surface & Backgrounds
  bgPrimary: '#F2F5FA',
  bgSurface: '#FFFFFF',
  bgSurfaceHover: '#F8FAFF',
  bgSurfaceActive: '#F0F4F9',
  bgOverlay: 'rgba(12, 31, 61, 0.6)',
  bgBackdrop: 'rgba(2, 6, 23, 0.5)',

  // Text
  textPrimary: '#1C2D46',
  textSecondary: '#5F6F82',
  textMuted: '#75859A',
  textDisabled: '#A0AEC0',
  textInverse: '#FFFFFF',
  textLink: '#1768D2',

  // Borders
  borderSubtle: '#DFE6EF',
  borderDefault: '#D4DEEA',
  borderStrong: '#C7D5E6',
  borderFocus: '#1768D2',
  borderError: '#E57373',
  borderSuccess: '#81C784',

  // Semantic Status
  infoBg: '#E0EFFF',
  infoText: '#1D68B8',
  infoBorder: '#93C5FD',

  successBg: '#D9F5E6',
  successText: '#14774D',
  successBorder: '#86EFAC',

  warningBg: '#FFF0C7',
  warningText: '#956610',
  warningBorder: '#FDE047',

  dangerBg: '#FDE6E8',
  dangerText: '#B33448',
  dangerBorder: '#FCA5A5',

  neutralBg: '#EDF1F5',
  neutralText: '#657487',
  neutralBorder: '#D4DEEA',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const Radii = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  full: 999,
} as const;

export const Typography = {
  displayLg: { fontSize: 24, lineHeight: 30, fontWeight: '700' as const },
  displayMd: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const },
  headingLg: { fontSize: 18, lineHeight: 24, fontWeight: '700' as const },
  headingMd: { fontSize: 16, lineHeight: 22, fontWeight: '700' as const },
  headingSm: { fontSize: 14, lineHeight: 20, fontWeight: '700' as const },
  bodyLg: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
  bodyMd: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  bodySm: { fontSize: 12, lineHeight: 18, fontWeight: '400' as const },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '700' as const },
  caption: { fontSize: 11, lineHeight: 15, fontWeight: '500' as const },
} as const;

export const Shadows = {
  card: {
    shadowColor: '#0C1F3D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  elevated: {
    shadowColor: '#0C1F3D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
} as const;

export const TouchTarget = {
  minHeight: 44,
  comfortableHeight: 48,
} as const;
