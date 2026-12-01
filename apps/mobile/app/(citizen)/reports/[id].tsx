import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  Linking,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  answerSupplement,
  getMyReport,
  getMyReportHistory,
  getReportPhotoUrl,
  reverseGeocodeLocation,
  listReportSupplements,
  uploadReportPhoto,
  type Report,
  type ReportHistory,
  type Supplement,
} from '../../../src/features/reports/reports-api';
import { dateLabel, reportStatusLabel } from '../../../src/features/reports/report-format';
import { FeedbackBanner } from '../../../src/ui/FeedbackBanner';
import { AppIcon, type AppIconName } from '../../../src/ui/Icon';
import { InteractiveMap } from '../../../src/ui/InteractiveMap';
import { toValidCoordinates } from '../../../src/features/map/coordinates';
import { StatusBadge, type StatusTone } from '../../../src/ui/StatusBadge';
import {
  captureMobilePhoto,
  pickMobilePhotos,
  type PreparedMobilePhoto,
} from '../../../src/features/media/mobile-media';
import { CARD_SHADOW, COLORS, FONTS } from '../../../src/ui/theme';

function reportBadgeInfo(status: string): { label: string; tone: StatusTone } {
  switch (status) {
    case 'SOUMIS':
      return { label: 'Reçu / En attente', tone: 'warning' };
    case 'EN_ATTENTE_COMPLEMENT':
      return { label: 'Complément demandé', tone: 'warning' };
    case 'COMPLEMENT_REPONDU':
      return { label: 'Complément transmis', tone: 'info' };
    case 'QUALIFIE':
      return { label: 'Validé par les services', tone: 'success' };
    case 'AFFECTE':
    case 'INTERVENTION_EN_COURS':
      return { label: 'Intervention en cours', tone: 'brand' };
    case 'RESOLU':
    case 'CLOTURE':
      return { label: 'Dépôt nettoyé', tone: 'success' };
    case 'REJETE':
      return { label: 'Non retenu', tone: 'danger' };
    default:
      return { label: reportStatusLabel(status), tone: 'neutral' };
  }
}

