import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getAgentAssignmentBrief,
  getAgentProfile,
  getInterventionPhotoUrl,
  listMyTeams,
  listTeamAssignments,
  listTeamInterventions,
  respondToAssignment,
  startIntervention,
  submitIntervention,
  uploadInterventionPhoto,
  type AgentTeam,
  type AssignmentBrief,
  type MobileAgentProfile,
  type TeamAssignment,
  type TeamIntervention,
  type TeamInterventionPhoto,
} from '../../../src/features/interventions/agent-api';
import { dateLabel } from '../../../src/features/reports/report-format';
import {
  clearMobileDraft,
  deleteMobileDraftPhoto,
  loadMobileDraft,
  persistMobileDraftPhoto,
  saveMobileDraft,
} from '../../../src/features/drafts/mobile-draft-storage';
import {
  captureMobilePhoto,
  pickMobilePhotos,
  type PreparedMobilePhoto,
} from '../../../src/features/media/mobile-media';
import { FeedbackBanner, type FeedbackTone } from '../../../src/ui/FeedbackBanner';
import { AppIcon } from '../../../src/ui/Icon';
import { InteractiveMap } from '../../../src/ui/InteractiveMap';
import { toValidCoordinates } from '../../../src/features/map/coordinates';
import { StatusBadge, type StatusTone } from '../../../src/ui/StatusBadge';
import { successHaptic, tapHaptic } from '../../../src/ui/haptics';
import { CARD_SHADOW, COLORS, FONTS } from '../../../src/ui/theme';

type LoadedInterventionPhoto = TeamInterventionPhoto & { signedUrl: string };

interface AgentMissionDraft {
  refusalReason: string;
  result: 'TERMINEE' | 'PARTIELLE' | 'IMPOSSIBLE';
  report: string;
  exceptionReason: string;
  proof: PreparedMobilePhoto | null;
  proofContext: 'AVANT_INTERVENTION' | 'APRES_INTERVENTION';
  proofDescription: string;
}

function estimateLabel(value: string | null, unit: string | null = null): string {
  if (value === null) return 'Non renseignée';
  const parsed = Number(value);
  const formatted = Number.isFinite(parsed)
    ? parsed.toLocaleString('fr-FR', { maximumFractionDigits: 3 })
    : value;
  return unit ? `${formatted} ${unit}` : `${formatted}`;
}

function latestFor(id: string, items: TeamIntervention[]): TeamIntervention | undefined {
  return items
    .filter((item) => item.idAffectation === id)
    .sort(
      (a, b) =>
        new Date(b.dateHeureDebut ?? 0).getTime() - new Date(a.dateHeureDebut ?? 0).getTime(),
    )[0];
}

function resultLabel(result: TeamIntervention['resultatIntervention']): string {
  if (result === 'TERMINEE') return 'Terminée';
  if (result === 'PARTIELLE') return 'Partielle';
  if (result === 'IMPOSSIBLE') return 'Impossible';
  return 'Non renseigné';
}

function statusFor(
  assignment: TeamAssignment,
  intervention: TeamIntervention | undefined,
): { label: string; tone: StatusTone } {
  if (assignment.decisionEquipe === 'EN_ATTENTE') return { label: 'À accepter', tone: 'warning' };
  if (assignment.decisionEquipe === 'REFUSEE') return { label: 'Refusée', tone: 'danger' };
  if (!intervention) return { label: 'À démarrer', tone: 'info' };
  if (intervention.statutIntervention === 'EN_COURS') return { label: 'En cours', tone: 'brand' };
  if (intervention.verification?.etatVerification === 'REPRISE') {
    return { label: 'Reprise demandée', tone: 'warning' };
  }
  if (intervention.verification?.etatVerification === 'VALIDEE') {
    return { label: 'Validée', tone: 'success' };
  }
  return { label: 'À vérifier', tone: 'info' };
}

