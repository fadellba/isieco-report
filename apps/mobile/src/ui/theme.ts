import { Platform, type ViewStyle } from 'react-native';

export const COLORS = {
  pine: '#0A2E23',
  forest: '#115E46',
  forestDeep: '#08241B',
  emerald: '#10B981',
  mint: '#6EE7B7',
  mintSoft: '#ECF7F2',
  petrol: '#0F766E',

  canvas: '#F4F6F4',
  card: '#FFFFFF',
  muted: '#EBF0EC',
  border: '#E4EBE6',
  borderStrong: '#CBD7CF',

  ink900: '#0C1A15',
  ink700: '#273832',
  ink500: '#55665F',
  ink400: '#7C8C85',

  success: '#059669',
  successBg: '#D1FAE5',
  warning: '#D97706',
  warningBg: '#FEF3C7',
  info: '#0284C7',
  infoBg: '#E0F2FE',
  danger: '#E11D48',
  dangerBg: '#FFE4E6',
  orange: '#EA580C',
  orangeBg: '#FFEDD5',
} as const;

export const FONTS = {
  display: 'PlusJakartaSans_800ExtraBold',
  heading: 'PlusJakartaSans_700Bold',
  semibold: 'PlusJakartaSans_600SemiBold',
  medium: 'PlusJakartaSans_500Medium',
} as const;

export const CARD_SHADOW: ViewStyle = Platform.select({
  ios: {
    shadowColor: '#0A2E23',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
  },
  android: {
    elevation: 2,
  },
  default: {},
});

export const ELEVATED_SHADOW: ViewStyle = Platform.select({
  ios: {
    shadowColor: '#0A2E23',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
  },
  android: {
    elevation: 6,
  },
  default: {},
});
