import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dateLabel, reportStatusLabel } from '../../../src/features/reports/report-format';
import { FeedbackBanner } from '../../../src/ui/FeedbackBanner';
import {
  getReportPhotoUrl,
  listMyReports,
  reverseGeocodeLocation,
  type Report,
  type ReportPage,
} from '../../../src/features/reports/reports-api';
import { BrandMark } from '../../../src/ui/BrandMark';
import { AppIcon } from '../../../src/ui/Icon';
import { reportBadgeMeta } from '../../../src/features/map/coordinates';
import { StatusBadge } from '../../../src/ui/StatusBadge';
import { tapHaptic } from '../../../src/ui/haptics';
import { CARD_SHADOW, COLORS, FONTS } from '../../../src/ui/theme';

export default function CitizenReportsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [result, setResult] = useState<ReportPage | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'RESOLVED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localityLabels, setLocalityLabels] = useState<Record<string, string>>({});
  const [localityStatus, setLocalityStatus] = useState<
    Record<string, 'loading' | 'failed'>
  >({});
  const localityQueueRef = useRef<Promise<void>>(Promise.resolve());
  const localityInFlightRef = useRef(new Set<string>());
  const localityProcessedRef = useRef(new Set<string>());
  const localityLabelsRef = useRef(new Map<string, string>());
  const mountedRef = useRef(true);

  useEffect(() => () => {
    mountedRef.current = false;
  }, []);

  const resolveMissingLocalities = useCallback((items: Report[]) => {
    const queued = localityQueueRef.current.then(async () => {
      for (const item of items) {
        if (!mountedRef.current) break;
        if (item.descriptionLocalisation?.trim()) continue;
        if (item.latitude === null || item.longitude === null) continue;
        if (
          localityLabelsRef.current.has(item.idSignalement) ||
          localityInFlightRef.current.has(item.idSignalement) ||
          localityProcessedRef.current.has(item.idSignalement)
        ) {
          continue;
        }

        const latitude = Number(item.latitude);
        const longitude = Number(item.longitude);
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          continue;
        }

        localityProcessedRef.current.add(item.idSignalement);
        localityInFlightRef.current.add(item.idSignalement);
        setLocalityStatus((current) => ({
          ...current,
          [item.idSignalement]: 'loading',
        }));

        try {
          const result = await reverseGeocodeLocation(latitude, longitude);
          const label = result.label?.trim();
          if (label) {
            localityLabelsRef.current.set(item.idSignalement, label);
            if (mountedRef.current) {
              setLocalityLabels((current) => ({
                ...current,
                [item.idSignalement]: label,
              }));
            }
          } else if (mountedRef.current) {
            setLocalityStatus((current) => ({
              ...current,
              [item.idSignalement]: 'failed',
            }));
          }
        } catch {
          if (mountedRef.current) {
            setLocalityStatus((current) => ({
              ...current,
              [item.idSignalement]: 'failed',
            }));
          }
        } finally {
          localityInFlightRef.current.delete(item.idSignalement);
        }
      }
    });
    localityQueueRef.current = queued.catch(() => undefined);
  }, []);

  const hydrateThumbs = useCallback(async (items: Report[]) => {
    for (const item of items.slice(0, 12)) {
      const firstPhoto = item.photos[0];
      if (!firstPhoto) continue;
      try {
        const signed = await getReportPhotoUrl(item.idSignalement, firstPhoto.idPhotoSignalement);
        setThumbs((curr) => ({ ...curr, [item.idSignalement]: signed.signedUrl }));
      } catch {
        // Ignore
      }
    }
  }, []);

  const load = useCallback(
    async (refresh = false) => {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await listMyReports(1, 30);
        setResult(data);
        void hydrateThumbs(data.items);
        void resolveMissingLocalities(data.items);
      } catch (reason) {
        setError(
          reason instanceof Error ? reason.message : 'Impossible de charger vos signalements.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [hydrateThumbs, resolveMissingLocalities],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filteredItems = (result?.items ?? []).filter((item) => {
    if (filter === 'ACTIVE') {
      return !['RESOLU', 'CLOTURE', 'REJETE'].includes(item.statutSignalement);
    }
    if (filter === 'RESOLVED') {
      return ['RESOLU', 'CLOTURE'].includes(item.statutSignalement);
    }
    return true;
  });

  return (
    <View className="flex-1 bg-[#F4F6F4]">
      {/* Header */}
      <View
        className="flex-row items-center justify-between border-b border-line-subtle bg-white px-5 pb-3.5"
        style={{ paddingTop: Math.max(insets.top + 8, 44) }}
      >
        <BrandMark size="sm" />
        <TouchableOpacity
          onPress={() => {
            tapHaptic();
            router.push('/(citizen)/reports/new');
          }}
          className="flex-row items-center gap-1.5 rounded-xl bg-brand-forest px-3.5 py-2"
        >
          <AppIcon name="plus" size={15} color="#FFFFFF" strokeWidth={2.5} />
          <Text className="text-xs font-extrabold text-white">Nouveau</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 48 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={COLORS.forest}
          />
        }
      >
        <View className="flex-row items-end justify-between">
          <View>
            <Text style={{ fontFamily: FONTS.display, fontSize: 24, color: COLORS.ink900 }}>
              Mes signalements
            </Text>
            <Text className="mt-0.5 text-xs text-ink-500">
              {result ? `${result.total} déclaration(s) enregistrée(s)` : 'Suivi citoyen'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push('/(citizen)/map')}
            className="flex-row items-center gap-1.5 rounded-xl bg-white px-3 py-2 border border-line-subtle"
          >
            <AppIcon name="map" size={14} color={COLORS.forest} />
            <Text className="text-[11px] font-extrabold text-brand-forest">Voir carte</Text>
          </TouchableOpacity>
        </View>

        {/* Filter Chips */}
        <View className="mt-4 flex-row gap-2">
          {[
            { key: 'ALL' as const, label: 'Tous' },
            { key: 'ACTIVE' as const, label: 'En cours' },
            { key: 'RESOLVED' as const, label: 'Résolus' },
          ].map((tab) => {
            const active = filter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => {
                  tapHaptic();
                  setFilter(tab.key);
                }}
                className={`rounded-full px-4 py-2 ${
                  active ? 'bg-brand-pine' : 'border border-line-subtle bg-white'
                }`}
              >
                <Text
                  className={`text-xs ${
                    active ? 'font-extrabold text-white' : 'font-semibold text-ink-600'
                  }`}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {error ? (
          <View className="mt-4">
            <FeedbackBanner tone="error" message={error} />
          </View>
        ) : null}

        {loading && !result ? (
          <View className="mt-14 items-center">
            <ActivityIndicator size="large" color={COLORS.forest} />
            <Text className="mt-3 text-xs font-semibold text-ink-500">
              Chargement de vos signalements…
            </Text>
          </View>
        ) : null}

        {!loading && filteredItems.length === 0 ? (
          <View
            className="mt-6 items-center rounded-3xl border border-dashed border-line-strong bg-white p-8"
            style={CARD_SHADOW}
          >
            <View className="h-14 w-14 items-center justify-center rounded-2xl bg-brand-mist">
              <AppIcon name="camera" size={24} color={COLORS.forest} />
            </View>
            <Text className="mt-3 text-base font-extrabold text-ink-900">
              Aucun signalement trouvé
            </Text>
            <Text className="mt-1 text-center text-xs leading-5 text-ink-500">
              Contribuez à la propreté de votre quartier en déclarant un premier dépôt.
            </Text>
            <TouchableOpacity
              onPress={() => router.push('/(citizen)/reports/new')}
              className="mt-5 flex-row items-center gap-2 rounded-2xl bg-brand-forest px-5 py-3"
            >
              <AppIcon name="camera" size={16} color="#FFFFFF" />
              <Text className="text-xs font-extrabold text-white">Signaler un dépôt</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View className="mt-4 gap-3">
          {filteredItems.map((item) => {
            const badge = reportBadgeMeta(item.statutSignalement);
            const thumb = thumbs[item.idSignalement];
            return (
              <TouchableOpacity
                key={item.idSignalement}
                onPress={() => {
                  tapHaptic();
                  router.push({
                    pathname: '/(citizen)/reports/[id]',
                    params: { id: item.idSignalement },
                  });
                }}
                className="rounded-3xl border border-line-subtle bg-white p-4"
                style={CARD_SHADOW}
              >
                <View className="flex-row items-center gap-3.5">
                  {thumb ? (
                    <Image
                      source={{ uri: thumb }}
                      resizeMode="cover"
                      style={{ width: 68, height: 68, borderRadius: 16 }}
                    />
                  ) : (
                    <View className="h-[68px] w-[68px] items-center justify-center rounded-2xl bg-brand-mist border border-eco-100">
                      <AppIcon name="camera" size={22} color={COLORS.forest} />
                    </View>
                  )}

                  <View className="min-w-0 flex-1">
                    <View className="flex-row items-center justify-between gap-2">
                      <Text className="font-mono text-[10px] font-bold text-ink-400">
                        #IS-{item.idSignalement.slice(0, 8).toUpperCase()}
                      </Text>
                      <StatusBadge label={badge.label} tone={badge.tone} />
                    </View>

                    <Text className="mt-1.5 text-sm font-extrabold text-ink-900" numberOfLines={1}>
                      {item.contenus[0]?.typeDechet.libelle || item.description || 'Dépôt sauvage'}
                    </Text>

                    <View className="mt-1 flex-row items-center gap-1">
                      <AppIcon name="pin" size={12} color={COLORS.ink400} />
                      <Text className="flex-1 text-[11px] text-ink-500" numberOfLines={1}>
                        {item.descriptionLocalisation?.trim() ||
                          localityLabels[item.idSignalement] ||
                          (item.latitude !== null && item.longitude !== null
                            ? localityStatus[item.idSignalement] === 'failed'
                              ? 'Lieu non identifié'
                              : 'Recherche du lieu…'
                            : 'Localisation non renseignée')}
                      </Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
