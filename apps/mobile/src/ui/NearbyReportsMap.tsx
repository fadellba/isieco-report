import type { NearbyReportMarker } from '../features/reports/reports-api';
import { InteractiveMap, type MapCoordinates } from './InteractiveMap';

interface NearbyReportsMapProps {
  center: MapCoordinates;
  markers: NearbyReportMarker[];
  radiusMeters?: number;
  selectedId?: string | null;
  onSelectMarker?: (id: string) => void;
}

export function NearbyReportsMap({
  center,
  markers,
  radiusMeters = 3000,
  selectedId = null,
  onSelectMarker,
}: NearbyReportsMapProps) {
  return (
    <InteractiveMap
      center={center}
      zoom={13}
      height={240}
      userLocation={center}
      radiusMeters={radiusMeters}
      selectedMarkerId={selectedId}
      onSelectMarker={onSelectMarker}
      markers={markers.map((marker) => ({
        id: marker.idSignalement,
        latitude: marker.latitude,
        longitude: marker.longitude,
        tone: 'emerald',
        title: `Signalement qualifié`,
        subtitle: `À ${marker.distanceMeters} m`,
      }))}
      accessibilityLabel="Carte interactive des signalements qualifiés à proximité"
    />
  );
}
