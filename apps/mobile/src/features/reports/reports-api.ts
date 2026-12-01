import { File as ExpoFile } from 'expo-file-system';
import { api } from '../../lib/api';

export interface WasteTypeOption {
  idTypeDechet: string;
  codeType: string;
  libelle: string;
}

export interface CreateReportContentPayload {
  idTypeDechet: string;
  quantiteEstimee?: number;
  volumeEstime?: number;
  remarque?: string;
}

export interface ReportContent {
  idTypeDechet: string;
  quantiteEstimee: string | null;
  volumeEstime: string | null;
  remarque: string | null;
  typeDechet: { codeType: string; libelle: string };
}

export interface ReportPhoto {
  idPhotoSignalement: string;
  description: string | null;
  dateAjout: string;
  etatPublication: string;
}

export interface Report {
  idSignalement: string;
  dateConstat: string | null;
  dateSoumission: string | null;
  description: string | null;
  latitude: string | null;
  longitude: string | null;
  precisionLocalisation: string | null;
  descriptionLocalisation: string | null;
  statutSignalement: string;
  dateDecision: string | null;
  motifDecision: string | null;
  contenus: ReportContent[];
  photos: ReportPhoto[];
}

export interface ReportPage {
  items: Report[];
  page: number;
  pageSize: number;
  total: number;
}

export interface NearbyReportMarker {
  idSignalement: string;
  latitude: number;
  longitude: number;
  statutSignalement: 'QUALIFIE';
  dateSoumission: string | null;
  distanceMeters: number;
}

export interface NearbyReportsResult {
  radiusMeters: number;
  items: NearbyReportMarker[];
}

export interface Supplement {
  idDemande: string;
  dateDemande: string;
  motif: string;
  etatDemande: 'OUVERTE' | 'REPONDUE' | 'CLOTUREE';
  reponse: { idReponse: string; dateReponse: string; contenu: string } | null;
}

export interface SupplementList {
  idSignalement: string;
  demandes: Supplement[];
}

export interface ReportTimelineEvent {
  id: string;
  occurredAt: string;
  type: 'STATUT' | 'OPERATION';
  code: string;
  title: string;
}

export interface ReportHistory {
  idSignalement: string;
  events: ReportTimelineEvent[];
}

export interface CreateReportPayload {
  description?: string;
  contenus?: CreateReportContentPayload[];
  dateConstat?: string;
  latitude?: number;
  longitude?: number;
  precisionLocalisation?: number;
  descriptionLocalisation?: string;
}

export interface AppNotification {
  id: string;
  actionCode: string;
  entityType: string;
  entityId: string;
  dossierId: string | null;
  occurredAt: string;
  title: string;
  message: string;
}

function appendPhotoPart(
  body: FormData,
  photo: { uri: string; name: string; type: string },
) {
  // Expo SDK 57's fetch serializer accepts Blob/File parts, not legacy
  // React Native { uri, name, type } pseudo-Blob objects.
  const file = new ExpoFile(photo.uri);
  body.append('file', file, photo.name);
}

export interface ReverseGeocodeResult {
  label: string | null;
  attribution: string;
  source: string;
  cached: boolean;
}

export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number,
): Promise<ReverseGeocodeResult> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
  });
  return api.request<ReverseGeocodeResult>('/locations/reverse?' + params.toString());
}

export async function listAvailableWasteTypes(): Promise<WasteTypeOption[]> {
  return api.request<WasteTypeOption[]>('/reports/waste-types');
}

export async function listMyReports(page = 1, pageSize = 20): Promise<ReportPage> {
  return api.request<ReportPage>('/reports?page=' + page + '&pageSize=' + pageSize);
}

export async function listNearbyReports(
  latitude: number,
  longitude: number,
  radiusMeters = 3000,
): Promise<NearbyReportsResult> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    radiusMeters: String(radiusMeters),
  });
  return api.request<NearbyReportsResult>('/reports/nearby?' + params.toString());
}

export async function listNotifications(limit = 30): Promise<AppNotification[]> {
  return api.request<AppNotification[]>('/notifications?limit=' + String(Math.min(100, Math.max(1, limit))));
}

export async function getMyReport(id: string): Promise<Report> {
  return api.request<Report>('/reports/' + encodeURIComponent(id));
}

export async function getMyReportHistory(id: string): Promise<ReportHistory> {
  return api.request<ReportHistory>('/reports/' + encodeURIComponent(id) + '/history');
}

export async function listReportSupplements(id: string): Promise<SupplementList> {
  return api.request<SupplementList>('/reports/' + encodeURIComponent(id) + '/supplements');
}

/**
 * Creates a citizen report and its first private photo atomically.
 * Do not set Content-Type: the platform must generate the multipart boundary.
 */
export async function submitReportWithPhoto(
  payload: CreateReportPayload,
  idempotencyKey: string,
  photo: { uri: string; name: string; type: string },
  signal?: AbortSignal,
): Promise<Report> {
  const body = new FormData();
  appendPhotoPart(body, photo);
  if (payload.description?.trim()) body.append('description', payload.description.trim());
  if (payload.dateConstat) body.append('dateConstat', payload.dateConstat);
  if (payload.latitude !== undefined) body.append('latitude', String(payload.latitude));
  if (payload.longitude !== undefined) body.append('longitude', String(payload.longitude));
  if (payload.precisionLocalisation !== undefined)
    body.append('precisionLocalisation', String(payload.precisionLocalisation));
  if (payload.descriptionLocalisation?.trim())
    body.append('descriptionLocalisation', payload.descriptionLocalisation.trim());
  if (payload.contenus?.length) body.append('contenus', JSON.stringify(payload.contenus));

  return api.request<Report>('/reports/with-photo', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body,
    ...(signal ? { signal } : {}),
  });
}

export async function answerSupplement(id: string, demandId: string, contenu: string) {
  return api.request<{
    idReponse: string;
    idDemande: string;
    dateReponse: string;
    contenu: string;
  }>(
    '/reports/' +
      encodeURIComponent(id) +
      '/supplements/' +
      encodeURIComponent(demandId) +
      '/responses',
    { method: 'POST', body: JSON.stringify({ contenu }) },
  );
}

export function createReportIdempotencyKey(): string {
  return 'report-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14);
}

export interface ReportPhotoUploadResponse {
  idPhoto: string;
  description: string | null;
  dateAjout: string;
  etatPublication: string;
}

export interface SignedReportPhotoUrl {
  signedUrl: string;
  expiresInSeconds: number;
}

export async function uploadReportPhoto(
  reportId: string,
  photo: { uri: string; name: string; type: string },
  description?: string,
): Promise<ReportPhotoUploadResponse> {
  const body = new FormData();
  appendPhotoPart(body, photo);
  if (description?.trim()) body.append('description', description.trim());
  return api.request<ReportPhotoUploadResponse>(
    '/reports/' + encodeURIComponent(reportId) + '/photos',
    { method: 'POST', body },
  );
}

export async function getReportPhotoUrl(
  reportId: string,
  photoId: string,
): Promise<SignedReportPhotoUrl> {
  return api.request<SignedReportPhotoUrl>(
    '/reports/' + encodeURIComponent(reportId) + '/photos/' + encodeURIComponent(photoId) + '/url',
  );
}
