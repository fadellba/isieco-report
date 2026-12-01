import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileAuth } from '../../src/features/auth/mobile-auth-context';
import {
  getReportPhotoUrl,
  listMyReports,
  listNearbyReports,
  type NearbyReportMarker,
  type Report,
  type ReportPage,
} from '../../src/features/reports/reports-api';
import {
  getOfflineReportQueue,
  syncOfflineReports,
} from '../../src/features/reports/offline-report-outbox';
import { dateLabel, reportStatusLabel } from '../../src/features/reports/report-format';
import { requestCurrentForegroundCoordinates } from '../../src/features/media/mobile-media';
import { BrandMark } from '../../src/ui/BrandMark';
import { AppIcon } from '../../src/ui/Icon';
import {
  InteractiveMap,
  type MapCoordinates,
  type MapMarkerItem,
} from '../../src/ui/InteractiveMap';
import {
  DAKAR_CENTER,
  reportBadgeMeta,
  reportPinTone,
  toValidCoordinates,
} from '../../src/features/map/coordinates';
import { StatusBadge } from '../../src/ui/StatusBadge';
import { tapHaptic } from '../../src/ui/haptics';
import { CARD_SHADOW, COLORS, FONTS } from '../../src/ui/theme';

export default function CitizenHomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile } = useMobileAuth();
  const ownerId = profile?.utilisateurId ?? null;

  const [result, setResult] = useState<ReportPage | null>(null);
  const [nearby, setNearby] = useState<NearbyReportMarker[]>([]);
  const [userLocation, setUserLocation] = useState<MapCoordinates | null>(null);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  const hydrateThumbs = useCallback(async (items: Report[]) => {
    const topItems = items.slice(0, 4);
    for (const item of topItems) {
      const firstPhoto = item.photos[0];
      if (!firstPhoto) continue;
      try {
        const signed = await getReportPhotoUrl(item.idSignalement, firstPhoto.idPhotoSignalement);
        setThumbs((curr) => ({ ...curr, [item.idSignalement]: signed.signedUrl }));
      } catch {
        // Ignore thumbnail error
      }
    }
  }, []);

  const load = useCallback(
    async (refresh = false) => {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const page = await listMyReports(1, 30);
        setResult(page);
        void hydrateThumbs(page.items);
      } catch (reason) {
        setError(
          reason instanceof Error ? reason.message : 'Impossible de charger vos signalements.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [hydrateThumbs],
  );

  const refreshOfflineQueue = useCallback(
    async (attemptSync: boolean) => {
      if (!ownerId) {
        setPendingOfflineCount(0);
        return;
      }
      try {
        const queued = await getOfflineReportQueue(ownerId);
        setPendingOfflineCount(queued.length);
        if (!attemptSync || queued.length === 0) return;

        setSyncBusy(true);
        const synced = await syncOfflineReports(ownerId);
        setPendingOfflineCount(synced.remaining);
        if (synced.synced > 0) {
          setSyncMessage(`${synced.synced} signalement(s) synchronisé(s) avec le serveur.`);
          void load(true);
        }
      } catch (reason) {
        setSyncMessage(
          reason instanceof Error ? reason.message : 'La synchronisation est indisponible.',
        );
      } finally {
        setSyncBusy(false);
      }
    },
    [ownerId, load],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
      void refreshOfflineQueue(true);
    }, [load, refreshOfflineQueue]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshOfflineQueue(true);
    });
    return () => subscription.remove();
  }, [refreshOfflineQueue]);

  async function loadNearbyReports() {
    tapHaptic();
    setLocationBusy(true);
    setLocationError(null);
    try {
      const position = await requestCurrentForegroundCoordinates();
      const coords = { latitude: position.latitude, longitude: position.longitude };
      setUserLocation(coords);
      const nearbyRes = await listNearbyReports(coords.latitude, coords.longitude, 3000);
      setNearby(nearbyRes.items);
    } catch (reason) {
      setLocationError(
        reason instanceof Error
          ? reason.message
          : 'Position indisponible. Vérifiez les autorisations.',
      );
    } finally {
      setLocationBusy(false);
    }
  }

  const items = result?.items ?? [];
  const recentItems = items.slice(0, 3);
  const firstName = profile?.prenom?.trim();

  const resolvedCount = items.filter((i) =>
    ['RESOLU', 'CLOTURE'].includes(i.statutSignalement),
  ).length;
  const activeCount = items.filter(
    (i) => !['RESOLU', 'CLOTURE', 'REJETE'].includes(i.statutSignalement),
  ).length;

  const ownMapMarkers = useMemo<MapMarkerItem[]>(() => {
    return items.flatMap((item) => {
      const coords = toValidCoordinates(item.latitude, item.longitude);
      if (!coords) return [];
      return [
        {
          id: `own:${item.idSignalement}`,
          latitude: coords.latitude,
          longitude: coords.longitude,
          tone: reportPinTone(item.statutSignalement),
          title: item.contenus[0]?.typeDechet.libelle || 'Mon signalement',
          subtitle: item.descriptionLocalisation || reportStatusLabel(item.statutSignalement),
        },
      ];
    });
  }, [items]);

  const nearbyMapMarkers = useMemo<MapMarkerItem[]>(() => {
    return nearby.map((marker) => ({
      id: `nearby:${marker.idSignalement}`,
      latitude: marker.latitude,
      longitude: marker.longitude,
      tone: 'emerald',
      title: 'Signalement qualifié à proximité',
      subtitle: `À ${marker.distanceMeters} m`,
    }));
  }, [nearby]);

  const allMarkers = useMemo(
    () => [...ownMapMarkers, ...nearbyMapMarkers],
    [ownMapMarkers, nearbyMapMarkers],
  );

  const mapCenter = useMemo<MapCoordinates>(() => {
    if (userLocation) return userLocation;
    const firstOwn = ownMapMarkers[0];
    if (firstOwn) return { latitude: firstOwn.latitude, longitude: firstOwn.longitude };
    return DAKAR_CENTER;
  }, [userLocation, ownMapMarkers]);

  const selectedMarkerInfo = useMemo(() => {
    if (!selectedMarkerId) return null;
    if (selectedMarkerId.startsWith('own:')) {
      const id = selectedMarkerId.slice(4);
      const report = items.find((i) => i.idSignalement === id);
      if (!report) return null;
      return {
        kind: 'OWN' as const,
        report,
      };
    }
    if (selectedMarkerId.startsWith('nearby:')) {
      const id = selectedMarkerId.slice(7);
      const marker = nearby.find((n) => n.idSignalement === id);
      if (!marker) return null;
      return {
        kind: 'NEARBY' as const,
        marker,
      };
    }
    return null;
  }, [selectedMarkerId, items, nearby]);

  return (
    <ScrollView
      className="flex-1 bg-[#F4F6F4]"
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: Math.max(insets.top + 8, 44),
        paddingBottom: 32,
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void load(true)}
          tintColor={COLORS.forest}
        />
      }
    >
      {/* Top Header */}
      <View className="flex-row items-center justify-between">
        <BrandMark size="sm" />
        <View className="flex-row items-center gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ouvrir la carte plein écran"
            onPress={() => {
              tapHaptic();
              router.push('/(citizen)/map');
            }}
            className="h-10 w-10 items-center justify-center rounded-2xl border border-line-subtle bg-white"
            style={CARD_SHADOW}
          >
            <AppIcon name="map" size={18} color={COLORS.forest} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ouvrir les notifications"
            onPress={() => {
              tapHaptic();
              router.push('/notifications');
            }}
            className="h-10 w-10 items-center justify-center rounded-2xl border border-line-subtle bg-white"
            style={CARD_SHADOW}
          >
            <AppIcon name="bell" size={18} color={COLORS.ink900} />
          </Pressable>
        </View>
      </View>

      {/* Offline Queue Banner */}
      {pendingOfflineCount > 0 ? (
        <View className="mt-4 flex-row items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
          <View className="flex-row items-center gap-2.5 flex-1">
            <View className="h-9 w-9 items-center justify-center rounded-xl bg-amber-100">
              <AppIcon name="wifiOff" size={17} color="#B45309" />
            </View>
            <View className="min-w-0 flex-1">
              <Text className="text-xs font-extrabold text-amber-950">
                {pendingOfflineCount} signalement(s) hors ligne
              </Text>
              <Text className="mt-0.5 text-[10px] text-amber-800">
                Synchronisation automatique au retour du réseau.
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => {
              setSyncMessage(null);
              void refreshOfflineQueue(true);
            }}
            disabled={syncBusy}
            className="rounded-xl bg-amber-800 px-3 py-2 disabled:opacity-60"
          >
            <Text className="text-[11px] font-bold text-white">
              {syncBusy ? 'Envoi…' : 'Envoyer'}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {syncMessage ? (
        <Text className="mt-2 text-xs font-semibold text-status-success">{syncMessage}</Text>
      ) : null}

      {/* Hero Action Card */}
      <LinearGradient
        colors={['#08241B', '#0A2E23', '#115E46']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          marginTop: 18,
          borderRadius: 28,
          padding: 20,
          overflow: 'hidden',
          ...CARD_SHADOW,
        }}
      >
        <Text className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-emerald-300">
          {firstName ? `Bonjour ${firstName}` : 'Espace citoyen'}
        </Text>
        <Text
          style={{
            fontFamily: FONTS.display,
            fontSize: 24,
            color: '#FFFFFF',
            marginTop: 6,
            lineHeight: 30,
            letterSpacing: -0.4,
          }}
        >
          Agissons pour une ville plus propre.
        </Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            tapHaptic();
            router.push('/(citizen)/reports/new');
          }}
          className="mt-4 min-h-[50px] flex-row items-center justify-center gap-2.5 rounded-2xl bg-white px-4 py-3"
        >
          <AppIcon name="camera" size={18} color={COLORS.forest} strokeWidth={2.3} />
          <Text className="text-sm font-extrabold text-[#0A2E23]">Signaler un dépôt</Text>
        </Pressable>

        {/* Compact inline contribution counters */}
        <View className="mt-4 flex-row gap-2 pt-3 border-t border-white/10">
          <View className="flex-1 rounded-xl bg-white/10 px-3 py-2">
            <Text style={{ fontFamily: FONTS.display, fontSize: 18, color: '#FFFFFF' }}>
              {loading ? '—' : numberLabel(result?.total ?? 0)}
            </Text>
            <Text className="text-[10px] font-semibold text-emerald-100/80">Total envoyés</Text>
          </View>
          <View className="flex-1 rounded-xl bg-white/10 px-3 py-2">
            <Text style={{ fontFamily: FONTS.display, fontSize: 18, color: '#6EE7B7' }}>
              {loading ? '—' : numberLabel(activeCount)}
            </Text>
            <Text className="text-[10px] font-semibold text-emerald-100/80">En cours</Text>
          </View>
          <View className="flex-1 rounded-xl bg-white/10 px-3 py-2">
            <Text style={{ fontFamily: FONTS.display, fontSize: 18, color: '#A7F3D0' }}>
              {loading ? '—' : numberLabel(resolvedCount)}
            </Text>
            <Text className="text-[10px] font-semibold text-emerald-100/80">Résolus</Text>
          </View>
        </View>
      </LinearGradient>

      {/* INTERACTIVE MAP CARD — IMMEDIATELY VISIBLE */}
      <View className="mt-5 rounded-3xl border border-line-subtle bg-white p-4" style={CARD_SHADOW}>
        <View className="flex-row items-center justify-between mb-3">
          <View className="flex-1 pr-2">
            <Text style={{ fontFamily: FONTS.heading, fontSize: 16, color: COLORS.ink900 }}>
              Carte citoyenne
            </Text>
            <Text className="text-[11px] text-ink-500 mt-0.5">
              {userLocation
                ? `${nearby.length} qualifié(s) dans un rayon de 3 km`
                : `${ownMapMarkers.length} signalement(s) géolocalisé(s)`}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => void loadNearbyReports()}
            disabled={locationBusy}
            className="flex-row items-center gap-1.5 rounded-xl bg-brand-mist px-3 py-2 border border-eco-100"
          >
            {locationBusy ? (
              <ActivityIndicator size="small" color={COLORS.forest} />
            ) : (
              <AppIcon name="crosshair" size={14} color={COLORS.forest} />
            )}
            <Text className="text-[11px] font-extrabold text-brand-forest">
              {userLocation ? 'Actualiser GPS' : 'Autour de moi'}
            </Text>
          </Pressable>
        </View>

        <InteractiveMap
          center={mapCenter}
          zoom={userLocation ? 13 : 12}
          height={250}
          markers={allMarkers}
          selectedMarkerId={selectedMarkerId}
          userLocation={userLocation}
          radiusMeters={userLocation ? 3000 : undefined}
          onSelectMarker={setSelectedMarkerId}
          onRequestGps={() => void loadNearbyReports()}
          gpsLoading={locationBusy}
          accessibilityLabel="Carte interactive de vos signalements et dépôts à proximité"
        />

        {locationError ? (
          <Text className="mt-2.5 text-xs font-semibold text-status-danger">{locationError}</Text>
        ) : null}

        {selectedMarkerInfo ? (
          <View className="mt-3 rounded-2xl border border-eco-100 bg-brand-mist/70 p-3.5">
            {selectedMarkerInfo.kind === 'OWN' ? (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/(citizen)/reports/[id]',
                    params: { id: selectedMarkerInfo.report.idSignalement },
                  })
                }
                className="flex-row items-center justify-between gap-2"
              >
                <View className="min-w-0 flex-1">
                  <Text className="text-xs font-extrabold text-ink-900" numberOfLines={1}>
                    {selectedMarkerInfo.report.contenus[0]?.typeDechet.libelle ||
                      selectedMarkerInfo.report.description ||
                      'Mon signalement'}
                  </Text>
                  <Text className="mt-0.5 text-[11px] text-ink-500" numberOfLines={1}>
                    {selectedMarkerInfo.report.descriptionLocalisation ||
                      reportStatusLabel(selectedMarkerInfo.report.statutSignalement)}
                  </Text>
                </View>
                <View className="flex-row items-center gap-1 rounded-xl bg-brand-forest px-3 py-1.5">
                  <Text className="text-[11px] font-bold text-white">Détail</Text>
                  <AppIcon name="chevronRight" size={14} color="#FFFFFF" />
                </View>
              </Pressable>
            ) : (
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <View className="h-8 w-8 items-center justify-center rounded-xl bg-emerald-600">
                    <AppIcon name="pin" size={15} color="#FFFFFF" />
                  </View>
                  <View>
                    <Text className="text-xs font-extrabold text-ink-900">
                      Signalement qualifié
                    </Text>
                    <Text className="text-[11px] text-ink-500">
                      À environ {selectedMarkerInfo.marker.distanceMeters} mètres
                    </Text>
                  </View>
                </View>
                <StatusBadge label="Qualifié" tone="success" />
              </View>
            )}
          </View>
        ) : (
          <View className="mt-3 flex-row items-center justify-between">
            <View className="flex-row items-center gap-3">
              <View className="flex-row items-center gap-1.5">
                <View className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
                <Text className="text-[10px] font-semibold text-ink-500">Soumis</Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="h-2.5 w-2.5 rounded-full bg-[#0284C7]" />
                <Text className="text-[10px] font-semibold text-ink-500">En cours</Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="h-2.5 w-2.5 rounded-full bg-[#059669]" />
                <Text className="text-[10px] font-semibold text-ink-500">Qualifié / Résolu</Text>
              </View>
            </View>
            <Pressable onPress={() => router.push('/(citizen)/map')}>
              <Text className="text-[11px] font-extrabold text-brand-forest">Plein écran →</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* RECENT ACTIVITY LIST */}
      <View className="mt-6">
        <View className="mb-3 flex-row items-center justify-between">
          <View>
            <Text style={{ fontFamily: FONTS.heading, fontSize: 17, color: COLORS.ink900 }}>
              Activité récente
            </Text>
            <Text className="mt-0.5 text-xs text-ink-500">Vos derniers signalements</Text>
          </View>
          <Pressable
            onPress={() => router.replace('/(citizen)/reports')}
            className="rounded-full bg-white px-3 py-1.5 border border-line-subtle"
          >
            <Text className="text-xs font-extrabold text-brand-forest">Tout voir →</Text>
          </Pressable>
        </View>

        {loading && !result ? (
          <View className="items-center rounded-3xl border border-line-subtle bg-white py-8">
            <ActivityIndicator color={COLORS.forest} />
            <Text className="mt-2.5 text-xs text-ink-500">Chargement de votre activité…</Text>
          </View>
        ) : error ? (
          <View className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <Text className="text-xs leading-5 text-rose-800">{error}</Text>
            <Pressable onPress={() => void load(true)} className="mt-2 self-start">
              <Text className="text-xs font-extrabold text-rose-900">Réessayer</Text>
            </Pressable>
          </View>
        ) : recentItems.length ? (
          <View className="gap-3">
            {recentItems.map((item) => {
              const thumbUrl = thumbs[item.idSignalement];
              return (
                <Pressable
                  key={item.idSignalement}
                  onPress={() => {
                    tapHaptic();
                    router.push({
                      pathname: '/(citizen)/reports/[id]',
                      params: { id: item.idSignalement },
                    });
                  }}
                  className="flex-row items-center rounded-2xl border border-line-subtle bg-white p-3.5"
                  style={CARD_SHADOW}
                >
                  {thumbUrl ? (
                    <Image
                      source={{ uri: thumbUrl }}
                      resizeMode="cover"
                      style={{ width: 58, height: 58, borderRadius: 14, marginRight: 12 }}
                    />
                  ) : (
                    <View className="mr-3 h-[58px] w-[58px] items-center justify-center rounded-2xl bg-brand-mist border border-eco-100">
                      <AppIcon name="camera" size={20} color={COLORS.forest} />
                    </View>
                  )}

                  <View className="min-w-0 flex-1 pr-2">
                    <View className="flex-row items-center justify-between gap-2">
                      <Text
                        className="text-sm font-extrabold text-ink-900 flex-1"
                        numberOfLines={1}
                      >
                        {item.contenus[0]?.typeDechet.libelle ||
                          item.description ||
                          'Signalement dépôt'}
                      </Text>
                    </View>
                    <Text className="mt-0.5 text-[11px] text-ink-500" numberOfLines={1}>
                      {item.descriptionLocalisation || dateLabel(item.dateSoumission)}
                    </Text>
                    <View className="mt-2">
                      <StatusBadge
                        label={reportStatusLabel(item.statutSignalement)}
                        tone={reportBadgeMeta(item.statutSignalement).tone}
                      />
                    </View>
                  </View>

                  <AppIcon name="chevronRight" size={18} color={COLORS.ink400} />
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View
            className="items-center rounded-3xl border border-dashed border-line-strong bg-white px-5 py-8"
            style={CARD_SHADOW}
          >
            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brand-mist">
              <AppIcon name="camera" size={22} color={COLORS.forest} />
            </View>
            <Text className="mt-3 text-base font-extrabold text-ink-900">
              Aucun signalement envoyé
            </Text>
            <Text className="mt-1.5 text-center text-xs leading-5 text-ink-500">
              Prenez une photo d’un dépôt sauvage pour déclencher sa prise en charge.
            </Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function numberLabel(value: number) {
  return new Intl.NumberFormat('fr-FR').format(value);
}
