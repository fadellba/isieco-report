import { Injectable, ServiceUnavailableException } from '@nestjs/common';

const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 5_000;
const MIN_REQUEST_INTERVAL_MS = 1_000;

type CachedLocality = { label: string | null; expiresAt: number };
type NominatimReverseResponse = {
  display_name?: string;
  address?: Record<string, string | undefined>;
};

@Injectable()
export class LocationsService {
  private readonly cache = new Map<string, CachedLocality>();
  private queue: Promise<unknown> = Promise.resolve();
  private lastRequestAt = 0;

  private cacheKey(latitude: number, longitude: number): string {
    return latitude.toFixed(5) + ',' + longitude.toFixed(5);
  }

  async reverse(latitude: number, longitude: number) {
    const key = this.cacheKey(latitude, longitude);
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        label: cached.label,
        attribution: '© OpenStreetMap contributors',
        source: 'OpenStreetMap',
        cached: true,
      };
    }
    if (cached) this.cache.delete(key);

    const lookup = this.queue.then(async () => {
      const delay = Math.max(0, MIN_REQUEST_INTERVAL_MS - (Date.now() - this.lastRequestAt));
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      this.lastRequestAt = Date.now();

      const endpoint = (process.env.GEOCODING_ENDPOINT || 'https://nominatim.openstreetmap.org/reverse').trim();
      const url = new URL(endpoint);
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('zoom', '18');
      url.searchParams.set('accept-language', 'fr');
      url.searchParams.set('lat', String(latitude));
      url.searchParams.set('lon', String(longitude));

      const userAgent = (process.env.GEOCODING_USER_AGENT ||
        'ISIEcoReport/1.0 (+https://github.com/fadellba/isieco-report)').trim();
      let response: Response;
      try {
        response = await fetch(url, {
          method: 'GET',
          headers: { 'User-Agent': userAgent, Accept: 'application/json' },
          signal: AbortSignal.timeout(7_000),
        });
      } catch {
        throw new ServiceUnavailableException('Le service de résolution des localités est indisponible.');
      }
      if (!response.ok) {
        throw new ServiceUnavailableException('Le service de résolution des localités a refusé la requête.');
      }

      let result: NominatimReverseResponse;
      try {
        result = await response.json() as NominatimReverseResponse;
      } catch {
        throw new ServiceUnavailableException('La réponse du service de résolution des localités est invalide.');
      }

      const label = this.toLocalityLabel(result);
      this.cache.set(key, { label, expiresAt: Date.now() + CACHE_TTL_MS });
      if (this.cache.size > MAX_CACHE_ENTRIES) {
        const now = Date.now();
        for (const [cacheKey, item] of this.cache) {
          if (item.expiresAt <= now || this.cache.size > MAX_CACHE_ENTRIES) {
            this.cache.delete(cacheKey);
          }
          if (this.cache.size <= MAX_CACHE_ENTRIES) break;
        }
      }
      return {
        label,
        attribution: '© OpenStreetMap contributors',
        source: 'OpenStreetMap',
        cached: false,
      };
    });

    this.queue = lookup.then(() => undefined, () => undefined);
    return lookup;
  }

  private toLocalityLabel(result: NominatimReverseResponse): string | null {
    const address = result.address ?? {};
    const street = [
      address.house_number,
      address.road || address.street || address.pedestrian || address.footway,
    ]
      .filter((value): value is string => Boolean(value?.trim()))
      .map((value) => value.trim())
      .join(' ');
    const neighborhood =
      address.neighbourhood ||
      address.suburb ||
      address.city_district ||
      address.quarter ||
      address.residential;
    const settlement =
      address.city ||
      address.town ||
      address.village ||
      address.municipality ||
      address.county;
    const region = address.state_district || address.state || address.region;
    const parts = [street, neighborhood, settlement, region, address.country]
      .filter((value): value is string => Boolean(value?.trim()))
      .map((value) => value.trim());
    const uniqueParts = parts.filter((value, index) =>
      parts.findIndex((candidate) => candidate.toLocaleLowerCase('fr-FR') === value.toLocaleLowerCase('fr-FR')) === index,
    );
    if (uniqueParts.length) return uniqueParts.join(', ');

    const fallback = result.display_name?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];
    return fallback.length ? fallback.slice(0, 4).join(', ') : null;
  }
}