export default function CitizenReportDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; photosFailed?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  const [report, setReport] = useState<Report | null>(null);
  const [resolvedLocationLabel, setResolvedLocationLabel] = useState<string | null>(null);
  const [resolvingLocationLabel, setResolvingLocationLabel] = useState(false);
  const localityLookupVersionRef = useRef(0);
  const [supplements, setSupplements] = useState<Supplement[]>([]);
  const [history, setHistory] = useState<ReportHistory | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [photoLinks, setPhotoLinks] = useState<Record<string, { url: string; expiresAt: number }>>(
    {},
  );
  const [photoBusy, setPhotoBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) {
      setError('Identifiant de signalement manquant.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [reportData, supplementData] = await Promise.all([
        getMyReport(id),
        listReportSupplements(id),
      ]);
      setReport(reportData);
      setSupplements(supplementData.demandes);

      const localityVersion = ++localityLookupVersionRef.current;
      const savedLocality = reportData.descriptionLocalisation?.trim();
      setResolvedLocationLabel(savedLocality || null);
      const locationCoordinates = toValidCoordinates(reportData.latitude, reportData.longitude);
      if (!savedLocality && locationCoordinates) {
        setResolvingLocationLabel(true);
        void reverseGeocodeLocation(
          locationCoordinates.latitude,
          locationCoordinates.longitude,
        )
          .then((result) => {
            if (localityVersion === localityLookupVersionRef.current) {
              setResolvedLocationLabel(result.label);
            }
          })
          .catch(() => {
            // Coordinates stay on the map; never show raw GPS values as the address.
          })
          .finally(() => {
            if (localityVersion === localityLookupVersionRef.current) {
              setResolvingLocationLabel(false);
            }
          });
      } else {
        setResolvingLocationLabel(false);
      }

      if (reportData.photos.length > 0) {
        for (const p of reportData.photos) {
          try {
            const result = await getReportPhotoUrl(id, p.idPhotoSignalement);
            setPhotoLinks((curr) => ({
              ...curr,
              [p.idPhotoSignalement]: {
                url: result.signedUrl,
                expiresAt: Date.now() + result.expiresInSeconds * 1000,
              },
            }));
          } catch {
            // Load on demand
          }
        }
      }

      try {
        setHistory(await getMyReportHistory(id));
      } catch {
        // Fallback timeline
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de charger ce signalement.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function uploadSelectedPhotos(photos: PreparedMobilePhoto[]) {
    if (!id || !photos.length) return;
    setPhotoBusy(true);
    setError(null);
    setNotice(null);
    let failed = 0;
    for (const p of photos) {
      try {
        await uploadReportPhoto(id, p);
      } catch {
        failed += 1;
      }
    }
    await load();
    setPhotoBusy(false);
    setNotice(
      failed
        ? `${failed} photo(s) n’ont pas été envoyées.`
        : `${photos.length} photo(s) ajoutée(s) avec succès.`,
    );
  }

  async function takePhoto() {
    setPhotoBusy(true);
    try {
      if ((report?.photos.length ?? 0) >= 3) {
        setError('Maximum 3 photos par signalement.');
        return;
      }
      const photo = await captureMobilePhoto();
      if (photo) await uploadSelectedPhotos([photo]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Erreur lors de la capture.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function choosePhotoGallery() {
    setPhotoBusy(true);
    try {
      const remaining = Math.max(0, 3 - (report?.photos.length ?? 0));
      if (remaining <= 0) {
        setError('Maximum 3 photos par signalement.');
        return;
      }
      const photos = await pickMobilePhotos(remaining);
      if (photos.length) await uploadSelectedPhotos(photos);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Erreur lors du choix de photos.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function openPrivatePhoto(photoId: string) {
    if (!id) return;
    setPhotoBusy(true);
    try {
      const result = await getReportPhotoUrl(id, photoId);
      setPhotoLinks((current) => ({
        ...current,
        [photoId]: {
          url: result.signedUrl,
          expiresAt: Date.now() + result.expiresInSeconds * 1000,
        },
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Photo inaccessible.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function sendAnswer(demand: Supplement) {
    const contenu = answers[demand.idDemande]?.trim() ?? '';
    if (contenu.length < 10 || contenu.length > 4000) {
      setError('La réponse doit comporter entre 10 et 4000 caractères.');
      return;
    }
    setBusyId(demand.idDemande);
    setError(null);
    try {
      await answerSupplement(id!, demand.idDemande, contenu);
      setAnswers((c) => ({ ...c, [demand.idDemande]: '' }));
      setNotice('Votre réponse a été transmise au service.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Erreur de transmission.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !report) {
    return (
      <View className="flex-1 items-center justify-center bg-[#F4F6F4]">
        <ActivityIndicator size="large" color={COLORS.forest} />
        <Text className="mt-4 text-sm font-semibold text-ink-500">Chargement du signalement…</Text>
      </View>
    );
  }

  if (!report) {
    return (
      <View className="flex-1 justify-center bg-[#F4F6F4] px-6 py-10">
        <Text style={{ fontFamily: FONTS.display, fontSize: 22, color: COLORS.ink900 }}>
          Signalement introuvable
        </Text>
        <Text className="mt-2 text-sm text-ink-500">
          {error ?? 'Ce signalement est inaccessible.'}
        </Text>
        <TouchableOpacity
          onPress={() => router.replace('/(citizen)/reports')}
          className="mt-6 rounded-2xl bg-brand-forest py-4"
        >
          <Text className="text-center font-extrabold text-white">Retour à mes signalements</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const badge = reportBadgeInfo(report.statutSignalement);
  const firstPhoto = report.photos[0];
  const firstPhotoUrl = firstPhoto ? photoLinks[firstPhoto.idPhotoSignalement]?.url : null;
  const displayTitle = report.contenus[0]?.typeDechet.libelle ?? 'Dépôt sauvage';
  const coords = toValidCoordinates(report.latitude, report.longitude);
  const locationLabel =
    report.descriptionLocalisation?.trim() ||
    resolvedLocationLabel ||
    (resolvingLocationLabel
      ? 'Recherche de la rue ou du quartier…'
      : coords
        ? 'Position GPS enregistrée'
        : 'Non géolocalisé');

  const isStage2Done = [
    'QUALIFIE',
    'AFFECTE',
    'INTERVENTION_EN_COURS',
    'RESOLU',
    'CLOTURE',
  ].includes(report.statutSignalement);
  const isStage3Active = ['AFFECTE', 'INTERVENTION_EN_COURS'].includes(report.statutSignalement);
  const isStage3Done = ['RESOLU', 'CLOTURE'].includes(report.statutSignalement);
  const isStage4Done = ['RESOLU', 'CLOTURE'].includes(report.statutSignalement);

  const steps: Array<{
    title: string;
    subtitle: string;
    done: boolean;
    active?: boolean;
    icon: AppIconName;
  }> = [
    {
      title: 'Signalement envoyé',
      subtitle: dateLabel(report.dateSoumission),
      done: true,
      icon: 'check',
    },
    {
      title: 'Validé par les services',
      subtitle: isStage2Done
        ? 'Qualification et catégorisation approuvées'
        : 'En cours d’examen administratif',
      done: isStage2Done,
      icon: isStage2Done ? 'check' : 'clock',
    },
    {
      title: 'Équipe sur le terrain',
      subtitle: isStage3Active
        ? 'Intervention de propreté en cours'
        : isStage3Done
          ? 'Intervention réalisée'
          : 'Planification en cours',
      done: isStage3Done,
      active: isStage3Active,
      icon: 'truck',
    },
    {
      title: 'Dépôt nettoyé',
      subtitle: isStage4Done ? 'Espace public remis en état' : 'En attente de clôture',
      done: isStage4Done,
      icon: 'sparkles',
    },
  ];

  return (
    <View className="flex-1 bg-[#F4F6F4]">
      {/* Header */}
      <View
        className="flex-row items-center justify-between border-b border-line-subtle bg-white px-5 pb-3.5"
        style={{ paddingTop: Math.max(insets.top + 8, 44) }}
      >
        <TouchableOpacity
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace('/(citizen)/reports')
          }
          className="h-10 w-10 items-center justify-center rounded-2xl bg-surface-base border border-line-subtle"
        >
          <AppIcon name="back" size={18} color={COLORS.ink900} />
        </TouchableOpacity>
        <Text style={{ fontFamily: FONTS.heading, fontSize: 16, color: COLORS.ink900 }}>
          Suivi du signalement
        </Text>
        <TouchableOpacity
          onPress={() => void load()}
          className="h-10 w-10 items-center justify-center rounded-2xl bg-surface-base border border-line-subtle"
        >
          <AppIcon name="refresh" size={17} color={COLORS.forest} />
        </TouchableOpacity>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 48 }}
      >
        {notice ? (
          <View className="mb-4">
            <FeedbackBanner tone="success" message={notice} />
          </View>
        ) : null}
        {error ? (
          <View className="mb-4">
            <FeedbackBanner tone="error" message={error} />
          </View>
        ) : null}

        {/* HERO SUMMARY CARD */}
        <View className="rounded-3xl border border-line-subtle bg-white p-4" style={CARD_SHADOW}>
          <View className="flex-row items-center gap-3.5">
            {firstPhotoUrl ? (
              <Image
                source={{ uri: firstPhotoUrl }}
                resizeMode="cover"
                style={{ width: 86, height: 86, borderRadius: 18 }}
              />
            ) : (
              <View className="h-[86px] w-[86px] items-center justify-center rounded-2xl bg-brand-mist border border-eco-100">
                <AppIcon name="camera" size={26} color={COLORS.forest} />
              </View>
            )}
            <View className="min-w-0 flex-1">
              <Text className="font-mono text-[11px] font-bold text-ink-400">
                #IS-{report.idSignalement.slice(0, 8).toUpperCase()}
              </Text>
              <Text
                style={{ fontFamily: FONTS.heading, fontSize: 17, color: COLORS.ink900 }}
                numberOfLines={1}
              >
                {displayTitle}
              </Text>
              <Text className="mt-1 text-xs text-ink-500" numberOfLines={2}>
                {report.description || locationLabel || 'Signalement citoyen'}
              </Text>
              <View className="mt-2.5">
                <StatusBadge label={badge.label} tone={badge.tone} />
              </View>
            </View>
          </View>
        </View>

        {/* STEPPER */}
        <View
          className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
          style={CARD_SHADOW}
        >
          <Text className="text-sm font-extrabold text-ink-900">Avancement du dossier</Text>
          <View className="mt-4">
            {steps.map((step, idx) => {
              const last = idx === steps.length - 1;
              return (
                <View key={step.title} className="flex-row">
                  <View className="mr-3.5 items-center">
                    <View
                      className={`h-8 w-8 items-center justify-center rounded-full ${
                        step.done
                          ? 'bg-brand-forest'
                          : step.active
                            ? 'bg-sky-600'
                            : 'bg-surface-muted border border-line-strong'
                      }`}
                    >
                      <AppIcon
                        name={step.icon}
                        size={15}
                        color={step.done || step.active ? '#FFFFFF' : COLORS.ink400}
                        strokeWidth={2.4}
                      />
                    </View>
                    {!last ? (
                      <View
                        className={`w-0.5 flex-1 min-h-[28px] ${
                          step.done ? 'bg-brand-forest' : 'bg-line-subtle'
                        }`}
                      />
                    ) : null}
                  </View>
                  <View className={`flex-1 ${last ? '' : 'pb-4'}`}>
                    <Text
                      className={`text-sm font-extrabold ${
                        step.active ? 'text-sky-700' : step.done ? 'text-ink-900' : 'text-ink-400'
                      }`}
                    >
                      {step.title}
                    </Text>
                    <Text className="mt-0.5 text-xs text-ink-500">{step.subtitle}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* TIMELINE FROM API IF AVAILABLE */}
        {history?.events && history.events.length > 0 ? (
          <View
            className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
            style={CARD_SHADOW}
          >
            <Text className="text-sm font-extrabold text-ink-900">Historique détaillé</Text>
            <View className="mt-3 gap-2.5">
              {history.events.slice(0, 5).map((ev) => (
                <View
                  key={ev.id}
                  className="flex-row items-center justify-between border-t border-line-subtle pt-2.5"
                >
                  <Text className="flex-1 text-xs font-semibold text-ink-700 pr-2">{ev.title}</Text>
                  <Text className="text-[10px] text-ink-400">{dateLabel(ev.occurredAt)}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* EMBEDDED INTERACTIVE MINI-MAP */}
        <View
          className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
          style={CARD_SHADOW}
        >
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-1 pr-2">
              <Text className="text-sm font-extrabold text-ink-900">Localisation</Text>
              <Text className="mt-0.5 text-xs text-ink-500">
                {locationLabel}
              </Text>
            </View>
            {coords ? <StatusBadge label="GPS enregistré" tone="success" /> : null}
          </View>

          {coords ? (
            <>
              <InteractiveMap
                center={coords}
                zoom={15}
                height={180}
                showFitButton={false}
                markers={[
                  {
                    id: report.idSignalement,
                    latitude: coords.latitude,
                    longitude: coords.longitude,
                    tone: 'emerald',
                  },
                ]}
                accessibilityLabel="Carte de localisation du signalement"
              />
              <TouchableOpacity
                onPress={() => {
                  const url = `https://www.google.com/maps/search/?api=1&query=${coords.latitude},${coords.longitude}`;
                  void Linking.openURL(url);
                }}
                className="mt-3 flex-row items-center justify-center gap-2 rounded-2xl border border-eco-100 bg-brand-mist py-3"
              >
                <AppIcon name="navigation" size={15} color={COLORS.forest} />
                <Text className="text-xs font-extrabold text-brand-forest">
                  Ouvrir dans l’application GPS
                </Text>
              </TouchableOpacity>
            </>
          ) : null}
        </View>

        {/* PHOTOS */}
        <View
          className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
          style={CARD_SHADOW}
        >
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-extrabold text-ink-900">
              Photos ({report.photos.length}/3)
            </Text>
            {report.photos.length < 3 ? (
              <View className="flex-row gap-2">
                <TouchableOpacity
                  onPress={() => void takePhoto()}
                  disabled={photoBusy}
                  className="flex-row items-center gap-1 rounded-xl bg-brand-forest px-3 py-1.5"
                >
                  <AppIcon name="camera" size={13} color="#FFFFFF" />
                  <Text className="text-[11px] font-bold text-white">Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void choosePhotoGallery()}
                  disabled={photoBusy}
                  className="flex-row items-center gap-1 rounded-xl border border-line-strong bg-white px-3 py-1.5"
                >
                  <AppIcon name="gallery" size={13} color={COLORS.ink900} />
                </TouchableOpacity>
              </View>
            ) : null}
          </View>

          <View className="mt-3.5 gap-3">
            {report.photos.map((p) => {
              const link = photoLinks[p.idPhotoSignalement];
              const active = link && link.expiresAt > Date.now() ? link : null;
              return (
                <View
                  key={p.idPhotoSignalement}
                  className="overflow-hidden rounded-2xl border border-line-subtle bg-surface-base p-3"
                >
                  {active ? (
                    <Image
                      source={{ uri: active.url }}
                      resizeMode="cover"
                      style={{ width: '100%', height: 180, borderRadius: 12 }}
                    />
                  ) : (
                    <View className="h-28 items-center justify-center rounded-xl bg-surface-muted">
                      <TouchableOpacity
                        onPress={() => void openPrivatePhoto(p.idPhotoSignalement)}
                        className="rounded-xl bg-brand-forest px-4 py-2"
                      >
                        <Text className="text-xs font-bold text-white">Afficher la photo</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  <Text className="mt-2 text-xs font-medium text-ink-500">
                    {p.description || 'Photo jointe'} • {dateLabel(p.dateAjout)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* SUPPLEMENTS */}
        {supplements.length > 0 ? (
          <View
            className="mt-4 rounded-3xl border border-amber-200 bg-amber-50/50 p-5"
            style={CARD_SHADOW}
          >
            <Text className="text-sm font-extrabold text-amber-950">
              Demande de précision des services
            </Text>
            {supplements.map((demand) => (
              <View
                key={demand.idDemande}
                className="mt-3 rounded-2xl bg-white p-4 border border-amber-200"
              >
                <Text className="text-xs font-bold text-ink-900">{demand.motif}</Text>
                <Text className="mt-1 text-[10px] text-ink-400">
                  Demandé le {dateLabel(demand.dateDemande)}
                </Text>

                {demand.reponse ? (
                  <View className="mt-3 rounded-xl bg-emerald-50 p-3">
                    <Text className="text-[11px] font-bold text-emerald-950">Votre réponse :</Text>
                    <Text className="mt-1 text-xs text-emerald-900">{demand.reponse.contenu}</Text>
                  </View>
                ) : (
                  <View className="mt-3">
                    <TextInput
                      multiline
                      value={answers[demand.idDemande] ?? ''}
                      onChangeText={(val) => setAnswers((c) => ({ ...c, [demand.idDemande]: val }))}
                      placeholder="Précisez les informations demandées…"
                      placeholderTextColor={COLORS.ink400}
                      className="rounded-xl border border-line-strong bg-surface-base p-3 text-xs text-ink-900"
                    />
                    <TouchableOpacity
                      onPress={() => void sendAnswer(demand)}
                      disabled={busyId === demand.idDemande}
                      className="mt-2 rounded-xl bg-brand-forest py-2.5"
                    >
                      <Text className="text-center text-xs font-extrabold text-white">
                        {busyId === demand.idDemande ? 'Envoi…' : 'Transmettre ma réponse'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
