import type { MapCoordinates, MapPinTone } from '../../ui/InteractiveMap';
import type { StatusTone } from '../../ui/StatusBadge';
import { reportStatusLabel } from '../reports/report-format';

/** Default territorial map center when no user GPS or geotagged marker is available. */
export const DAKAR_CENTER: MapCoordinates = {
  latitude: 14.7167,
  longitude: -17.4677,
};

/**
 * Parses and validates optional GPS coordinates into numeric lat/lon pairs.
 * Returns null if either value is missing, non-finite, or outside WGS84 bounds.
 */
export function toValidCoordinates(
  rawLatitude: string | number | null | undefined,
  rawLongitude: string | number | null | undefined,
): MapCoordinates | null {
  if (rawLatitude === null || rawLatitude === undefined || rawLatitude === '') return null;
  if (rawLongitude === null || rawLongitude === undefined || rawLongitude === '') return null;

  const latitude =
    typeof rawLatitude === 'number' ? rawLatitude : Number(rawLatitude.trim().replace(',', '.'));
  const longitude =
    typeof rawLongitude === 'number' ? rawLongitude : Number(rawLongitude.trim().replace(',', '.'));

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;

  return { latitude, longitude };
}

/** Maps a citizen report status to a semantic map marker tone. */
export function reportPinTone(status: string): MapPinTone {
  switch (status) {
    case 'SOUMIS':
      return 'amber';
    case 'EN_ATTENTE_COMPLEMENT':
    case 'COMPLEMENT_REPONDU':
      return 'orange';
    case 'AFFECTE':
    case 'INTERVENTION_EN_COURS':
      return 'sky';
    case 'REJETE':
      return 'rose';
    default:
      return 'emerald';
  }
}

/** Maps a citizen report status to a concise label and badge tone. */
export function reportBadgeMeta(status: string): { label: string; tone: StatusTone } {
  switch (status) {
    case 'SOUMIS':
      return { label: 'Reçu', tone: 'warning' };
    case 'EN_ATTENTE_COMPLEMENT':
      return { label: 'Complément requis', tone: 'warning' };
    case 'COMPLEMENT_REPONDU':
      return { label: 'Complément envoyé', tone: 'info' };
    case 'QUALIFIE':
      return { label: 'Qualifié', tone: 'success' };
    case 'AFFECTE':
    case 'INTERVENTION_EN_COURS':
      return { label: 'En intervention', tone: 'brand' };
    case 'RESOLU':
    case 'CLOTURE':
      return { label: 'Nettoyé', tone: 'success' };
    case 'REJETE':
      return { label: 'Rejeté', tone: 'danger' };
    default:
      return { label: reportStatusLabel(status), tone: 'neutral' };
  }
}
