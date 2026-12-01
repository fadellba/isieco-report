import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  listMyReports,
  listNearbyReports,
  type NearbyReportMarker,
  type Report,
} from '../../src/features/reports/reports-api';
import { dateLabel, reportStatusLabel } from '../../src/features/reports/report-format';
import { requestCurrentForegroundCoordinates } from '../../src/features/media/mobile-media';
import {
  DAKAR_CENTER,
  reportBadgeMeta,
  reportPinTone,
  toValidCoordinates,
} from '../../src/features/map/coordinates';
import { AppIcon } from '../../src/ui/Icon';
import {
  InteractiveMap,
  type MapCoordinates,
  type MapMarkerItem,
} from '../../src/ui/InteractiveMap';
import { StatusBadge } from '../../src/ui/StatusBadge';
import { tapHaptic } from '../../src/ui/haptics';
import { CARD_SHADOW, COLORS, FONTS } from '../../src/ui/theme';

type CitizenMapFilter = 'ALL' | 'OWN' | 'NEARBY';

export default function CitizenMapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [reports, setReports] = useState<Report[]>([]);
  const [nearby, setNearby] = useState<NearbyReportMarker[]>([]);
  const [userLocation, setUserLocation] = useState<MapCoordinates | null>(null);
  const [filter, setFilter] = useState<CitizenMapFilter>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapHeight, setMapHeight] = useState(420);
  const [loading, setLoading] = useState(true);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listMyReports(1, 50);
      setReports(res.items);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Impossible de charger la carte citoyenne.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadReports();
    }, [loadReports]),
  );

  async function locateAroundMe() {
    tapHaptic();
    setGpsBusy(true);
    setError(null);
    try {
      const pos = await requestCurrentForegroundCoordinates();
      const coords = { latitude: pos.latitude, longitude: pos.longitude };
      setUserLocation(coords);
      const nearbyRes = await listNearbyReports(coords.latitude, coords.longitude, 3000);
      setNearby(nearbyRes.items);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Impossible d’obtenir votre position GPS.',
      );
    } finally {
      setGpsBusy(false);
    }
  }

  const ownMarkers = useMemo<MapMarkerItem[]>(() => {
    return reports.flatMap((report) => {
      const coords = toValidCoordinates(report.latitude, report.longitude);
      if (!coords) return [];
      return [
        {
          id: `own:${report.idSignalement}`,
          latitude: coords.latitude,
          longitude: coords.longitude,
          tone: reportPinTone(report.statutSignalement),
        },
      ];
    });
  }, [reports]);

  const nearbyMarkers = useMemo<MapMarkerItem[]>(() => {
    return nearby.map((m) => ({
      id: `nearby:${m.idSignalement}`,
      latitude: m.latitude,
      longitude: m.longitude,
      tone: 'emerald',
    }));
  }, [nearby]);

  const visibleMarkers = useMemo(() => {
    if (filter === 'OWN') return ownMarkers;
    if (filter === 'NEARBY') return nearbyMarkers;
    return [...ownMarkers, ...nearbyMarkers];
  }, [filter, ownMarkers, nearbyMarkers]);

  const mapCenter = useMemo<MapCoordinates>(() => {
    if (userLocation) return userLocation;
    const first = ownMarkers[0];
    if (first) return { latitude: first.latitude, longitude: first.longitude };
    return DAKAR_CENTER;
  }, [userLocation, ownMarkers]);

  const selectedReport = useMemo(() => {
    if (!selectedId?.startsWith('own:')) return null;
    const id = selectedId.slice(4);
    return reports.find((r) => r.idSignalement === id) ?? null;
  }, [selectedId, reports]);

  const selectedNearby = useMemo(() => {
    if (!selectedId?.startsWith('nearby:')) return null;
    const id = selectedId.slice(7);
    return nearby.find((n) => n.idSignalement === id) ?? null;
  }, [selectedId, nearby]);

  return (
    <View className="flex-1 bg-[#F4F6F4]">
      {/* Header + Filter Strip */}
      <View
        className="border-b border-line-subtle bg-white px-5 pb-3"
        style={{ paddingTop: Math.max(insets.top + 8, 44) }}
      >
        <View className="flex-row items-center justify-between">
          <View>
            <Text style={{ fontFamily: FONTS.display, fontSize: 20, color: COLORS.ink900 }}>
              Carte citoyenne
            </Text>
            <Text className="text-[11px] text-ink-500">
              {visibleMarkers.length} point(s) visible(s)
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => void locateAroundMe()}
            disabled={gpsBusy}
            className="flex-row items-center gap-1.5 rounded-xl bg-brand-forest px-3.5 py-2"
          >
            {gpsBusy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <AppIcon name="crosshair" size={14} color="#6EE7B7" />
            )}
            <Text className="text-xs font-extrabold text-white">Autour (3 km)</Text>
          </Pressable>
        </View>

        <View className="mt-3 flex-row gap-2">
          {(
            [
              { key: 'ALL', label: `Tous (${ownMarkers.length + nearbyMarkers.length})` },
              { key: 'OWN', label: `Mes dépôts (${ownMarkers.length})` },
              { key: 'NEARBY', label: `Qualifiés (${nearbyMarkers.length})` },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  tapHaptic();
                  setFilter(item.key);
                  setSelectedId(null);
                }}
                className={`rounded-full px-3.5 py-1.5 ${
                  active ? 'bg-brand-pine' : 'border border-line-subtle bg-surface-base'
                }`}
              >
                <Text
                  className={`text-[11px] ${
                    active ? 'font-extrabold text-white' : 'font-semibold text-ink-600'
                  }`}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Full-Height Interactive Map Container */}
      <View
        className="flex-1 p-3 relative"
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height) - 24;
          if (h > 180) setMapHeight(h);
        }}
      >
        <InteractiveMap
          center={mapCenter}
          zoom={userLocation ? 13 : 12}
          height={mapHeight}
          markers={visibleMarkers}
          selectedMarkerId={selectedId}
          userLocation={userLocation}
          radiusMeters={userLocation ? 3000 : undefined}
          onSelectMarker={setSelectedId}
          onRequestGps={() => void locateAroundMe()}
          gpsLoading={gpsBusy}
          accessibilityLabel="Carte interactive citoyenne plein écran"
        />

        {/* Prompt pill when nearby hasn't been triggered yet */}
        {!userLocation && !selectedId ? (
          <View
            style={{
              position: 'absolute',
              bottom: 28,
              left: 24,
              right: 24,
            }}
          >
            <Pressable
              onPress={() => void locateAroundMe()}
              disabled={gpsBusy}
              className="flex-row items-center justify-between rounded-2xl bg-[#0A2E23]/95 px-4 py-3.5"
              style={CARD_SHADOW}
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20">
                  <AppIcon name="compass" size={18} color="#6EE7B7" />
                </View>
                <View className="flex-1">
                  <Text className="text-xs font-extrabold text-white">
                    Explorer les signalements à 3 km
                  </Text>
                  <Text className="text-[10px] text-emerald-100/80 mt-0.5">
                    Activez la position ponctuelle pour voir le quartier
                  </Text>
                </View>
              </View>
              <AppIcon name="chevronRight" size={18} color="#6EE7B7" />
            </Pressable>
          </View>
        ) : null}

        {/* Bottom Sheet Card for Selected Marker */}
        {selectedReport ? (
          <View
            style={{
              position: 'absolute',
              bottom: 24,
              left: 24,
              right: 24,
              borderRadius: 22,
              backgroundColor: '#FFFFFF',
              borderWidth: 1,
              borderColor: '#E4EBE6',
              padding: 16,
              ...CARD_SHADOW,
            }}
          >
            <View className="flex-row items-center justify-between">
              <StatusBadge
                label={reportStatusLabel(selectedReport.statutSignalement)}
                tone={reportBadgeMeta(selectedReport.statutSignalement).tone}
              />
              <Pressable onPress={() => setSelectedId(null)} hitSlop={8}>
                <AppIcon name="close" size={18} color={COLORS.ink400} />
              </Pressable>
            </View>
            <Text className="mt-2.5 text-sm font-extrabold text-ink-900" numberOfLines={1}>
              {selectedReport.contenus[0]?.typeDechet.libelle ||
                selectedReport.description ||
                'Mon signalement'}
            </Text>
            <Text className="mt-1 text-xs text-ink-500" numberOfLines={1}>
              {selectedReport.descriptionLocalisation || dateLabel(selectedReport.dateSoumission)}
            </Text>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/(citizen)/reports/[id]',
                  params: { id: selectedReport.idSignalement },
                })
              }
              className="mt-3.5 flex-row items-center justify-center gap-2 rounded-xl bg-brand-forest py-2.5"
            >
              <Text className="text-xs font-extrabold text-white">Consulter le suivi</Text>
              <AppIcon name="arrowRight" size={14} color="#6EE7B7" />
            </Pressable>
          </View>
        ) : selectedNearby ? (
          <View
            style={{
              position: 'absolute',
              bottom: 24,
              left: 24,
              right: 24,
              borderRadius: 22,
              backgroundColor: '#FFFFFF',
              borderWidth: 1,
              borderColor: '#E4EBE6',
              padding: 16,
              ...CARD_SHADOW,
            }}
          >
            <View className="flex-row items-center justify-between">
              <StatusBadge label="Signalement qualifié" tone="success" />
              <Pressable onPress={() => setSelectedId(null)} hitSlop={8}>
                <AppIcon name="close" size={18} color={COLORS.ink400} />
              </Pressable>
            </View>
            <Text className="mt-2.5 text-sm font-extrabold text-ink-900">
              Dépôt signalé à {selectedNearby.distanceMeters} m
            </Text>
            <Text className="mt-1 text-xs text-ink-500">
              Pris en compte par les services de propreté urbaine.
            </Text>
          </View>
        ) : null}

        {error ? (
          <View
            style={{
              position: 'absolute',
              top: 24,
              left: 24,
              right: 24,
            }}
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5"
          >
            <Text className="text-xs font-semibold text-rose-800">{error}</Text>
          </View>
        ) : null}

        {loading && !reports.length ? (
          <View className="mt-2 items-center">
            <ActivityIndicator size="small" color={COLORS.forest} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
