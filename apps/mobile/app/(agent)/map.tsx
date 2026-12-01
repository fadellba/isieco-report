import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getAgentProfile,
  listMyTeams,
  listTeamAssignments,
  listTeamInterventions,
  type AgentTeam,
  type TeamAssignment,
  type TeamIntervention,
} from '../../src/features/interventions/agent-api';
import { requestCurrentForegroundCoordinates } from '../../src/features/media/mobile-media';
import { FeedbackBanner } from '../../src/ui/FeedbackBanner';
import { AppIcon } from '../../src/ui/Icon';
import {
  InteractiveMap,
  type MapCoordinates,
  type MapMarkerItem,
  type MapPinTone,
} from '../../src/ui/InteractiveMap';
import { StatusBadge, type StatusTone } from '../../src/ui/StatusBadge';
import { tapHaptic } from '../../src/ui/haptics';
import { DAKAR_CENTER, toValidCoordinates } from '../../src/features/map/coordinates';
import { CARD_SHADOW, COLORS, FONTS } from '../../src/ui/theme';

type MissionState =
  | 'TO_ACCEPT'
  | 'TO_START'
  | 'IN_PROGRESS'
  | 'TO_VERIFY'
  | 'RESTART'
  | 'RESOLVED'
  | 'REFUSED';
type MapFilter = 'ALL' | 'ACTION' | 'IN_PROGRESS' | 'TO_VERIFY' | 'RESOLVED';

const mapFilters: Array<{ key: MapFilter; label: string }> = [
  { key: 'ALL', label: 'Toutes' },
  { key: 'ACTION', label: 'À traiter' },
  { key: 'IN_PROGRESS', label: 'En cours' },
  { key: 'TO_VERIFY', label: 'À vérifier' },
  { key: 'RESOLVED', label: 'Validées' },
];

function latestInterventions(items: TeamIntervention[]): Map<string, TeamIntervention> {
  const latest = new Map<string, TeamIntervention>();
  for (const item of items) {
    const current = latest.get(item.idAffectation);
    if (
      !current ||
      new Date(item.dateHeureDebut ?? 0).getTime() > new Date(current.dateHeureDebut ?? 0).getTime()
    ) {
      latest.set(item.idAffectation, item);
    }
  }
  return latest;
}

function missionState(
  assignment: TeamAssignment,
  latest: TeamIntervention | undefined,
): MissionState {
  if (assignment.decisionEquipe === 'EN_ATTENTE') return 'TO_ACCEPT';
  if (assignment.decisionEquipe === 'REFUSEE') return 'REFUSED';
  if (!latest) return 'TO_START';
  if (latest.statutIntervention === 'EN_COURS') return 'IN_PROGRESS';
  if (latest.verification?.etatVerification === 'REPRISE') return 'RESTART';
  if (latest.verification?.etatVerification === 'VALIDEE') return 'RESOLVED';
  return 'TO_VERIFY';
}

function missionPresentation(state: MissionState): {
  label: string;
  tone: StatusTone;
  pinTone: MapPinTone;
} {
  const values: Record<MissionState, { label: string; tone: StatusTone; pinTone: MapPinTone }> = {
    TO_ACCEPT: { label: 'À accepter', tone: 'warning', pinTone: 'amber' },
    TO_START: { label: 'À démarrer', tone: 'info', pinTone: 'sky' },
    IN_PROGRESS: { label: 'En cours', tone: 'brand', pinTone: 'emerald' },
    TO_VERIFY: { label: 'À vérifier', tone: 'info', pinTone: 'indigo' },
    RESTART: { label: 'Reprise demandée', tone: 'warning', pinTone: 'orange' },
    RESOLVED: { label: 'Validée', tone: 'success', pinTone: 'emerald' },
    REFUSED: { label: 'Refusée', tone: 'danger', pinTone: 'rose' },
  };
  return values[state];
}

function coordinatesFor(assignment: TeamAssignment): MapCoordinates | null {
  return toValidCoordinates(
    assignment.contenuDossier.dossier.latitude,
    assignment.contenuDossier.dossier.longitude,
  );
}