function nextFor(
  assignment: TeamAssignment,
  intervention: TeamIntervention | undefined,
  author: boolean,
): { title: string; body: string; tone: FeedbackTone } {
  if (assignment.decisionEquipe === 'EN_ATTENTE') {
    return {
      title: 'Répondre à l’affectation',
      body: 'Acceptez la mission pour la prendre en charge ou refusez-la avec un motif précis.',
      tone: 'warning',
    };
  }
  if (assignment.decisionEquipe === 'REFUSEE') {
    return {
      title: 'Aucune action attendue',
      body: 'Cette affectation a été refusée. Le centre organisera une nouvelle affectation.',
      tone: 'warning',
    };
  }
  if (!intervention) {
    return {
      title: 'Prêt à intervenir',
      body: 'L’affectation a été acceptée. Démarrez l’intervention dès que votre équipe est sur site.',
      tone: 'info',
    };
  }
  if (intervention.statutIntervention === 'EN_COURS') {
    return author
      ? {
          title: 'Documenter l’intervention',
          body: 'Ajoutez vos preuves photo puis transmettez le compte rendu terrain.',
          tone: 'info',
        }
      : {
          title: 'Intervention en cours',
          body: 'Démarrée par un autre équipier. Seul l’auteur initial peut soumettre le compte rendu.',
          tone: 'warning',
        };
  }
  if (intervention.verification?.etatVerification === 'REPRISE') {
    return {
      title: 'Reprise demandée',
      body:
        intervention.verification.motif ||
        'Une vérification indépendante a demandé une nouvelle intervention.',
      tone: 'warning',
    };
  }
  if (intervention.verification?.etatVerification === 'VALIDEE') {
    return {
      title: 'Résolution vérifiée',
      body: 'Le compte rendu a été validé par un vérificateur indépendant.',
      tone: 'success',
    };
  }
  return {
    title: 'Vérification en cours',
    body: 'Le compte rendu a été transmis pour contrôle et clôture.',
    tone: 'info',
  };
}

