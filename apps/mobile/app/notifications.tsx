import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listNotifications, type AppNotification } from '../src/features/reports/reports-api';
import { useMobileAuth } from '../src/features/auth/mobile-auth-context';
import { AppIcon } from '../src/ui/Icon';
import { CARD_SHADOW, COLORS } from '../src/ui/theme';

const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile, loading: profileLoading } = useMobileAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      setItems(await listNotifications(50));
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Impossible de charger les notifications.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!profileLoading && profile) void load();
    }, [load, profile, profileLoading]),
  );

  if (profileLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-[#F4F6F4]">
        <ActivityIndicator color={COLORS.forest} />
      </View>
    );
  }
  if (!profile) return <Redirect href="/sign-in" />;

  return (
    <View className="flex-1 bg-[#F4F6F4]">
      <View
        className="flex-row items-center justify-between border-b border-line-subtle bg-white px-5 pb-3.5"
        style={{ paddingTop: Math.max(insets.top + 8, 44) }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour"
          onPress={() => router.back()}
          className="h-10 w-10 items-center justify-center rounded-2xl bg-surface-base border border-line-subtle"
        >
          <AppIcon name="back" size={18} color={COLORS.ink900} />
        </Pressable>
        <Text className="text-base font-extrabold text-ink-900">Notifications</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Actualiser"
          onPress={() => void load(true)}
          className="h-10 w-10 items-center justify-center rounded-2xl bg-surface-base border border-line-subtle"
        >
          <AppIcon name="refresh" size={17} color={COLORS.forest} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 36 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={COLORS.forest}
          />
        }
      >
        <View className="mb-4 flex-row items-center gap-2 rounded-2xl bg-brand-mist px-4 py-3 border border-eco-100">
          <AppIcon name="bell" size={16} color={COLORS.forest} />
          <Text className="flex-1 text-xs leading-5 text-ink-700">
            Suivi des alertes de vos signalements et affectations sur les 90 derniers jours.
          </Text>
        </View>

        {loading ? (
          <View className="items-center py-12">
            <ActivityIndicator color={COLORS.forest} />
          </View>
        ) : error ? (
          <View className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <Text className="text-xs text-rose-800">{error}</Text>
            <Pressable onPress={() => void load()} className="mt-3 self-start">
              <Text className="text-xs font-extrabold text-rose-900">Réessayer</Text>
            </Pressable>
          </View>
        ) : items.length ? (
          <View className="gap-3">
            {items.map((item) => (
              <View
                key={item.id}
                className="rounded-2xl border border-line-subtle bg-white p-4"
                style={CARD_SHADOW}
              >
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-row items-center gap-2 flex-1">
                    <View className="h-8 w-8 items-center justify-center rounded-xl bg-brand-mist">
                      <AppIcon name="bell" size={15} color={COLORS.forest} />
                    </View>
                    <Text className="flex-1 text-sm font-extrabold text-ink-900">{item.title}</Text>
                  </View>
                  <View className="rounded-full bg-surface-muted px-2.5 py-1">
                    <Text className="text-[9px] font-bold text-ink-600">
                      {item.actionCode.replaceAll('_', ' ')}
                    </Text>
                  </View>
                </View>
                <Text className="mt-2.5 text-xs leading-5 text-ink-600">{item.message}</Text>
                <Text className="mt-2.5 text-[10px] font-medium text-ink-400">
                  {Number.isNaN(new Date(item.occurredAt).getTime())
                    ? 'Date inconnue'
                    : dateTime.format(new Date(item.occurredAt))}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <View
            className="items-center rounded-3xl border border-line-subtle bg-white p-8"
            style={CARD_SHADOW}
          >
            <View className="h-14 w-14 items-center justify-center rounded-2xl bg-brand-mist">
              <AppIcon name="bell" size={26} color={COLORS.forest} />
            </View>
            <Text className="mt-3 text-base font-extrabold text-ink-900">
              Aucune notification récente
            </Text>
            <Text className="mt-1.5 text-center text-xs leading-5 text-ink-500">
              Les mises à jour de vos signalements et missions apparaîtront ici automatiquement.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
