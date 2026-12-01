import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileAuth } from '../../src/features/auth/mobile-auth-context';
import {
  listMyTeams,
  listTeamAssignments,
  listTeamInterventions,
  type TeamAssignment,
  type TeamIntervention,
} from '../../src/features/interventions/agent-api';
import { AppIcon } from '../../src/ui/Icon';
import { InteractiveMap } from '../../src/ui/InteractiveMap';
import { StatusBadge } from '../../src/ui/StatusBadge';
import { tapHaptic } from '../../src/ui/haptics';
import { toValidCoordinates } from '../../src/features/map/coordinates';
import { CARD_SHADOW, COLORS, FONTS } from '../../src/ui/theme';

export default function AgentHomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile } = useMobileAuth();
  const [assignments, setAssignments] = useState<TeamAssignment[]>([]);
  const [interventions, setInterventions] = useState<TeamIntervention[]>([]);
  const [teamCount, setTeamCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const teams = await listMyTeams();
      setTeamCount(teams.length);
      const [assignmentGroups, interventionGroups] = await Promise.all([
        Promise.all(teams.map((team) => listTeamAssignments(team.idEquipe))),
        Promise.all(teams.map((team) => listTeamInterventions(team.idEquipe))),
      ]);
      const uniqueAssignments = new Map<string, TeamAssignment>();
      const uniqueInterventions = new Map<string, TeamIntervention>();
      for (const a of assignmentGroups.flat()) uniqueAssignments.set(a.idAffectation, a);
      for (const i of interventionGroups.flat()) uniqueInterventions.set(i.idIntervention, i);
      setAssignments([...uniqueAssignments.values()]);
      setInterventions([...uniqueInterventions.values()]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de charger vos missions.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const pending = assignments.filter(
    (item) => item.etatAffectation === 'ACTIVE' && item.decisionEquipe === 'EN_ATTENTE',
  ).length;
  const inProgress = interventions.filter((item) => item.statutIntervention === 'EN_COURS').length;
  const completed = interventions.filter((item) => item.statutIntervention === 'SOUMISE').length;

  const activeAssignments = useMemo(
    () => assignments.filter((item) => item.etatAffectation === 'ACTIVE'),
    [assignments],
  );
  const nextMission = activeAssignments[0];
  const recentAssignments = activeAssignments.slice(0, 4);

  const nextCoords = useMemo(
    () =>
      nextMission
        ? toValidCoordinates(
            nextMission.contenuDossier.dossier.latitude,
            nextMission.contenuDossier.dossier.longitude,
          )
        : null,
    [nextMission],
  );

  const initials =
    [profile?.prenom?.[0], profile?.nom?.[0]].filter(Boolean).join('').toUpperCase() || 'AG';

  return (
    <View className="flex-1 bg-[#F4F6F4]">
      {/* Top Header */}
      <View
        className="flex-row items-center justify-between border-b border-line-subtle bg-white px-5 pb-3.5"
        style={{ paddingTop: Math.max(insets.top + 8, 44) }}
      >
        <View className="flex-row items-center gap-3 flex-1 pr-2">
          <View className="h-10 w-10 items-center justify-center rounded-2xl bg-brand-pine">
            <Text style={{ fontFamily: FONTS.display, fontSize: 13, color: '#FFFFFF' }}>
              {initials}
            </Text>
          </View>
          <View className="min-w-0 flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="text-sm font-extrabold text-ink-900" numberOfLines={1}>
                Bonjour{profile?.prenom ? ` ${profile.prenom}` : ''}
              </Text>
              <View className="rounded-full bg-brand-mist px-2 py-0.5 border border-eco-100">
                <Text className="text-[9px] font-extrabold uppercase text-brand-forest">
                  Terrain
                </Text>
              </View>
            </View>
            <Text className="text-[11px] text-ink-500">{teamCount} équipe(s) active(s)</Text>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Ouvrir les notifications"
            onPress={() => {
              tapHaptic();
              router.push('/notifications');
            }}
            className="h-10 w-10 items-center justify-center rounded-2xl border border-line-subtle bg-white"
          >
            <AppIcon name="bell" size={18} color={COLORS.ink900} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Ouvrir la carte des missions"
            onPress={() => {
              tapHaptic();
              router.push('/(agent)/map');
            }}
            className="h-10 w-10 items-center justify-center rounded-2xl border border-eco-100 bg-brand-mist"
          >
            <AppIcon name="map" size={18} color={COLORS.forest} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 44 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={COLORS.forest}
          />
        }
      >
        {/* Executive Dark Pine Cockpit Banner */}
        <LinearGradient
          colors={['#08241B', '#0A2E23', '#115E46']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: 28, padding: 20, ...CARD_SHADOW }}
        >
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-300">
                Pilotage terrain
              </Text>
              <Text
                style={{ fontFamily: FONTS.display, fontSize: 22, color: '#FFFFFF', marginTop: 2 }}
              >
                Mes missions
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push('/(agent)/missions')}
              className="flex-row items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 border border-white/15"
            >
              <Text className="text-[11px] font-extrabold text-white">File complète</Text>
              <AppIcon name="chevronRight" size={14} color="#6EE7B7" />
            </TouchableOpacity>
          </View>

          <View className="mt-4 flex-row gap-2.5">
            <View className="flex-1 rounded-2xl bg-white/10 px-3 py-3 border border-white/10">
              <Text style={{ fontFamily: FONTS.display, fontSize: 22, color: '#FCD34D' }}>
                {loading ? '—' : pending}
              </Text>
              <Text className="mt-0.5 text-[10px] font-bold text-white/75">À accepter</Text>
            </View>
            <View className="flex-1 rounded-2xl bg-white/10 px-3 py-3 border border-white/10">
              <Text style={{ fontFamily: FONTS.display, fontSize: 22, color: '#6EE7B7' }}>
                {loading ? '—' : inProgress}
              </Text>
              <Text className="mt-0.5 text-[10px] font-bold text-white/75">En cours</Text>
            </View>
            <View className="flex-1 rounded-2xl bg-white/10 px-3 py-3 border border-white/10">
              <Text style={{ fontFamily: FONTS.display, fontSize: 22, color: '#FFFFFF' }}>
                {loading ? '—' : completed}
              </Text>
              <Text className="mt-0.5 text-[10px] font-bold text-white/75">Soumises</Text>
            </View>
          </View>
        </LinearGradient>

        {error ? (
          <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <Text className="text-xs text-rose-800">{error}</Text>
          </View>
        ) : null}

        {/* NEXT MISSION HERO CARD WITH MINI-MAP */}
        {nextMission ? (
          <View
            className="mt-5 rounded-3xl border border-line-subtle bg-white p-5"
            style={CARD_SHADOW}
          >
            <View className="flex-row items-center justify-between">
              <StatusBadge
                label={
                  nextMission.decisionEquipe === 'EN_ATTENTE'
                    ? 'Affectation à décider'
                    : 'Prochaine mission'
                }
                tone={nextMission.decisionEquipe === 'EN_ATTENTE' ? 'warning' : 'brand'}
              />
              <Text className="font-mono text-[11px] font-bold text-ink-400">
                {nextMission.contenuDossier.dossier.referenceDossier}
              </Text>
            </View>

            <View className="mt-3.5 flex-row items-center gap-3.5">
              <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brand-mist border border-eco-100">
                <AppIcon name="truck" size={22} color={COLORS.forest} />
              </View>
              <View className="min-w-0 flex-1">
                <Text
                  style={{ fontFamily: FONTS.heading, fontSize: 16, color: COLORS.ink900 }}
                  numberOfLines={1}
                >
                  {nextMission.contenuDossier.typeDechet.libelle}
                </Text>
                <Text className="mt-0.5 text-xs text-ink-500" numberOfLines={1}>
                  {nextMission.equipe.nomEquipe} •{' '}
                  {nextMission.contenuDossier.dossier.descriptionLocalisation || 'Secteur assigné'}
                </Text>
              </View>
            </View>

            {nextCoords ? (
              <View className="mt-4">
                <InteractiveMap
                  center={nextCoords}
                  zoom={14}
                  height={165}
                  showZoomControls={false}
                  showFitButton={false}
                  markers={[
                    {
                      id: nextMission.idAffectation,
                      latitude: nextCoords.latitude,
                      longitude: nextCoords.longitude,
                      tone: nextMission.decisionEquipe === 'EN_ATTENTE' ? 'amber' : 'emerald',
                    },
                  ]}
                  onSelectMarker={() => router.push('/(agent)/map')}
                  accessibilityLabel="Localisation de la prochaine intervention"
                />
              </View>
            ) : null}

            <View className="mt-4 flex-row gap-2.5">
              <TouchableOpacity
                onPress={() => {
                  tapHaptic();
                  router.push({
                    pathname: '/(agent)/missions/[id]',
                    params: { id: nextMission.idAffectation, teamId: nextMission.idEquipe },
                  });
                }}
                className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-brand-forest py-3.5"
              >
                <Text className="text-xs font-extrabold text-white">Ouvrir la mission</Text>
                <AppIcon name="arrowRight" size={14} color="#6EE7B7" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  tapHaptic();
                  router.push('/(agent)/map');
                }}
                className="flex-row items-center justify-center gap-1.5 rounded-2xl border border-line-strong bg-surface-base px-4 py-3.5"
              >
                <AppIcon name="map" size={15} color={COLORS.forest} />
                <Text className="text-xs font-extrabold text-ink-900">Carte</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* RECENT ASSIGNMENTS */}
        <View className="mt-6 flex-row items-center justify-between">
          <Text style={{ fontFamily: FONTS.heading, fontSize: 16, color: COLORS.ink900 }}>
            Affectations actives
          </Text>
          <TouchableOpacity onPress={() => router.push('/(agent)/missions')}>
            <Text className="text-xs font-extrabold text-brand-forest">Tout voir →</Text>
          </TouchableOpacity>
        </View>

        {loading && !assignments.length ? (
          <View className="mt-6 items-center py-6">
            <ActivityIndicator size="small" color={COLORS.forest} />
            <Text className="mt-3 text-xs text-ink-500">Chargement de vos missions…</Text>
          </View>
        ) : null}

        {!loading && recentAssignments.length === 0 ? (
          <View
            className="mt-4 items-center rounded-3xl border border-line-subtle bg-white p-7"
            style={CARD_SHADOW}
          >
            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brand-mist">
              <AppIcon name="truck" size={22} color={COLORS.forest} />
            </View>
            <Text className="mt-3 text-sm font-extrabold text-ink-900">Aucune mission active</Text>
            <Text className="mt-1 text-center text-xs text-ink-500">
              Les nouvelles affectations de vos équipes s’afficheront ici.
            </Text>
          </View>
        ) : null}

        <View className="mt-3 gap-2.5">
          {recentAssignments.map((item) => (
            <TouchableOpacity
              key={item.idAffectation}
              onPress={() => {
                tapHaptic();
                router.push({
                  pathname: '/(agent)/missions/[id]',
                  params: { id: item.idAffectation, teamId: item.idEquipe },
                });
              }}
              className="flex-row items-center justify-between rounded-2xl border border-line-subtle bg-white p-4"
              style={CARD_SHADOW}
            >
              <View className="min-w-0 flex-1 pr-3">
                <View className="flex-row items-center gap-2">
                  <Text className="font-mono text-[10px] font-bold text-ink-400">
                    {item.contenuDossier.dossier.referenceDossier}
                  </Text>
                  <StatusBadge
                    label={item.decisionEquipe === 'EN_ATTENTE' ? 'À décider' : 'Acceptée'}
                    tone={item.decisionEquipe === 'EN_ATTENTE' ? 'warning' : 'success'}
                  />
                </View>
                <Text className="mt-1.5 text-sm font-extrabold text-ink-900" numberOfLines={1}>
                  {item.contenuDossier.typeDechet.libelle}
                </Text>
                <View className="mt-1 flex-row items-center gap-1">
                  <AppIcon name="pin" size={12} color={COLORS.ink400} />
                  <Text className="flex-1 text-[11px] text-ink-500" numberOfLines={1}>
                    {item.contenuDossier.dossier.descriptionLocalisation || item.equipe.nomEquipe}
                  </Text>
                </View>
              </View>
              <AppIcon name="chevronRight" size={18} color={COLORS.ink400} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
