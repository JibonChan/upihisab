export interface ThemeColors {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  primarySoft: string;

  debit: string;
  debitSoft: string;
  credit: string;
  creditSoft: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;

  gpay: string;
  gpaySoft: string;
  phonepe: string;
  phonepeSoft: string;

  bg: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  inverse: string;
  darkCard: string;
  darkCardAlt: string;
  backdrop: string;
}

export const LIGHT_COLORS: ThemeColors = {
  primary: '#0F766E',
  primaryDark: '#115E59',
  primaryLight: '#CCFBF1',
  primarySoft: '#F0FDFA',

  debit: '#DC2626',
  debitSoft: '#FEF2F2',
  credit: '#059669',
  creditSoft: '#ECFDF5',
  warning: '#D97706',
  warningSoft: '#FFFBEB',
  info: '#2563EB',
  infoSoft: '#EFF6FF',

  gpay: '#1A73E8',
  gpaySoft: '#E8F0FE',
  phonepe: '#5F259F',
  phonepeSoft: '#F3E8FF',

  bg: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  inverse: '#FFFFFF',
  darkCard: '#0F172A',
  darkCardAlt: '#1E293B',
  backdrop: 'rgba(15, 23, 42, 0.5)',
};

export const DARK_COLORS: ThemeColors = {
  primary: '#14B8A6',
  primaryDark: '#2DD4BF',
  primaryLight: '#134E4A',
  primarySoft: '#0B2E2B',

  debit: '#F87171',
  debitSoft: '#3B181A',
  credit: '#34D399',
  creditSoft: '#0D2E25',
  warning: '#FBBF24',
  warningSoft: '#33270B',
  info: '#60A5FA',
  infoSoft: '#132540',

  gpay: '#60A5FA',
  gpaySoft: '#172844',
  phonepe: '#C084FC',
  phonepeSoft: '#2D1A42',

  bg: '#0B1120',
  surface: '#111827',
  surfaceMuted: '#1E293B',
  border: '#1F2937',
  borderStrong: '#334155',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#64748B',
  inverse: '#FFFFFF',
  darkCard: '#131F33',
  darkCardAlt: '#1E293B',
  backdrop: 'rgba(2, 6, 23, 0.72)',
};

// Backwards-compatible default alias (light palette)
export const colors = LIGHT_COLORS;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
};