export default function AgentMissionDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; teamId: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const teamId = Array.isArray(params.teamId) ? params.teamId[0] : params.teamId;

  const [profile, setProfile] = useState<MobileAgentProfile | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const draftRestoredRef = useRef<string | null>(null);
  const [teams, setTeams] = useState<AgentTeam[]>([]);
  const [assignment, setAssignment] = useState<TeamAssignment | null>(null);
  const [brief, setBrief] = useState<AssignmentBrief | null>(null);
  const [briefLoading, setBriefLoading] = useState(true);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [intervention, setIntervention] = useState<TeamIntervention>();
  const [proofPhotos, setProofPhotos] = useState<LoadedInterventionPhoto[]>([]);
  const [refusalReason, setRefusalReason] = useState('');
  const [observation] = useState('');
  const [result, setResult] = useState<'TERMINEE' | 'PARTIELLE' | 'IMPOSSIBLE'>('TERMINEE');
  const [report, setReport] = useState('');
  const [exceptionReason, setExceptionReason] = useState('');
  const [proof, setProof] = useState<PreparedMobilePhoto | null>(null);
  const [proofContext, setProofContext] = useState<'AVANT_INTERVENTION' | 'APRES_INTERVENTION'>('AVANT_INTERVENTION');
  const [proofDescription, setProofDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const author = Boolean(
    intervention && profile && intervention.renseignePar === profile.utilisateurId,
  );
  const hasBeforeProof = intervention?.photos.some((photo) => photo.contextePhoto === 'AVANT_INTERVENTION') ?? false;
  const hasAfterProof = intervention?.photos.some((photo) => photo.contextePhoto === 'APRES_INTERVENTION') ?? false;
  const isTeamLeader = teams.some(
    (team) => team.idEquipe === teamId && team.fonction.trim().toUpperCase() === 'CHEF_EQUIPE',
  );
  const status = useMemo(
    () => (assignment ? statusFor(assignment, intervention) : null),
    [assignment, intervention],
  );
  const next = useMemo(
    () => (assignment ? nextFor(assignment, intervention, author) : null),
    [assignment, intervention, author],
  );

  const load = useCallback(async () => {
    if (!id || !teamId) {
      setError('La référence de cette mission est incomplète.');
      setLoading(false);
      setBriefLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setBrief(null);
    setBriefLoading(true);
    setBriefError(null);
    try {
      const [agent, memberships] = await Promise.all([getAgentProfile(), listMyTeams()]);
      if (!agent.roles.some((role) => role.code === 'AGENT_TERRAIN')) {
        throw new Error('Le rôle AGENT_TERRAIN est requis pour consulter cette mission.');
      }
      if (!memberships.some((team) => team.idEquipe === teamId)) {
        throw new Error('Cette équipe ne fait plus partie de vos appartenances actives.');
      }
      const [assignments, interventions] = await Promise.all([
        listTeamAssignments(teamId),
        listTeamInterventions(teamId),
      ]);
      const selected = assignments.find((item) => item.idAffectation === id);
      if (!selected) throw new Error('Cette affectation est introuvable.');
      setProfile(agent);
      setTeams(memberships);
      setAssignment(selected);

      const draftScope = 'agent-mission:' + id;
      const restoreKey = agent.utilisateurId + ':' + draftScope;
      if (draftRestoredRef.current !== restoreKey) {
        setDraftReady(false);
        const savedDraft = await loadMobileDraft<AgentMissionDraft>(agent.utilisateurId, draftScope);
        if (savedDraft) {
          setRefusalReason(savedDraft.refusalReason ?? '');
          setResult(savedDraft.result ?? 'TERMINEE');
          setReport(savedDraft.report ?? '');
          setExceptionReason(savedDraft.exceptionReason ?? '');
          setProofContext(savedDraft.proofContext ?? 'AVANT_INTERVENTION');
          setProofDescription(savedDraft.proofDescription ?? '');
          if (savedDraft.proof?.uri) {
            const proofInfo = await FileSystem.getInfoAsync(savedDraft.proof.uri).catch(() => ({ exists: false }));
            setProof(proofInfo.exists ? savedDraft.proof : null);
          } else {
            setProof(null);
          }
        }
        draftRestoredRef.current = restoreKey;
        setDraftReady(true);
      }

      try {
        const details = await getAgentAssignmentBrief(id);
        setBrief(details);
        setBriefError(null);
      } catch (briefReason) {
        setBrief(null);
        setBriefError(
          briefReason instanceof Error
            ? briefReason.message
            : 'Impossible de charger les informations du signalement.',
        );
      }

      const currentIntervention = latestFor(id, interventions);
      setIntervention(currentIntervention);
      if (currentIntervention?.photos.length) {
        const signedPhotos = await Promise.all(
          currentIntervention.photos.map(async (photo) => {
            try {
              const signed = await getInterventionPhotoUrl(
                currentIntervention.idIntervention,
                photo.idPhotoIntervention,
              );
              return { ...photo, signedUrl: signed.signedUrl };
            } catch {
              return null;
            }
          }),
        );
        setProofPhotos(
          signedPhotos.filter((photo): photo is LoadedInterventionPhoto => photo !== null),
        );
      } else {
        setProofPhotos([]);
      }
    } catch (reason) {
      setAssignment(null);
      setBrief(null);
      setBriefError(
        reason instanceof Error
          ? reason.message
          : 'Impossible de charger les informations du signalement.',
      );
      setIntervention(undefined);
      setProofPhotos([]);
      setError(reason instanceof Error ? reason.message : 'Impossible de charger la mission.');
    } finally {
      setLoading(false);
      setBriefLoading(false);
    }
  }, [id, teamId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (
      !profile?.utilisateurId ||
      !assignment ||
      !draftReady ||
      !(
        (intervention?.statutIntervention === 'EN_COURS' && author) ||
        (assignment.decisionEquipe === 'EN_ATTENTE' && isTeamLeader)
      )
    ) return;
    const timer = setTimeout(() => {
      void saveMobileDraft<AgentMissionDraft>(
        profile.utilisateurId,
        'agent-mission:' + id,
        {
          refusalReason,
          result,
          report,
          exceptionReason,
          proof,
          proofContext,
          proofDescription,
        },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [profile?.utilisateurId, assignment, draftReady, intervention?.statutIntervention, author, isTeamLeader, id, refusalReason, result, report, exceptionReason, proof, proofContext, proofDescription]);

  async function respond(decision: 'ACCEPTEE' | 'REFUSEE') {
    if (!assignment) return;
    if (!isTeamLeader) {
      setError('Seul le chef de votre équipe peut accepter ou refuser cette affectation.');
      return;
    }
    if (briefLoading || !brief) {
      setBriefError(
        'Les informations du signalement ne sont pas disponibles. Actualisez la mission avant de répondre.',
      );
      return;
    }
    if (decision === 'REFUSEE' && refusalReason.trim().length < 5) {
      setError('Un motif d’au moins 5 caractères est obligatoire pour refuser une mission.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await respondToAssignment(
        assignment.idAffectation,
        decision,
        decision === 'REFUSEE' ? refusalReason.trim() : undefined,
        observation.trim() || undefined,
      );
      successHaptic();
      setNotice(
        decision === 'ACCEPTEE'
          ? 'Affectation acceptée. Vous pouvez maintenant démarrer l’intervention.'
          : 'Affectation refusée avec motif.',
      );
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Erreur d’enregistrement.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  const canStart = Boolean(
    assignment?.decisionEquipe === 'ACCEPTEE' &&
      (!intervention ||
        (intervention.statutIntervention === 'SOUMISE' &&
          intervention.verification?.etatVerification === 'REPRISE' &&
          new Date(intervention.verification.dateVerification).getTime() >=
            new Date(intervention.dateSoumissionCompteRendu ?? 0).getTime())),
  );

  async function start() {
    if (!assignment) return;
    tapHaptic();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await startIntervention(assignment.idAffectation);
      successHaptic();
      setNotice('Intervention démarrée. Documentez les opérations sur le terrain.');
      await clearMobileDraft(profile?.utilisateurId, 'agent-mission:' + id);
      draftRestoredRef.current = null;
      setProof(null);
      setReport('');
      setExceptionReason('');
      setProofDescription('');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de démarrer l’intervention.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function chooseProof(source: 'camera' | 'gallery') {
    setPhotoBusy(true);
    setError(null);
    try {
      const selected =
        source === 'camera' ? await captureMobilePhoto() : ((await pickMobilePhotos(1))[0] ?? null);
      if (selected) {
        const stored = profile?.utilisateurId
          ? await persistMobileDraftPhoto(profile.utilisateurId, 'agent-mission:' + id, 0, selected)
          : selected;
        if (proof) await deleteMobileDraftPhoto(proof.uri);
        setProof(stored);
        if (profile?.utilisateurId) {
          await saveMobileDraft<AgentMissionDraft>(profile.utilisateurId, 'agent-mission:' + id, {
            refusalReason,
            result,
            report,
            exceptionReason,
            proof: stored,
            proofContext,
            proofDescription,
          });
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de charger la photo.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function uploadProof() {
    if (!intervention || !proof) {
      setError('Sélectionnez une photo.');
      return;
    }
    const context = proofContext;
    setPhotoBusy(true);
    setError(null);
    setNotice(null);
    try {
      await uploadInterventionPhoto(
        intervention.idIntervention,
        proof,
        context,
        proofDescription.trim() || undefined,
      );
      successHaptic();
      await deleteMobileDraftPhoto(proof.uri);
      setProof(null);
      setProofContext(context === 'AVANT_INTERVENTION' ? 'APRES_INTERVENTION' : 'AVANT_INTERVENTION');
      setProofDescription('');
      setNotice(
        context === 'AVANT_INTERVENTION'
          ? 'Photo avant intervention enregistrée.'
          : 'Photo après intervention enregistrée.',
      );
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Échec de l’envoi de la preuve.');
    } finally {
      setPhotoBusy(false);
    }
  }

  function confirmSubmit() {
    if (!intervention || !author) return;
    if (report.trim().length < 20) {
      setError('Le compte rendu doit contenir au moins 20 caractères.');
      return;
    }
    if (!hasBeforeProof || (result !== 'IMPOSSIBLE' && !hasAfterProof)) {
      setError(
        result === 'IMPOSSIBLE'
          ? 'Ajoutez au moins une photo avant intervention ou du constat initial.'
          : 'Ajoutez une photo avant et une photo après intervention avant de transmettre le compte rendu.',
      );
      return;
    }
    if (result !== 'TERMINEE' && exceptionReason.trim().length < 5) {
      setError(
        'Un motif d’exception d’au moins 5 caractères est requis si le résultat n’est pas complet.',
      );
      return;
    }
    Alert.alert(
      'Transmettre le compte rendu ?',
      'Votre rapport sera transmis au centre de contrôle pour vérification indépendante.',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Confirmer et envoyer', onPress: () => void submitReport() },
      ],
    );
  }

  async function submitReport() {
    if (!intervention || !author) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await submitIntervention(intervention.idIntervention, {
        resultatIntervention: result,
        compteRendu: report.trim(),
        ...(exceptionReason.trim() ? { motifException: exceptionReason.trim() } : {}),
      });
      successHaptic();
      setNotice('Compte rendu transmis. En attente de validation indépendante.');
      await clearMobileDraft(profile?.utilisateurId, 'agent-mission:' + id);
      draftRestoredRef.current = null;
      setDraftReady(false);
      setProof(null);
      setReport('');
      setExceptionReason('');
      setProofDescription('');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Erreur lors de la transmission.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function openNavigation() {
    const location = assignment?.contenuDossier.dossier;
    const coords = toValidCoordinates(location?.latitude, location?.longitude);
    if (!coords) {
      setError('Coordonnées GPS absentes. Utilisez le repère textuel.');
      return;
    }
    try {
      const target = encodeURIComponent(`${coords.latitude},${coords.longitude}`);
      await Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${target}`);
    } catch {
      setError('Application de cartes indisponible.');
    }
  }

  if (loading && !assignment) {
    return (
      <View className="flex-1 items-center justify-center bg-[#F4F6F4] px-8">
        <ActivityIndicator color={COLORS.forest} size="large" />
        <Text className="mt-4 text-xs font-semibold text-ink-500">Chargement de la mission…</Text>
      </View>
    );
  }

  if (!assignment) {
    return (
      <View className="flex-1 justify-center bg-[#F4F6F4] px-6 py-10">
        <Text style={{ fontFamily: FONTS.display, fontSize: 22, color: COLORS.ink900 }}>
          Mission indisponible
        </Text>
        <Text className="mt-2 text-xs text-ink-500">
          {error ?? 'Cette mission est introuvable.'}
        </Text>
        <TouchableOpacity
          onPress={() => router.back()}
          className="mt-6 rounded-2xl bg-brand-forest py-4"
        >
          <Text className="text-center font-extrabold text-white">Retour aux missions</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const location = assignment.contenuDossier.dossier;
  const gpsCoords = toValidCoordinates(location.latitude, location.longitude);

  const options = [
    { value: 'TERMINEE' as const, label: 'Terminée' },
    { value: 'PARTIELLE' as const, label: 'Partielle' },
    { value: 'IMPOSSIBLE' as const, label: 'Impossible' },
  ];

  return (
    <View className="flex-1 bg-[#F4F6F4]">
      {/* Header */}
      <View
        className="flex-row items-center justify-between border-b border-line-subtle bg-white px-5 pb-3.5"
        style={{ paddingTop: Math.max(insets.top + 8, 44) }}
      >
        <TouchableOpacity onPress={() => router.back()} className="flex-row items-center gap-2.5">
          <View className="h-9 w-9 items-center justify-center rounded-xl bg-surface-base border border-line-subtle">
            <AppIcon name="back" size={16} color={COLORS.ink900} />
          </View>
          <Text style={{ fontFamily: FONTS.heading, fontSize: 16, color: COLORS.ink900 }}>
            Détail de mission
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => void load()}
          className="h-9 w-9 items-center justify-center rounded-xl bg-surface-base border border-line-subtle"
        >
          <AppIcon name="refresh" size={16} color={COLORS.forest} />
        </TouchableOpacity>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 56 }}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void load()}
            tintColor={COLORS.forest}
          />
        }
      >
        {/* Hero Card */}
        <LinearGradient
          colors={['#08241B', '#0A2E23', '#115E46']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: 26, padding: 20, ...CARD_SHADOW }}
        >
          <Text className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-300">
            Dossier d’intervention
          </Text>
          <Text style={{ fontFamily: FONTS.display, fontSize: 22, color: '#FFFFFF', marginTop: 4 }}>
            {location.referenceDossier}
          </Text>
          <Text className="mt-1 text-xs font-semibold text-emerald-100">
            {assignment.contenuDossier.typeDechet.libelle} • {assignment.equipe.nomEquipe}
          </Text>
          <View className="mt-4 flex-row flex-wrap gap-2">
            {status ? <StatusBadge label={status.label} tone={status.tone} /> : null}
            <StatusBadge
              label={
                assignment.decisionEquipe === 'ACCEPTEE'
                  ? 'Acceptée'
                  : assignment.decisionEquipe === 'REFUSEE'
                    ? 'Refusée'
                    : 'En attente'
              }
              tone={
                assignment.decisionEquipe === 'ACCEPTEE'
                  ? 'success'
                  : assignment.decisionEquipe === 'REFUSEE'
                    ? 'danger'
                    : 'warning'
              }
            />
          </View>
        </LinearGradient>

        {error ? (
          <View className="mt-4">
            <FeedbackBanner tone="error" message={error} />
          </View>
        ) : null}
        {notice ? (
          <View className="mt-4">
            <FeedbackBanner tone="success" message={notice} />
          </View>
        ) : null}
        {next ? (
          <View className="mt-4">
            <FeedbackBanner tone={next.tone} title={next.title} message={next.body} />
          </View>
        ) : null}

        {/* EMBEDDED INTERACTIVE MINI-MAP & NAVIGATION */}
        <View
          className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
          style={CARD_SHADOW}
        >
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-1 pr-2">
              <Text className="text-sm font-extrabold text-ink-900">Site d’intervention</Text>
              <Text className="mt-0.5 text-xs text-ink-500">
                {location.descriptionLocalisation || 'Repère textuel non spécifié'}
              </Text>
            </View>
            {gpsCoords ? <StatusBadge label="GPS actif" tone="success" /> : null}
          </View>

          {gpsCoords ? (
            <View className="mb-3">
              <InteractiveMap
                center={gpsCoords}
                zoom={15}
                height={185}
                showFitButton={false}
                markers={[
                  {
                    id: assignment.idAffectation,
                    latitude: gpsCoords.latitude,
                    longitude: gpsCoords.longitude,
                    tone: 'emerald',
                  },
                ]}
                accessibilityLabel="Carte de localisation de la mission"
              />
            </View>
          ) : null}

          <TouchableOpacity
            onPress={() => void openNavigation()}
            disabled={!gpsCoords}
            className="flex-row items-center justify-center gap-2 rounded-2xl border border-eco-100 bg-brand-mist py-3 disabled:opacity-50"
          >
            <AppIcon name="navigation" size={16} color={COLORS.forest} />
            <Text className="text-xs font-extrabold text-brand-forest">
              Ouvrir l’itinéraire GPS
            </Text>
          </TouchableOpacity>
        </View>

        {/* REPORT CONTEXT BRIEF */}
        <View
          className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
          style={CARD_SHADOW}
        >
          <Text className="text-sm font-extrabold text-ink-900">Détails du signalement source</Text>
          {briefLoading ? (
            <View className="mt-4 flex-row items-center gap-2">
              <ActivityIndicator color={COLORS.forest} size="small" />
              <Text className="text-xs text-ink-500">Chargement des informations…</Text>
            </View>
          ) : briefError ? (
            <View className="mt-3">
              <FeedbackBanner tone="error" message={briefError} />
              <TouchableOpacity
                onPress={() => void load()}
                className="mt-3 rounded-xl border border-line-strong bg-white px-4 py-3"
              >
                <Text className="text-center text-xs font-bold text-brand-forest">Réessayer</Text>
              </TouchableOpacity>
            </View>
          ) : brief ? (
            <>
              <View className="mt-3 flex-row items-center justify-between">
                <Text className="text-sm font-extrabold text-ink-900">
                  {brief.contenuDossier.typeDechet.libelle}
                </Text>
                <StatusBadge label={`Priorité ${brief.dossier.priorite}`} tone="info" />
              </View>

              <View className="mt-3 flex-row gap-2.5">
                <View className="flex-1 rounded-2xl bg-surface-base p-3 border border-line-subtle">
                  <Text className="text-[10px] font-bold uppercase text-ink-400">Quantité</Text>
                  <Text className="mt-1 text-sm font-extrabold text-ink-900">
                    {estimateLabel(
                      brief.contenuDossier.quantiteEstimee,
                      brief.contenuDossier.uniteQuantite,
                    )}
                  </Text>
                </View>
                <View className="flex-1 rounded-2xl bg-surface-base p-3 border border-line-subtle">
                  <Text className="text-[10px] font-bold uppercase text-ink-400">Volume</Text>
                  <Text className="mt-1 text-sm font-extrabold text-ink-900">
                    {estimateLabel(brief.contenuDossier.volumeEstime)}
                  </Text>
                </View>
              </View>

              {brief.contenuDossier.remarque ? (
                <View className="mt-3 rounded-2xl bg-surface-base p-3 border border-line-subtle">
                  <Text className="text-xs font-bold text-ink-700">Consigne</Text>
                  <Text className="mt-1 text-xs leading-5 text-ink-600">
                    {brief.contenuDossier.remarque}
                  </Text>
                </View>
              ) : null}

              <View className="mt-4 border-t border-line-subtle pt-4">
                <Text className="text-xs leading-5 text-ink-600">
                  {brief.dossier.descriptionSynthese}
                </Text>
                {brief.signalements.map((reportItem, index) => (
                  <View
                    key={reportItem.idSignalement}
                    className="mt-4 border-t border-line-subtle pt-4"
                  >
                    <Text className="text-xs font-extrabold text-ink-900">
                      Signalement {index + 1}
                      {reportItem.dateSoumission
                        ? ` • ${new Date(reportItem.dateSoumission).toLocaleDateString('fr-FR')}`
                        : ''}
                    </Text>
                    {reportItem.description ? (
                      <Text className="mt-1.5 text-xs leading-5 text-ink-600">
                        {reportItem.description}
                      </Text>
                    ) : null}
                    {reportItem.photos.length > 0 ? (
                      <View className="mt-3 gap-3">
                        {reportItem.photos.map((photo) => (
                          <View key={photo.idPhotoSignalement}>
                            <Image
                              source={{ uri: photo.signedUrl }}
                              resizeMode="cover"
                              accessibilityLabel={photo.description || 'Photo du signalement'}
                              style={{
                                width: '100%',
                                height: 180,
                                borderRadius: 16,
                                backgroundColor: '#EBF0EC',
                              }}
                            />
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </View>

        {/* TEAM DECISION */}
        {assignment.decisionEquipe === 'EN_ATTENTE' && !isTeamLeader ? (
          <View className="mt-4">
            <FeedbackBanner
              tone="warning"
              title="Décision réservée au chef d’équipe"
              message="Vous pouvez consulter les détails. Le chef d’équipe doit accepter ou refuser cette affectation."
            />
          </View>
        ) : null}

        {assignment.decisionEquipe === 'EN_ATTENTE' && isTeamLeader ? (
          <View
            className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
            style={CARD_SHADOW}
          >
            <Text className="text-sm font-extrabold text-ink-900">Répondre à l’affectation</Text>
            <Text className="mt-1 text-xs text-ink-500">
              Confirmez la prise en charge de cette mission par votre équipe.
            </Text>

            <TextInput
              value={refusalReason}
              onChangeText={setRefusalReason}
              maxLength={2000}
              multiline
              placeholder="Motif obligatoire en cas de refus…"
              placeholderTextColor={COLORS.ink400}
              className="mt-3 min-h-[70px] rounded-xl border border-line-strong bg-surface-base p-3 text-xs text-ink-900"
            />

            <View className="mt-4 flex-row gap-2.5">
              <TouchableOpacity
                onPress={() => void respond('REFUSEE')}
                disabled={busy}
                className="flex-1 rounded-2xl border border-rose-300 bg-rose-50 py-3.5"
              >
                <Text className="text-center text-xs font-extrabold text-rose-800">Refuser</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void respond('ACCEPTEE')}
                disabled={busy}
                className="flex-1 rounded-2xl bg-brand-forest py-3.5"
              >
                <Text className="text-center text-xs font-extrabold text-white">Accepter</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* START INTERVENTION */}
        {canStart ? (
          <View
            className="mt-4 rounded-3xl border border-eco-100 bg-brand-mist p-5"
            style={CARD_SHADOW}
          >
            <Text className="text-sm font-extrabold text-brand-pine">
              {intervention ? 'Démarrer la reprise' : 'Démarrer l’intervention'}
            </Text>
            <Text className="mt-1 text-xs leading-5 text-ink-700">
              Enregistrez le début de l’intervention sur site pour activer la documentation terrain.
            </Text>
            <TouchableOpacity
              onPress={() => void start()}
              disabled={busy}
              className="mt-4 flex-row items-center justify-center gap-2 rounded-2xl bg-brand-forest py-4"
            >
              <AppIcon name="play" size={16} color="#6EE7B7" />
              <Text className="text-sm font-extrabold text-white">
                {busy ? 'Démarrage…' : 'Démarrer sur place'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* IN PROGRESS FORM */}
        {intervention?.statutIntervention === 'EN_COURS' ? (
          <View
            className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
            style={CARD_SHADOW}
          >
            <Text className="text-sm font-extrabold text-ink-900">Intervention en cours</Text>
            {author ? (
              <>
                <View className="mt-4 rounded-2xl border border-dashed border-eco-400/50 bg-brand-mist/40 p-4">
                  <Text className="text-xs font-extrabold text-ink-900">
                    Preuves photo terrain obligatoires
                  </Text>
                  <Text className="mt-1 text-[11px] leading-5 text-ink-600">
                    Pour un résultat terminé ou partiel, transmettez une photo avant et une photo après. Pour une intervention impossible, le constat initial suffit.
                  </Text>
                  <View className="mt-3 flex-row gap-2">
                    <TouchableOpacity
                      onPress={() => setProofContext('AVANT_INTERVENTION')}
                      className={`flex-1 rounded-xl py-2.5 ${proofContext === 'AVANT_INTERVENTION' ? 'bg-brand-pine' : 'border border-line-strong bg-white'}`}
                    >
                      <Text className={`text-center text-xs font-bold ${proofContext === 'AVANT_INTERVENTION' ? 'text-white' : 'text-ink-800'}`}>Avant</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setProofContext('APRES_INTERVENTION')}
                      className={`flex-1 rounded-xl py-2.5 ${proofContext === 'APRES_INTERVENTION' ? 'bg-brand-pine' : 'border border-line-strong bg-white'}`}
                    >
                      <Text className={`text-center text-xs font-bold ${proofContext === 'APRES_INTERVENTION' ? 'text-white' : 'text-ink-800'}`}>Après</Text>
                    </TouchableOpacity>
                  </View>
                  <View className="mt-2 flex-row flex-wrap gap-3">
                    <Text className="text-[11px] font-semibold text-ink-600">Avant : {hasBeforeProof ? 'enregistrée' : 'manquante'}</Text>
                    <Text className="text-[11px] font-semibold text-ink-600">Après : {hasAfterProof ? 'enregistrée' : 'manquante'}</Text>
                  </View>
                  <View className="mt-2.5 flex-row gap-2">
                    <TouchableOpacity
                      onPress={() => void chooseProof('camera')}
                      disabled={photoBusy}
                      className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-brand-forest py-2.5"
                    >
                      <AppIcon name="camera" size={14} color="#FFFFFF" />
                      <Text className="text-xs font-bold text-white">Photo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void chooseProof('gallery')}
                      disabled={photoBusy}
                      className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-white py-2.5"
                    >
                      <AppIcon name="gallery" size={14} color={COLORS.ink900} />
                      <Text className="text-xs font-bold text-ink-900">Galerie</Text>
                    </TouchableOpacity>
                  </View>

                  {proof ? (
                    <View className="mt-3">
                      <Image
                        source={{ uri: proof.uri }}
                        resizeMode="cover"
                        style={{ width: '100%', height: 160, borderRadius: 12 }}
                      />
                      <Text className="mt-2 text-xs font-bold text-ink-700">
                        {proofContext === 'AVANT_INTERVENTION' ? 'Photo avant intervention' : 'Photo après intervention'}
                      </Text>
                      <TouchableOpacity
                        onPress={() => void uploadProof()}
                        disabled={photoBusy}
                        className="mt-2.5 rounded-xl bg-brand-forest py-2.5"
                      >
                        <Text className="text-center text-xs font-extrabold text-white">
                          {photoBusy ? 'Envoi…' : 'Transmettre la preuve'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>

                <View className="mt-5 border-t border-line-subtle pt-4">
                  <Text className="text-sm font-extrabold text-ink-900">
                    Compte rendu d’intervention
                  </Text>
                  <TextInput
                    value={report}
                    onChangeText={setReport}
                    maxLength={10000}
                    multiline
                    textAlignVertical="top"
                    placeholder="Détaillez les actions réalisées (min. 20 caractères)…"
                    placeholderTextColor={COLORS.ink400}
                    className="mt-2.5 min-h-[110px] rounded-xl border border-line-strong bg-surface-base p-3 text-xs text-ink-900"
                  />

                  <Text className="mt-4 text-xs font-extrabold text-ink-800">
                    Résultat constaté
                  </Text>
                  <View className="mt-2 flex-row gap-2">
                    {options.map((opt) => {
                      const sel = result === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          onPress={() => setResult(opt.value)}
                          className={`flex-1 rounded-full py-2.5 ${
                            sel ? 'bg-brand-pine' : 'border border-line-strong bg-surface-base'
                          }`}
                        >
                          <Text
                            className={`text-center text-xs ${
                              sel ? 'font-bold text-white' : 'font-semibold text-ink-700'
                            }`}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {result !== 'TERMINEE' ? (
                    <TextInput
                      value={exceptionReason}
                      onChangeText={setExceptionReason}
                      maxLength={2000}
                      multiline
                      placeholder="Motif obligatoire si partiel ou impossible…"
                      placeholderTextColor={COLORS.ink400}
                      className="mt-3 min-h-[60px] rounded-xl border border-line-strong bg-surface-base p-3 text-xs text-ink-900"
                    />
                  ) : null}

                  <TouchableOpacity
                    onPress={confirmSubmit}
                    disabled={busy}
                    className="mt-5 flex-row items-center justify-center gap-2 rounded-2xl bg-brand-forest py-4"
                  >
                    <AppIcon name="send" size={15} color="#6EE7B7" />
                    <Text className="text-center font-extrabold text-white text-sm">
                      {busy ? 'Transmission…' : 'Transmettre le compte rendu'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <Text className="mt-2 text-xs text-ink-500">
                Intervention initiée par un équipier. Seul l’auteur initial soumet le compte rendu.
              </Text>
            )}
          </View>
        ) : null}

        {proofPhotos.length > 0 ? (
          <View
            className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
            style={CARD_SHADOW}
          >
            <Text className="text-sm font-extrabold text-ink-900">Preuves photo transmises</Text>
            <View className="mt-3 gap-3">
              {proofPhotos.map((photo) => (
                <View
                  key={photo.idPhotoIntervention}
                  className="overflow-hidden rounded-2xl border border-line-subtle"
                >
                  <Image
                    source={{ uri: photo.signedUrl }}
                    resizeMode="cover"
                    style={{ width: '100%', height: 170 }}
                  />
                  <View className="p-3">
                    <Text className="text-xs font-bold text-ink-800">{photo.contextePhoto}</Text>
                    {photo.description ? (
                      <Text className="mt-1 text-xs text-ink-600">{photo.description}</Text>
                    ) : null}
                    <Text className="mt-1 text-[10px] text-ink-400">
                      Ajoutée le {dateLabel(photo.dateAjout)}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {intervention?.statutIntervention === 'SOUMISE' ? (
          <View
            className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
            style={CARD_SHADOW}
          >
            <Text className="text-sm font-extrabold text-ink-900">Compte rendu transmis</Text>
            <View className="mt-3">
              <StatusBadge
                label={`Résultat : ${resultLabel(intervention.resultatIntervention)}`}
                tone={intervention.resultatIntervention === 'TERMINEE' ? 'success' : 'warning'}
              />
            </View>
            {intervention.compteRendu ? (
              <Text className="mt-3 text-xs leading-5 text-ink-700">
                {intervention.compteRendu}
              </Text>
            ) : null}
            <Text className="mt-3 text-[10px] text-ink-400">
              Soumis le {dateLabel(intervention.dateSoumissionCompteRendu)}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
