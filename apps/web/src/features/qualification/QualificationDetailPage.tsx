import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAuth } from '../../app/auth-context';
import { readPersistentDraft, savePersistentDraft, clearPersistentDraft } from '../../app/draft-storage';
import { FeedbackBanner, StatusBadge } from '../../components/StatusBadge';
import { LocationDisplay } from '../../components/LocationDisplay';

interface ReportContent {
  idTypeDechet: string;
  quantiteEstimee: string | null;
  volumeEstime: string | null;
  remarque: string | null;
  typeDechet: { codeType: string; libelle: string };
}
interface ReportPhoto {
  idPhotoSignalement: string;
  description: string | null;
  dateAjout: string;
  etatPublication: string;
}
interface WasteTypeOption {
  idTypeDechet: string;
  codeType: string;
  libelle: string;
  description: string | null;
}
interface Supplement {
  idDemande: string;
  dateDemande: string;
  motif: string;
  etatDemande: string;
  reponse: { dateReponse: string; contenu: string } | null;
}
interface NearbyReportPhoto {
  idPhotoSignalement: string;
  description: string | null;
  dateAjout: string;
}
interface NearbyReport {
  idSignalement: string;
  reference: string;
  statutSignalement: string;
  dateConstat: string | null;
  dateSoumission: string | null;
  description: string | null;
  descriptionLocalisation: string | null;
  precisionLocalisation: string | null;
  distanceMeters: number;
  contenus: Array<{ codeType: string; libelle: string }>;
  photos: NearbyReportPhoto[];
}
interface NearbyReportsResponse {
  radiusMeters: number;
  items: NearbyReport[];
}
interface ReportDetail {
  idSignalement: string;
  statutSignalement: string;
  dateConstat: string | null;
  dateSoumission: string | null;
  description: string | null;
  latitude: string | null;
  longitude: string | null;
  precisionLocalisation: string | null;
  descriptionLocalisation: string | null;
  utilisateur: { nom: string; prenom: string | null };
  contenus: ReportContent[];
  photos: ReportPhoto[];
  demandesComplement: Supplement[];
}
interface ContentForm {
  idTypeDechet: string;
  selected: boolean;
  quantiteEstimee: string;
  volumeEstime: string;
  remarque: string;
}
type QualificationAction = 'accept' | 'supplement' | 'reject';

interface QualificationDraft {
  contents: ContentForm[];
  pendingWasteTypeId: string;
  action: QualificationAction;
  motif: string;
}

