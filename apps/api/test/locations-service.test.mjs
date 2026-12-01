import assert from 'node:assert/strict';
import test from 'node:test';
import { LocationsService } from '../dist/modules/locations/locations.service.js';

test('reverse geocoding returns a readable locality and caches the result', async () => {
  const previousFetch = globalThis.fetch;
  const previousEndpoint = process.env.GEOCODING_ENDPOINT;
  const previousUserAgent = process.env.GEOCODING_USER_AGENT;
  let calls = 0;
  let requestedUrl;
  let requestedUserAgent;

  process.env.GEOCODING_ENDPOINT = 'https://nominatim.example.test/reverse';
  process.env.GEOCODING_USER_AGENT = 'ISIEcoReport-test/1.0';
  globalThis.fetch = async (input, init) => {
    calls += 1;
    requestedUrl = new URL(String(input));
    requestedUserAgent = init.headers['User-Agent'];
    return {
      ok: true,
      json: async () => ({
        address: {
          house_number: '12',
          road: 'Rue 10',
          neighbourhood: 'Grand Dakar',
          city: 'Dakar',
          state: 'Dakar',
          country: 'Sénégal',
        },
      }),
    };
  };

  try {
    const service = new LocationsService();
    const first = await service.reverse(14.7167, -17.4677);
    const second = await service.reverse(14.7167, -17.4677);

    assert.equal(first.label, '12 Rue 10, Grand Dakar, Dakar, Sénégal');
    assert.equal(first.attribution, '© OpenStreetMap contributors');
    assert.equal(first.cached, false);
    assert.equal(second.cached, true);
    assert.equal(calls, 1);
    assert.equal(requestedUrl.searchParams.get('format'), 'jsonv2');
    assert.equal(requestedUrl.searchParams.get('lat'), '14.7167');
    assert.equal(requestedUrl.searchParams.get('lon'), '-17.4677');
    assert.equal(requestedUserAgent, 'ISIEcoReport-test/1.0');
  } finally {
    globalThis.fetch = previousFetch;
    if (previousEndpoint === undefined) delete process.env.GEOCODING_ENDPOINT;
    else process.env.GEOCODING_ENDPOINT = previousEndpoint;
    if (previousUserAgent === undefined) delete process.env.GEOCODING_USER_AGENT;
    else process.env.GEOCODING_USER_AGENT = previousUserAgent;
  }
});
