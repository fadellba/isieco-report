import { Text, View } from 'react-native';
import { AppIcon, type AppIconName } from './Icon';

export type FeedbackTone = 'success' | 'error' | 'warning' | 'info';

const palettes: Record<
  FeedbackTone,
  {
    background: string;
    border: string;
    accent: string;
    iconBg: string;
    title: string;
    icon: AppIconName;
  }
> = {
  success: {
    background: '#ECFDF5',
    border: '#A7F3D0',
    accent: '#047857',
    iconBg: '#D1FAE5',
    title: 'Opération confirmée',
    icon: 'checkCircle',
  },
  error: {
    background: '#FFF1F2',
    border: '#FECDD3',
    accent: '#BE123C',
    iconBg: '#FFE4E6',
    title: 'Action interrompue',
    icon: 'alert',
  },
  warning: {
    background: '#FFFBEB',
    border: '#FDE68A',
    accent: '#B45309',
    iconBg: '#FEF3C7',
    title: 'Attention requise',
    icon: 'alertTriangle',
  },
  info: {
    background: '#F0F9FF',
    border: '#BAE6FD',
    accent: '#0369A1',
    iconBg: '#E0F2FE',
    title: 'Information',
    icon: 'info',
  },
};

export function FeedbackBanner({
  message,
  tone,
  title,
}: {
  message: string;
  tone: FeedbackTone;
  title?: string;
}) {
  const palette = palettes[tone];

  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: palette.border,
        backgroundColor: palette.background,
        padding: 14,
      }}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 12,
          backgroundColor: palette.iconBg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppIcon name={palette.icon} size={18} color={palette.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: palette.accent, fontSize: 12, fontWeight: '800' }}>
          {title ?? palette.title}
        </Text>
        <Text
          accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
          style={{ marginTop: 3, color: '#273832', fontSize: 12, lineHeight: 18 }}
        >
          {message}
        </Text>
      </View>
    </View>
  );
}
