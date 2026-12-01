import * as Haptics from 'expo-haptics';

export function tapHaptic() {
  void Haptics.selectionAsync().catch(() => undefined);
}

export function impactHaptic(style: 'light' | 'medium' = 'light') {
  const feedback =
    style === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light;
  void Haptics.impactAsync(feedback).catch(() => undefined);
}

export function successHaptic() {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}
