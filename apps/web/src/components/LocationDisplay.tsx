import { useEffect, useState } from 'react';
import { api } from '../lib/api';

interface ReverseGeocodeResponse {
  label: string | null;
  attribution: string;
  cached: boolean;
}

interface LocationDisplayProps {
  latitude?: string | null;
  longitude?: string | null;
  description?: string | null;
  precision?: string | null;
  compact?: boolean;
}

export function LocationDisplay({
  latitude,
  longitude,
  description,
  precision,
  compact = false,
}: LocationDisplayProps) {
  const [resolvedLabel, setResolvedLabel] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [resolutionFailed, setResolutionFailed] = useState(false);

  const hasCoordinates =
    latitude !== null &&
    latitude !== undefined &&
    longitude !== null &&
    longitude !== undefined &&
    Number.isFinite(Number(latitude)) &&
    Number.isFinite(Number(longitude)) &&
    Number(latitude) >= -90 &&
    Number(latitude) <= 90 &&
    Number(longitude) >= -180 &&
    Number(longitude) <= 180;

  useEffect(() => {
    let active = true;
    const suppliedLabel = description?.trim();
    if (!hasCoordinates || suppliedLabel) {
      setResolvedLabel(null);
      setResolving(false);
      setResolutionFailed(false);
      return () => {
        active = false;
      };
    }

    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
    });
    setResolving(true);
    setResolutionFailed(false);
    api.request<ReverseGeocodeResponse>('/locations/reverse?' + params.toString())
      .then((result) => {
        if (active) setResolvedLabel(result.label);
      })
      .catch(() => {
        if (active) {
          setResolvedLabel(null);
          setResolutionFailed(true);
        }
      })
      .finally(() => {
        if (active) setResolving(false);
      });

    return () => {
      active = false;
    };
  }, [description, hasCoordinates, latitude, longitude]);

  const label = description?.trim() || resolvedLabel;
  const coordinateLabel = hasCoordinates
    ? 'GPS : ' + Number(latitude).toFixed(6) + ', ' + Number(longitude).toFixed(6)
    : 'Coordonnées GPS non renseignées';

  return (
    <div className={compact ? 'min-w-0 space-y-0.5' : 'space-y-1'}>
      <strong className={compact ? 'block truncate text-xs font-semibold text-slate-700' : 'block text-sm font-semibold text-ink-800'}>
        {label || (resolving
          ? 'Recherche de la localité…'
          : resolutionFailed
            ? 'Localité non résolue automatiquement'
            : hasCoordinates
              ? 'Localité non identifiée'
              : 'Repère non renseigné')}
      </strong>
      <p className={compact ? 'truncate text-[10px] text-slate-500' : 'text-xs text-ink-500'}>
        {coordinateLabel}
      </p>
      {precision && hasCoordinates ? (
        <small className="block text-[10px] text-ink-400">Précision GPS estimée : ±{precision} m</small>
      ) : null}
      {resolvedLabel && !description?.trim() ? (
        <small className="block text-[10px] text-ink-400">
          Localité estimée · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors</a>
        </small>
      ) : null}
    </div>
  );
}