function dateLabel(value: string | null) {
  if (!value) return 'Non renseignée';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Non renseignée'
    : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function statusTone(status: string): 'warning' | 'info' | 'neutral' {
  if (status === 'SOUMIS') return 'warning';
  if (status === 'COMPLEMENT_REPONDU') return 'info';
  return 'neutral';
}

function distanceLabel(distanceMeters: number) {
  return distanceMeters < 1000
    ? `${distanceMeters} m`
    : `${(distanceMeters / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`;
}

function displayStatus(status: string) {
  return status.replaceAll('_', ' ').toLowerCase();
}

const actions: Array<{ value: QualificationAction; label: string; description: string }> = [
  {
    value: 'accept',
    label: 'Qualifier',
    description: 'Retenir les catégories confirmées et transmettre le dossier au traitement.',
  },
  {
    value: 'supplement',
    label: 'Demander un complément',
    description: 'Demander au citoyen les informations nécessaires avant de poursuivre.',
  },
  {
    value: 'reject',
    label: 'Rejeter',
    description: 'Clore l’examen par une décision motivée de rejet.',
  },
];

export function QualificationDetailPage() {
  const { idSignalement } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [nearbyReports, setNearbyReports] = useState<NearbyReport[]>([]);
  const [selectedNearbyId, setSelectedNearbyId] = useState<string | null>(null);
  const [nearbyPhotoUrls, setNearbyPhotoUrls] = useState<Record<string, string>>({});
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [contents, setContents] = useState<ContentForm[]>([]);
  const [wasteTypes, setWasteTypes] = useState<WasteTypeOption[]>([]);
  const [pendingWasteTypeId, setPendingWasteTypeId] = useState('');
  const [action, setAction] = useState<QualificationAction>('accept');
  const [motif, setMotif] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNearby = useCallback(async (sourceId: string) => {
    setNearbyLoading(true);
    setNearbyError(null);
    setNearbyReports([]);
    setSelectedNearbyId(null);
    setNearbyPhotoUrls({});
    try {
      const response = await api.request<NearbyReportsResponse>(
        `/qualification/${sourceId}/nearby`,
      );
      setNearbyReports(response.items);
      setSelectedNearbyId((current) =>
        current && response.items.some((item) => item.idSignalement === current)
          ? current
          : response.items[0]?.idSignalement ?? null,
      );
      const entries = await Promise.all(
        response.items.flatMap((candidate) =>
          candidate.photos.map(async (photo) => {
            const key = candidate.idSignalement + ':' + photo.idPhotoSignalement;
            try {
              const result = await api.request<{ signedUrl: string }>(
                `/qualification/${candidate.idSignalement}/photos/${photo.idPhotoSignalement}/url`,
              );
              return [key, result.signedUrl] as const;
            } catch {
              return [key, ''] as const;
            }
          }),
        ),
      );
      setNearbyPhotoUrls(
        Object.fromEntries(entries.filter(([, url]) => Boolean(url))),
      );
    } catch (reason) {
      setNearbyReports([]);
      setNearbyPhotoUrls({});
      setNearbyError(
        reason instanceof Error
          ? reason.message
          : 'Impossible de charger les signalements proches.',
      );
    } finally {
      setNearbyLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    if (!idSignalement) {
      setError('La référence du signalement est absente.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [data, catalog] = await Promise.all([
        api.request<ReportDetail>(`/qualification/${idSignalement}`),
        api.request<WasteTypeOption[]>('/qualification/waste-types'),
      ]);
      setReport(data);
      setWasteTypes(catalog);
      const savedDraft = readPersistentDraft<QualificationDraft>(
        profile?.utilisateurId,
        'qualification:' + idSignalement,
      );
      setPendingWasteTypeId(savedDraft?.pendingWasteTypeId ?? '');
      setAction(savedDraft?.action ?? 'accept');
      setMotif(savedDraft?.motif ?? '');
      setContents(
        savedDraft?.contents ?? data.contenus.map((item) => ({
          idTypeDechet: item.idTypeDechet,
          selected: true,
          quantiteEstimee: item.quantiteEstimee ?? '',
          volumeEstime: item.volumeEstime ?? '',
          remarque: item.remarque ?? '',
        })),
      );
      const signedUrls = await Promise.all(
        data.photos.map(async (photo) => {
          try {
            const result = await api.request<{ signedUrl: string }>(
              `/qualification/${idSignalement}/photos/${photo.idPhotoSignalement}/url`,
            );
            return [photo.idPhotoSignalement, result.signedUrl] as const;
          } catch {
            return [photo.idPhotoSignalement, ''] as const;
          }
        }),
      );
      setPhotoUrls(Object.fromEntries(signedUrls.filter(([, url]) => Boolean(url))));
      void loadNearby(idSignalement);
    } catch (reason) {
      setReport(null);
      setError(reason instanceof Error ? reason.message : 'Impossible de charger le signalement.');
    } finally {
      setLoading(false);
    }
  }, [idSignalement, profile?.utilisateurId, loadNearby]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!report || loading || !idSignalement || !profile?.utilisateurId) return;
    const timer = window.setTimeout(() => {
      savePersistentDraft<QualificationDraft>(profile.utilisateurId, 'qualification:' + idSignalement, {
        contents,
        pendingWasteTypeId,
        action,
        motif,
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [report, loading, idSignalement, profile?.utilisateurId, contents, pendingWasteTypeId, action, motif]);

  function patchContent(index: number, patch: Partial<ContentForm>) {
    setContents((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function addWasteType() {
    const selectedType = wasteTypes.find((item) => item.idTypeDechet === pendingWasteTypeId);
    if (!selectedType || contents.some((item) => item.idTypeDechet === selectedType.idTypeDechet)) {
      return;
    }
    setContents((items) => [
      ...items,
      {
        idTypeDechet: selectedType.idTypeDechet,
        selected: true,
        quantiteEstimee: '',
        volumeEstime: '',
        remarque: '',
      },
    ]);
    setPendingWasteTypeId('');
  }

  function useNearbyReportAsRejectionReference(candidate: NearbyReport) {
    setAction('reject');
    setMotif(
      `Signalement considéré comme doublon du signalement ${candidate.reference} après comparaison visuelle et contextuelle des photos.`,
    );
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!idSignalement || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (action !== 'accept') {
        if (motif.trim().length < 5) {
          setError('Le motif doit contenir au moins 5 caractères.');
          return;
        }
        const route = action === 'reject' ? 'reject' : 'supplements';
        await api.request(`/qualification/${idSignalement}/${route}`, {
          method: 'POST',
          body: JSON.stringify({ motif: motif.trim() }),
        });
        clearPersistentDraft(profile?.utilisateurId, 'qualification:' + idSignalement);
        navigate('/qualification', {
          replace: true,
          state: {
            notice:
              action === 'reject'
                ? 'Le signalement a été rejeté.'
                : 'La demande de complément a été envoyée.',
          },
        });
        return;
      }

      const selected = contents.filter((item) => item.selected);
      if (!selected.length) {
        setError('Sélectionnez au moins une catégorie retenue.');
        return;
      }
      const payload = selected.map((item) => ({
        idTypeDechet: item.idTypeDechet,
        ...(item.quantiteEstimee.trim() ? { quantiteEstimee: Number(item.quantiteEstimee) } : {}),
        ...(item.volumeEstime.trim() ? { volumeEstime: Number(item.volumeEstime) } : {}),
        ...(item.remarque.trim() ? { remarque: item.remarque.trim() } : {}),
      }));
      if (
        payload.some(
          (item) =>
            ('quantiteEstimee' in item &&
              (!Number.isFinite(item.quantiteEstimee) || item.quantiteEstimee < 0)) ||
            ('volumeEstime' in item &&
              (!Number.isFinite(item.volumeEstime) || item.volumeEstime < 0)),
        )
      ) {
        setError('Les quantités et volumes doivent être des nombres positifs ou nuls.');
        return;
      }
      await api.request(`/qualification/${idSignalement}/accept`, {
        method: 'POST',
        body: JSON.stringify({ contenus: payload }),
      });
      clearPersistentDraft(profile?.utilisateurId, 'qualification:' + idSignalement);
      navigate('/qualification', {
        replace: true,
        state: { notice: 'Le signalement a été qualifié et transmis au traitement.' },
      });
    } catch (reason) {
      const message =
        reason instanceof Error ? reason.message : 'La décision n’a pas pu être enregistrée.';
      await load();
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  if (loading && !report) {
    return (
      <section className="workflow-state" role="status" aria-live="polite">
        <span className="workflow-state__spinner" aria-hidden="true" />
        <h1>Ouverture du signalement</h1>
        <p>Chargement des informations et des pièces jointes sécurisées.</p>
      </section>
    );
  }

  if (!report) {
    return (
      <section className="workflow-state workflow-state--error">
        <span className="workflow-state__icon" aria-hidden="true">
          !
        </span>
        <h1>Signalement indisponible</h1>
        <p>{error || 'Ce signalement est introuvable ou ne peut plus être examiné.'}</p>
        <div className="workflow-state__actions">
          <button
            type="button"
            onClick={() => void load()}
            className="workflow-button workflow-button--primary"
          >
            Réessayer
          </button>
          <Link to="/qualification" className="workflow-button workflow-button--secondary">
            Retour à la file
          </Link>
        </div>
      </section>
    );
  }

  const citizenName = report.utilisateur.prenom
    ? report.utilisateur.prenom + ' ' + report.utilisateur.nom
    : report.utilisateur.nom;
  const selectedCount = contents.filter((item) => item.selected).length;
  const selectedNearbyReport = nearbyReports.find((item) => item.idSignalement === selectedNearbyId) ?? null;
  const availableWasteTypes = wasteTypes.filter(
    (type) => !contents.some((item) => item.idTypeDechet === type.idTypeDechet),
  );

  return (
    <div className="qualification-detail">
      <div className="qualification-detail__topline">
        <Link to="/qualification" className="workflow-back-link">
          <span aria-hidden="true">←</span> File de qualification
        </Link>
        <span className="qualification-detail__step">EXAMEN · DÉCISION</span>
      </div>

      <header className="qualification-detail__header">
        <div className="qualification-detail__heading">
          <div className="qualification-detail__eyebrow">SIGNALEMENT À EXAMINER</div>
          <h1>{citizenName}</h1>
          <p>Déposé le {dateLabel(report.dateSoumission)}</p>
        </div>
        <div className="qualification-detail__status">
          <StatusBadge
            label={displayStatus(report.statutSignalement)}
            tone={statusTone(report.statutSignalement)}
          />
          <span>
            Référence <code>{report.idSignalement.slice(0, 8).toUpperCase()}</code>
          </span>
        </div>
      </header>

      {error ? <FeedbackBanner tone="error">{error}</FeedbackBanner> : null}

      <div className="qualification-detail__layout">
        <div className="qualification-detail__context">
          <section className="qualification-panel">
            <div className="qualification-panel__header">
              <div>
                <span className="qualification-panel__eyebrow">01 · CONTEXTE</span>
                <h2>Description du signalement</h2>
              </div>
              <span className="qualification-panel__meta">{dateLabel(report.dateConstat)}</span>
            </div>
            <p className="qualification-detail__description">
              {report.description || 'Le citoyen n’a pas ajouté de description.'}
            </p>
            <div className="qualification-location">
              <div className="qualification-location__icon" aria-hidden="true">
                ⌖
              </div>
              <div>
                <span>LOCALISATION</span>
                <LocationDisplay
                  latitude={report.latitude}
                  longitude={report.longitude}
                  description={report.descriptionLocalisation}
                  precision={report.precisionLocalisation}
                />
              </div>
              {report.latitude && report.longitude ? (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(report.latitude + ',' + report.longitude)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="qualification-location__map"
                >
                  Carte ↗
                </a>
              ) : null}
            </div>
          </section>

          <section className="qualification-panel">
            <div className="qualification-panel__header">
              <div>
                <span className="qualification-panel__eyebrow">02 · PIÈCES JOINTES</span>
                <h2>Photos du signalement</h2>
              </div>
              <span className="qualification-panel__count">{report.photos.length}</span>
            </div>
            {!report.photos.length ? (
              <div className="qualification-empty-inline">
                <span aria-hidden="true">▧</span>
                <p>Aucune photo n’a été jointe à ce signalement. La photo est facultative.</p>
              </div>
            ) : (
              <div className="qualification-photos">
                {report.photos.map((photo, index) => (
                  <article key={photo.idPhotoSignalement} className="qualification-photo">
                    {photoUrls[photo.idPhotoSignalement] ? (
                      <a
                        href={photoUrls[photo.idPhotoSignalement]}
                        target="_blank"
                        rel="noreferrer"
                        className="qualification-photo__image-link"
                      >
                        <img
                          src={photoUrls[photo.idPhotoSignalement]}
                          alt={photo.description || 'Photo du dépôt signalé'}
                        />
                        <span>Ouvrir ↗</span>
                      </a>
                    ) : (
                      <div className="qualification-photo__unavailable">
                        Photo expirée ou inaccessible
                      </div>
                    )}
                    <div className="qualification-photo__caption">
                      <strong>Photo {index + 1}</strong>
                      <span>
                        {photo.description || 'Sans description'} · {dateLabel(photo.dateAjout)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="qualification-panel">
            <div className="qualification-panel__header">
              <div>
                <span className="qualification-panel__eyebrow">03 · COMPARAISON</span>
                <h2>Signalements à proximité</h2>
              </div>
              <button
                type="button"
                onClick={() => idSignalement && void loadNearby(idSignalement)}
                disabled={nearbyLoading || !report.latitude || !report.longitude}
                className="rounded-lg border border-line-subtle px-3 py-2 text-xs font-semibold text-ink-700 transition hover:bg-surface-base disabled:cursor-not-allowed disabled:opacity-50"
              >
                {nearbyLoading ? 'Actualisation…' : 'Actualiser'}
              </button>
            </div>
            <p className="mb-3 text-xs leading-5 text-slate-500">
              Autres signalements situés dans un rayon de 500 m. Cette liste sert uniquement à
              comparer les éléments : aucun doublon n’est détecté ni rejeté automatiquement.
            </p>
            {!report.latitude || !report.longitude ? (
              <div className="qualification-empty-inline">
                <p>La localisation GPS de ce signalement est absente. La recherche de proximité n’est pas disponible.</p>
              </div>
            ) : nearbyLoading && nearbyReports.length === 0 ? (
              <div className="qualification-empty-inline" role="status">
                <p>Recherche des signalements géographiquement proches…</p>
              </div>
            ) : nearbyError ? (
              <div className="qualification-empty-inline">
                <p>{nearbyError}</p>
              </div>
            ) : nearbyReports.length === 0 ? (
              <div className="qualification-empty-inline">
                <p>Aucun autre signalement avec localisation n’a été trouvé dans un rayon de 500 m.</p>
              </div>
            ) : (
              <div className="space-y-3">
              {selectedNearbyReport ? (
                <div className="mb-4 space-y-3">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-700">
                      Signalement proche à comparer
                    </span>
                    <select
                      value={selectedNearbyReport.idSignalement}
                      onChange={(event) => setSelectedNearbyId(event.target.value)}
                      className="min-h-10 w-full rounded-lg border border-line-subtle bg-white px-3 text-sm text-ink-900"
                    >
                      {nearbyReports.map((candidate) => (
                        <option key={candidate.idSignalement} value={candidate.idSignalement}>
                          SIG-{candidate.reference} · {distanceLabel(candidate.distanceMeters)} · {displayStatus(candidate.statutSignalement)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="min-w-0 rounded-xl border border-line-subtle bg-white p-3">
                      <h3 className="mb-2 text-xs font-bold text-ink-900">
                        Signalement examiné · {idSignalement?.slice(0, 8).toUpperCase()}
                      </h3>
                      {report.photos.length ? (
                        <div className="grid grid-cols-2 gap-2">
                          {report.photos.map((photo, index) => (
                            <div key={photo.idPhotoSignalement} className="overflow-hidden rounded-lg border border-line-subtle">
                              {photoUrls[photo.idPhotoSignalement] ? (
                                <a href={photoUrls[photo.idPhotoSignalement]} target="_blank" rel="noreferrer">
                                  <img
                                    src={photoUrls[photo.idPhotoSignalement]}
                                    alt={photo.description || `Photo ${index + 1} du signalement examiné`}
                                    className="h-32 w-full object-cover"
                                  />
                                </a>
                              ) : (
                                <div className="grid h-32 place-items-center text-[11px] text-slate-500">
                                  Aperçu indisponible
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">Aucune photo jointe.</p>
                      )}
                    </div>
                    <div className="min-w-0 rounded-xl border border-line-subtle bg-white p-3">
                      <h3 className="mb-2 text-xs font-bold text-ink-900">
                        Signalement proche · {selectedNearbyReport.reference}
                      </h3>
                      {selectedNearbyReport.photos.length ? (
                        <div className="grid grid-cols-2 gap-2">
                          {selectedNearbyReport.photos.map((photo, index) => {
                            const imageUrl =
                              nearbyPhotoUrls[selectedNearbyReport.idSignalement + ':' + photo.idPhotoSignalement];
                            return (
                              <div key={photo.idPhotoSignalement} className="overflow-hidden rounded-lg border border-line-subtle">
                                {imageUrl ? (
                                  <a href={imageUrl} target="_blank" rel="noreferrer">
                                    <img
                                      src={imageUrl}
                                      alt={photo.description || `Photo ${index + 1} du signalement proche`}
                                      className="h-32 w-full object-cover"
                                    />
                                  </a>
                                ) : (
                                  <div className="grid h-32 place-items-center text-[11px] text-slate-500">
                                    Aperçu indisponible
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">Aucune photo consultable.</p>
                      )}
                      <div className="mt-2 space-y-1 text-[11px] text-slate-600">
                        <p>{distanceLabel(selectedNearbyReport.distanceMeters)} · {displayStatus(selectedNearbyReport.statutSignalement)}</p>
                        <p>{selectedNearbyReport.contenus.map((item) => item.libelle).join(', ') || 'Catégories non renseignées'}</p>
                        <p>{dateLabel(selectedNearbyReport.dateConstat)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => useNearbyReportAsRejectionReference(selectedNearbyReport)}
                        className="mt-3 min-h-9 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                      >
                        Préremplir le motif de rejet
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
                {nearbyReports.map((candidate) => (
                  <article
                    key={candidate.idSignalement}
                    className="rounded-xl border border-line-subtle bg-white p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-xs font-bold text-ink-900">
                          SIG-{candidate.reference}
                        </strong>
                        <StatusBadge
                          label={displayStatus(candidate.statutSignalement)}
                          tone={statusTone(candidate.statutSignalement)}
                        />
                      </div>
                      <span className="text-xs font-semibold text-slate-600">
                        {distanceLabel(candidate.distanceMeters)}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>Constaté le {dateLabel(candidate.dateConstat)}</span>
                      <span>Soumis le {dateLabel(candidate.dateSoumission)}</span>
                    </div>
                    {candidate.description ? (
                      <p className="mt-2 text-xs leading-5 text-slate-700">{candidate.description}</p>
                    ) : null}
                    <p className="mt-2 text-xs text-slate-600">
                      <strong>Catégories :</strong>{' '}
                      {candidate.contenus.length
                        ? candidate.contenus.map((item) => item.libelle).join(', ')
                        : 'Non renseignées'}
                    </p>
                    {candidate.descriptionLocalisation ? (
                      <p className="mt-1 text-xs text-slate-500">
                        <strong>Localisation :</strong> {candidate.descriptionLocalisation}
                      </p>
                    ) : null}
                    {candidate.photos.length ? (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {candidate.photos.map((photo, index) => {
                          const imageUrl =
                            nearbyPhotoUrls[candidate.idSignalement + ':' + photo.idPhotoSignalement];
                          return (
                            <div
                              key={photo.idPhotoSignalement}
                              className="overflow-hidden rounded-lg border border-line-subtle bg-surface-base"
                            >
                              {imageUrl ? (
                                <a href={imageUrl} target="_blank" rel="noreferrer">
                                  <img
                                    src={imageUrl}
                                    alt={photo.description || `Photo ${index + 1} du signalement ${candidate.reference}`}
                                    className="h-28 w-full object-cover"
                                  />
                                </a>
                              ) : (
                                <div className="grid h-28 place-items-center px-2 text-center text-[11px] text-slate-500">
                                  Aperçu indisponible
                                </div>
                              )}
                              <p className="px-2 py-1 text-[10px] text-slate-500">
                                {photo.description || `Photo ${index + 1}`}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-500">Aucune photo consultable pour ce signalement.</p>
                    )}
                    <button
                      type="button"
                      onClick={() => useNearbyReportAsRejectionReference(candidate)}
                      className="mt-3 min-h-9 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                    >
                      Préremplir le motif de rejet
                    </button>
                  </article>
                ))}
              </div>
            )}
            <p className="mt-3 text-[11px] leading-5 text-slate-500">
              Le choix appartient à l’agent. Le signalement comparable n’est ni modifié ni relié au
              signalement examiné. Le rejet ne sera enregistré qu’après validation du formulaire.
            </p>
          </section>

          {report.demandesComplement.length ? (
            <section className="qualification-panel">
              <div className="qualification-panel__header">
                <div>
                  <span className="qualification-panel__eyebrow">04 · HISTORIQUE</span>
                  <h2>Demandes de complément</h2>
                </div>
                <span className="qualification-panel__count">
                  {report.demandesComplement.length}
                </span>
              </div>
              <div className="qualification-history">
                {report.demandesComplement.map((request) => (
                  <article key={request.idDemande} className="qualification-history__item">
                    <div className="qualification-history__meta">
                      <StatusBadge
                        label={displayStatus(request.etatDemande)}
                        tone={request.etatDemande === 'OUVERTE' ? 'warning' : 'success'}
                      />
                      <time>{dateLabel(request.dateDemande)}</time>
                    </div>
                    <p>{request.motif}</p>
                    {request.reponse ? (
                      <div className="qualification-history__reply">
                        <strong>
                          Réponse du citoyen · {dateLabel(request.reponse.dateReponse)}
                        </strong>
                        <p>{request.reponse.contenu}</p>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="qualification-decision">
          <section className="qualification-panel qualification-panel--decision">
            <div className="qualification-panel__header">
              <div>
                <span className="qualification-panel__eyebrow">05 · VOTRE ACTION</span>
                <h2>Décision de qualification</h2>
              </div>
            </div>
            <form onSubmit={(event) => void submit(event)}>
              <div className="qualification-actions" role="group" aria-label="Choisir une décision">
                {actions.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={action === item.value}
                    onClick={() => {
                      setAction(item.value);
                      setError(null);
                    }}
                    className={`qualification-action${action === item.value ? ' is-active' : ''}${item.value === 'reject' ? ' is-danger' : ''}`}
                  >
                    <span className="qualification-action__radio" aria-hidden="true" />
                    <span className="qualification-action__copy">
                      <strong>{item.label}</strong>
                      <small>{item.description}</small>
                    </span>
                  </button>
                ))}
              </div>

              {action === 'accept' ? (
                <div className="qualification-decision__fields">
                  <div className="qualification-decision__intro">
                    <strong>Catégories à retenir</strong>
                    <span>
                      {selectedCount} / {contents.length} sélectionnée(s)
                    </span>
                  </div>
                  <p className="qualification-decision__hint">
                    Conservez les catégories confirmées, retirez celles qui sont incorrectes et
                    ajoutez les types manquants depuis le référentiel.
                  </p>
                  <div className="space-y-2 rounded-xl border border-line-subtle bg-surface-base p-3">
                    <label
                      htmlFor="qualification-add-waste-type"
                      className="block text-xs font-bold text-ink-700"
                    >
                      Ajouter un type de déchet
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select
                        id="qualification-add-waste-type"
                        value={pendingWasteTypeId}
                        onChange={(event) => setPendingWasteTypeId(event.target.value)}
                        disabled={!availableWasteTypes.length}
                        className="min-h-11 min-w-0 flex-1 rounded-lg border border-line-subtle bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-forest focus:outline-none"
                      >
                        <option value="">Sélectionner un type actif…</option>
                        {availableWasteTypes.map((type) => (
                          <option key={type.idTypeDechet} value={type.idTypeDechet}>
                            {type.libelle} ({type.codeType})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={addWasteType}
                        disabled={!pendingWasteTypeId}
                        className="workflow-button workflow-button--secondary"
                      >
                        Ajouter
                      </button>
                    </div>
                    <p className="text-xs leading-5 text-ink-500">
                      Seuls les types actifs du référentiel sont proposés. Un type déjà présent
                      dans ce signalement ne peut pas être ajouté deux fois.
                    </p>
                  </div>
                  {contents.map((item, index) => {
                    const declared = report.contenus.find(
                      (content) => content.idTypeDechet === item.idTypeDechet,
                    );
                    const catalogType = wasteTypes.find(
                      (type) => type.idTypeDechet === item.idTypeDechet,
                    );
                    const typeLabel =
                      declared?.typeDechet.libelle || catalogType?.libelle || 'Type de déchet';
                    const typeCode = declared?.typeDechet.codeType || catalogType?.codeType || '';
                    return (
                      <article
                        key={item.idTypeDechet}
                        className={`qualification-category${item.selected ? ' is-selected' : ''}`}
                      >
                        <label className="qualification-category__toggle">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={(event) =>
                              patchContent(index, { selected: event.target.checked })
                            }
                          />
                          <span>
                            <strong>{typeLabel}</strong>
                            <small>{typeCode}</small>
                          </span>
                        </label>
                        {item.selected ? (
                          <div className="qualification-category__fields">
                            <label>
                              Quantité estimée
                              <input
                                type="number"
                                min="0"
                                step="0.001"
                                inputMode="decimal"
                                value={item.quantiteEstimee}
                                onChange={(event) =>
                                  patchContent(index, { quantiteEstimee: event.target.value })
                                }
                                placeholder="Non renseignée"
                              />
                            </label>
                            <label>
                              Volume estimé
                              <input
                                type="number"
                                min="0"
                                step="0.001"
                                inputMode="decimal"
                                value={item.volumeEstime}
                                onChange={(event) =>
                                  patchContent(index, { volumeEstime: event.target.value })
                                }
                                placeholder="Non renseigné"
                              />
                            </label>
                            <label className="qualification-category__remark">
                              Remarque
                              <input
                                maxLength={1000}
                                value={item.remarque}
                                onChange={(event) =>
                                  patchContent(index, { remarque: event.target.value })
                                }
                                placeholder="Précision facultative"
                              />
                            </label>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                  {!contents.length ? (
                    <div className="qualification-warning">
                      Aucune catégorie n’a été déclarée. Ajoutez au moins un type de déchet depuis
                      le référentiel pour pouvoir qualifier ce signalement.
                    </div>
                  ) : null}
                </div>
              ) : (
                <label className="qualification-motive">
                  <span>{action === 'reject' ? 'Motif du rejet' : 'Informations à demander'}</span>
                  <small>
                    {action === 'reject'
                      ? 'Expliquez clairement la raison de la décision.'
                      : 'Indiquez les éléments nécessaires pour poursuivre l’examen.'}
                  </small>
                  <textarea
                    required
                    minLength={5}
                    maxLength={2000}
                    rows={5}
                    value={motif}
                    onChange={(event) => setMotif(event.target.value)}
                    placeholder={
                      action === 'reject'
                        ? 'Expliquez le motif du rejet…'
                        : 'Précisez les informations à compléter…'
                    }
                  />
                  <span className="qualification-motive__count">
                    {motif.trim().length} / 2000 caractères · 5 minimum
                  </span>
                </label>
              )}

              <div className="qualification-decision__footer">
                <p>Votre décision sera enregistrée dans l’historique du signalement.</p>
                <button
                  type="submit"
                  disabled={
                    busy ||
                    (action === 'accept' &&
                      (!contents.some((item) => item.selected) || !contents.length))
                  }
                  className={`workflow-button workflow-button--primary qualification-submit${action === 'reject' ? ' is-danger' : ''}`}
                >
                  {busy
                    ? 'Enregistrement…'
                    : action === 'accept'
                      ? 'Confirmer la qualification'
                      : action === 'reject'
                        ? 'Confirmer le rejet'
                        : 'Envoyer la demande'}
                </button>
                <Link to="/qualification" className="qualification-decision__cancel">
                  Annuler et revenir à la file
                </Link>
              </div>
            </form>
          </section>
        </aside>
      </div>
    </div>
  );
}
