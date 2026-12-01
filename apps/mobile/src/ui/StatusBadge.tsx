import { Text, View } from 'react-native';

export type StatusTone = 'brand' | 'info' | 'success' | 'warning' | 'danger' | 'neutral';

const tones: Record<
  StatusTone,
  { backgroundColor: string; borderColor: string; dotColor: string; color: string }
> = {
  brand: {
    backgroundColor: '#ECF7F2',
    borderColor: '#C5E7D6',
    dotColor: '#115E46',
    color: '#0D4E3A',
  },
  info: {
    backgroundColor: '#E0F2FE',
    borderColor: '#BAE6FD',
    dotColor: '#0284C7',
    color: '#0369A1',
  },
  success: {
    backgroundColor: '#D1FAE5',
    borderColor: '#A7F3D0',
    dotColor: '#059669',
    color: '#047857',
  },
  warning: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
    dotColor: '#D97706',
    color: '#B45309',
  },
  danger: {
    backgroundColor: '#FFE4E6',
    borderColor: '#FECDD3',
    dotColor: '#E11D48',
    color: '#BE123C',
  },
  neutral: {
    backgroundColor: '#EEF2EF',
    borderColor: '#DCE4DE',
    dotColor: '#55665F',
    color: '#3E4F48',
  },
};

export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: StatusTone }) {
  const palette = tones[tone];

  return (
    <View
      accessibilityLabel={'Statut : ' + label}
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: 999,
        borderWidth: 1,
        paddingHorizontal: 10,
        paddingVertical: 5,
        backgroundColor: palette.backgroundColor,
        borderColor: palette.borderColor,
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 999,
          backgroundColor: palette.dotColor,
        }}
      />
      <Text
        style={{
          color: palette.color,
          fontSize: 11,
          fontWeight: '700',
          letterSpacing: 0.1,
        }}
      >
        {label}
      </Text>
    </View>
  );
}