export default function AgentMapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [teams, setTeams] = useState<AgentTeam[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('ALL');
  const [assignments, setAssignments] = useState<TeamAssignment[]>([]);
  const [interventions, setInterventions] = useState<TeamIntervention[]>([]);
  const [filter, setFilter] = useState<MapFilter>('ALL');
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<MapCoordinates | null>(null);
  const [mapHeight, setMapHeight] = useState(380);
  const [showUnlocatedSheet, setShowUnlocatedSheet] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const latestByAssignment = useMemo(() => latestInterventions(interventions), [interventions]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profile, myTeams] = await Promise.all([getAgentProfile(), listMyTeams()]);
      if (!profile.roles.some((role) => role.code === 'AGENT_TERRAIN')) {
        throw new Error('Le rôle AGENT_TERRAIN est requis pour accéder à cette vue.');
      }

      setTeams(myTeams);
      setSelectedTeamId((current) =>
        current === 'ALL' || myTeams.some((team) => team.idEquipe === current) ? current : 'ALL',
      );

      const results = await Promise.all(
        myTeams.map(async (team) => {
          const [teamAssignments, teamInterventions] = await Promise.all([
            listTeamAssignments(team.idEquipe),
            listTeamInterventions(team.idEquipe),
          ]);
          return { teamAssignments, teamInterventions };
        }),
      );
      const uniqueAssignments = new Map<string, TeamAssignment>();
      const uniqueInterventions = new Map<string, TeamIntervention>();
      for (const result of results) {
        for (const assignment of result.teamAssignments) {
          uniqueAssignments.set(assignment.idAffectation, assignment);
        }
        for (const intervention of result.teamInterventions) {
          uniqueInterventions.set(intervention.idIntervention, intervention);
        }
      }
      setAssignments([...uniqueAssignments.values()]);
      setInterventions([...uniqueInterventions.values()]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de charger les missions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function locateAgent() {
    tapHaptic();
    setGpsBusy(true);
    try {
      const pos = await requestCurrentForegroundCoordinates();
      setUserLocation({ latitude: pos.latitude, longitude: pos.longitude });
    } catch (reason) {
      Alert.alert(
        'Position GPS indisponible',
        reason instanceof Error ? reason.message : 'Vérifiez les autorisations de localisation.',
      );
    } finally {
      setGpsBusy(false);
    }
  }

  const teamFiltered = useMemo(
    () =>
      assignments.filter(
        (assignment) => selectedTeamId === 'ALL' || assignment.idEquipe === selectedTeamId,
      ),
    [assignments, selectedTeamId],
  );

  const filtered = useMemo(
    () =>
      teamFiltered
        .filter((assignment) => {
          const state = missionState(assignment, latestByAssignment.get(assignment.idAffectation));
          if (state === 'REFUSED') return false;
          if (filter === 'ALL') return true;
          if (filter === 'ACTION') {
            return state === 'TO_ACCEPT' || state === 'TO_START' || state === 'RESTART';
          }
          if (filter === 'IN_PROGRESS') return state === 'IN_PROGRESS';
          if (filter === 'TO_VERIFY') return state === 'TO_VERIFY';
          return state === 'RESOLVED';
        })
        .sort((left, right) => {
          const rank: Record<MissionState, number> = {
            TO_ACCEPT: 0,
            RESTART: 1,
            IN_PROGRESS: 2,
            TO_START: 3,
            TO_VERIFY: 4,
            RESOLVED: 5,
            REFUSED: 6,
          };
          const leftRank =
            rank[missionState(left, latestByAssignment.get(left.idAffectation))] ?? 99;
          const rightRank =
            rank[missionState(right, latestByAssignment.get(right.idAffectation))] ?? 99;
          return leftRank - rightRank;
        }),
    [teamFiltered, filter, latestByAssignment],
  );

  const located = useMemo(
    () => filtered.filter((assignment) => coordinatesFor(assignment) !== null),
    [filtered],
  );
  const withoutCoordinates = useMemo(
    () => filtered.filter((assignment) => coordinatesFor(assignment) === null),
    [filtered],
  );

  const selectedAssignment = useMemo(
    () =>
      located.find((assignment) => assignment.idAffectation === selectedMissionId) ??
      located[0] ??
      null,
    [located, selectedMissionId],
  );

  const mapMarkers = useMemo<MapMarkerItem[]>(() => {
    return located.flatMap((assignment) => {
      const coords = coordinatesFor(assignment);
      if (!coords) return [];
      const state = missionState(assignment, latestByAssignment.get(assignment.idAffectation));
      const presentation = missionPresentation(state);
      return [
        {
          id: assignment.idAffectation,
          latitude: coords.latitude,
          longitude: coords.longitude,
          tone: presentation.pinTone,
        },
      ];
    });
  }, [located, latestByAssignment]);

  const mapCenter = useMemo<MapCoordinates>(() => {
    if (userLocation) return userLocation;
    if (selectedAssignment) {
      const c = coordinatesFor(selectedAssignment);
      if (c) return c;
    }
    return DAKAR_CENTER;
  }, [userLocation, selectedAssignment]);

  const counts = useMemo(() => {
    const result: Record<MapFilter, number> = {
      ALL: 0,
      ACTION: 0,
      IN_PROGRESS: 0,
      TO_VERIFY: 0,
      RESOLVED: 0,
    };
    for (const assignment of teamFiltered) {
      const state = missionState(assignment, latestByAssignment.get(assignment.idAffectation));
      if (state === 'REFUSED') continue;
      result.ALL += 1;
      if (state === 'TO_ACCEPT' || state === 'TO_START' || state === 'RESTART') result.ACTION += 1;
      if (state === 'IN_PROGRESS') result.IN_PROGRESS += 1;
      if (state === 'TO_VERIFY') result.TO_VERIFY += 1;
      if (state === 'RESOLVED') result.RESOLVED += 1;
    }
    return result;
  }, [teamFiltered, latestByAssignment]);

  function openMission(assignment: TeamAssignment) {
    tapHaptic();
    router.push({
      pathname: '/(agent)/missions/[id]',
      params: { id: assignment.idAffectation, teamId: assignment.idEquipe },
    });
  }

  async function openExternalNavigation(assignment: TeamAssignment) {
    const coordinate = coordinatesFor(assignment);
    if (!coordinate) return;
    const { latitude, longitude } = coordinate;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Carte indisponible', 'Impossible d’ouvrir l’itinéraire sur cet appareil.');
    }
  }

  return (
    <View className="flex-1 bg-[#F4F6F4]">
      {/* Top Header + Filter Chips */}
      <View
        className="border-b border-line-subtle bg-white px-5 pb-3"
        style={{ paddingTop: Math.max(insets.top + 8, 44) }}
      >
        <View className="flex-row items-center justify-between">
          <View>
            <Text style={{ fontFamily: FONTS.display, fontSize: 20, color: COLORS.ink900 }}>
              Carte des missions
            </Text>
            <Text className="text-[11px] text-ink-500">
              {located.length} localisée(s) • {withoutCoordinates.length} sans GPS
            </Text>
          </View>
          <View className="flex-row items-center gap-2">
            {withoutCoordinates.length > 0 ? (
              <Pressable
                onPress={() => setShowUnlocatedSheet((v) => !v)}
                className="flex-row items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2"
              >
                <AppIcon name="alertTriangle" size={13} color="#B45309" />
                <Text className="text-[11px] font-extrabold text-amber-900">
                  {withoutCoordinates.length} sans GPS
                </Text>
              </Pressable>
            ) : null}
            <TouchableOpacity
              onPress={() => void load()}
              className="h-9 w-9 items-center justify-center rounded-xl border border-line-subtle bg-surface-base"
            >
              {loading ? (
                <ActivityIndicator size="small" color={COLORS.forest} />
              ) : (
                <AppIcon name="refresh" size={16} color={COLORS.forest} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Team Switcher */}
        {teams.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, paddingTop: 10 }}
          >
            <TouchableOpacity
              onPress={() => setSelectedTeamId('ALL')}
              className={`rounded-full px-3.5 py-1.5 ${
                selectedTeamId === 'ALL'
                  ? 'bg-brand-forest'
                  : 'border border-line-strong bg-surface-base'
              }`}
            >
              <Text
                className={`text-[11px] ${
                  selectedTeamId === 'ALL'
                    ? 'font-extrabold text-white'
                    : 'font-semibold text-ink-700'
                }`}
              >
                Toutes ({assignments.length})
              </Text>
            </TouchableOpacity>
            {teams.map((t) => {
              const isSel = selectedTeamId === t.idEquipe;
              return (
                <TouchableOpacity
                  key={t.idEquipe}
                  onPress={() => setSelectedTeamId(t.idEquipe)}
                  className={`rounded-full px-3.5 py-1.5 ${
                    isSel ? 'bg-brand-forest' : 'border border-line-strong bg-surface-base'
                  }`}
                >
                  <Text
                    className={`text-[11px] ${
                      isSel ? 'font-extrabold text-white' : 'font-semibold text-ink-700'
                    }`}
                  >
                    {t.nomEquipe}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Status Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6, paddingTop: 8 }}
        >
          {mapFilters.map((mf) => {
            const active = filter === mf.key;
            return (
              <TouchableOpacity
                key={mf.key}
                onPress={() => {
                  tapHaptic();
                  setFilter(mf.key);
                }}
                className={`rounded-full px-3 py-1.5 ${
                  active ? 'bg-brand-pine' : 'border border-line-subtle bg-surface-base'
                }`}
              >
                <Text
                  className={`text-[11px] ${
                    active ? 'font-extrabold text-white' : 'font-semibold text-ink-600'
                  }`}
                >
                  {mf.label} ({counts[mf.key]})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {error ? (
        <View className="px-4 pt-3">
          <FeedbackBanner tone="error" message={error} />
        </View>
      ) : null}

      {/* Unlocated missions drawer if toggled */}
      {showUnlocatedSheet && withoutCoordinates.length > 0 ? (
        <View
          className="mx-3 mt-3 max-h-48 rounded-2xl border border-amber-200 bg-white p-3.5"
          style={CARD_SHADOW}
        >
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-xs font-extrabold text-ink-900">
              Missions sans coordonnées GPS ({withoutCoordinates.length})
            </Text>
            <Pressable onPress={() => setShowUnlocatedSheet(false)}>
              <AppIcon name="close" size={16} color={COLORS.ink400} />
            </Pressable>
          </View>
          <ScrollView>
            {withoutCoordinates.map((a) => (
              <TouchableOpacity
                key={a.idAffectation}
                onPress={() => openMission(a)}
                className="flex-row items-center justify-between border-t border-line-subtle py-2.5"
              >
                <View className="min-w-0 flex-1 pr-2">
                  <Text className="text-xs font-bold text-ink-900" numberOfLines={1}>
                    {a.contenuDossier.dossier.referenceDossier} •{' '}
                    {a.contenuDossier.typeDechet.libelle}
                  </Text>
                  <Text className="text-[11px] text-ink-500" numberOfLines={1}>
                    {a.contenuDossier.dossier.descriptionLocalisation || 'Repère textuel manquant'}
                  </Text>
                </View>
                <AppIcon name="chevronRight" size={16} color={COLORS.forest} />
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* REAL INTERACTIVE AGENT MAP */}
      <View
        className="flex-1 p-3 relative"
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height) - 24;
          if (h > 200) setMapHeight(h);
        }}
      >
        <InteractiveMap
          center={mapCenter}
          zoom={12}
          height={mapHeight}
          fitMarkers={!userLocation && mapMarkers.length > 0}
          markers={mapMarkers}
          selectedMarkerId={selectedAssignment?.idAffectation ?? null}
          userLocation={userLocation}
          onSelectMarker={(id) => setSelectedMissionId(id)}
          onRequestGps={() => void locateAgent()}
          gpsLoading={gpsBusy}
          accessibilityLabel="Carte interactive des missions terrain"
        />

        {/* Selected Mission Floating Bottom Card */}
        {selectedAssignment ? (
          (() => {
            const state = missionState(
              selectedAssignment,
              latestByAssignment.get(selectedAssignment.idAffectation),
            );
            const presentation = missionPresentation(state);
            const coords = coordinatesFor(selectedAssignment);
            return (
              <View
                style={{
                  position: 'absolute',
                  bottom: 22,
                  left: 22,
                  right: 22,
                  borderRadius: 24,
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: '#E4EBE6',
                  padding: 16,
                  ...CARD_SHADOW,
                }}
              >
                <View className="flex-row items-center justify-between">
                  <StatusBadge label={presentation.label} tone={presentation.tone} />
                  <Text className="font-mono text-[11px] font-bold text-ink-400">
                    {selectedAssignment.contenuDossier.dossier.referenceDossier}
                  </Text>
                </View>

                <Text
                  style={{
                    fontFamily: FONTS.heading,
                    fontSize: 16,
                    color: COLORS.ink900,
                    marginTop: 8,
                  }}
                  numberOfLines={1}
                >
                  {selectedAssignment.contenuDossier.typeDechet.libelle}
                </Text>

                <View className="mt-1 flex-row items-center gap-1.5">
                  <AppIcon name="pin" size={13} color={COLORS.forest} />
                  <Text className="flex-1 text-xs text-ink-500" numberOfLines={1}>
                    {selectedAssignment.contenuDossier.dossier.descriptionLocalisation ||
                      (coords
                        ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
                        : 'Secteur affecté')}
                  </Text>
                </View>

                <View className="mt-3.5 flex-row gap-2.5">
                  <TouchableOpacity
                    onPress={() => openMission(selectedAssignment)}
                    className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-base py-2.5"
                  >
                    <AppIcon name="list" size={14} color={COLORS.ink900} />
                    <Text className="text-xs font-extrabold text-ink-900">Détails</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void openExternalNavigation(selectedAssignment)}
                    className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-brand-forest py-2.5"
                  >
                    <AppIcon name="navigation" size={14} color="#FFFFFF" />
                    <Text className="text-xs font-extrabold text-white">Itinéraire</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })()
        ) : !loading ? (
          <View
            style={{
              position: 'absolute',
              bottom: 24,
              left: 24,
              right: 24,
              borderRadius: 20,
              backgroundColor: 'rgba(255,255,255,0.95)',
              borderWidth: 1,
              borderColor: '#E4EBE6',
              padding: 14,
              alignItems: 'center',
              ...CARD_SHADOW,
            }}
          >
            <Text className="text-xs font-bold text-ink-700">
              Aucune mission géolocalisée pour ce filtre
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
