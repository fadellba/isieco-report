import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(testDir, '..');

function walkSourceFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

function readPngDimensions(filePath) {
  const buffer = fs.readFileSync(filePath);
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(buffer.length >= 24, `${filePath} is too small to be a PNG`);
  assert.ok(buffer.subarray(0, 8).equals(pngMagic), `${filePath} does not have a valid PNG header`);
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

test('bundled Leaflet offline assets exclude unescaped script tags and relative image URLs', () => {
  const assetsFile = path.join(mobileRoot, 'src', 'features', 'map', 'leaflet-assets.ts');
  const source = fs.readFileSync(assetsFile, 'utf8');

  assert.match(source, /export const LEAFLET_CSS\s*=\s*['"]/);
  assert.match(source, /export const LEAFLET_JS\s*=\s*['"]/);
  assert.ok(source.includes('.leaflet-container'), 'expected bundled Leaflet CSS rules');
  assert.equal(
    source.includes('</script'),
    false,
    'raw </script would prematurely close HTML script tag',
  );
  assert.equal(
    source.includes('images/'),
    false,
    'relative Leaflet image URLs fail inside inline WebView HTML',
  );
});

test('InteractiveMap bundles local Leaflet assets and uses OSM tiles without a CARTO key', () => {
  const mapComponent = fs.readFileSync(
    path.join(mobileRoot, 'src', 'ui', 'InteractiveMap.tsx'),
    'utf8',
  );

  assert.match(
    mapComponent,
    /import \{ LEAFLET_CSS, LEAFLET_JS \} from '\.\.\/features\/map\/leaflet-assets';/,
  );
  assert.ok(mapComponent.includes("L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png'"));
  assert.equal(mapComponent.includes('basemaps.cartocdn.com'), false);
  assert.ok(mapComponent.includes('ISIEcoReport/0.1.0'));
  assert.equal(
    /<script\s+src=/i.test(mapComponent),
    false,
    'external <script src> tags are disallowed',
  );
  assert.equal(
    /<link[^>]+stylesheet/i.test(mapComponent),
    false,
    'external stylesheet links are disallowed',
  );
});

test('Expo app configuration and generated brand PNG assets match production dimensions', () => {
  const appConfig = JSON.parse(fs.readFileSync(path.join(mobileRoot, 'app.json'), 'utf8'));

  assert.equal(appConfig.expo.name, 'ISIECO');
  assert.equal(appConfig.expo.splash.image, './assets/splash.png');
  assert.equal(appConfig.expo.splash.imageWidth, 320);
  assert.equal(appConfig.expo.splash.backgroundColor, '#0A2E23');
  assert.equal(appConfig.expo.android.adaptiveIcon.backgroundColor, '#0A2E23');
  assert.ok(appConfig.expo.plugins.includes('expo-font'));

  const assetExpectations = [
    { rel: appConfig.expo.icon, minWidth: 1024, minHeight: 1024 },
    { rel: appConfig.expo.android.adaptiveIcon.foregroundImage, minWidth: 1024, minHeight: 1024 },
    { rel: appConfig.expo.splash.image, minWidth: 512, minHeight: 512 },
    { rel: './assets/brand-mark.png', minWidth: 512, minHeight: 512 },
  ];

  for (const asset of assetExpectations) {
    const resolved = path.resolve(mobileRoot, asset.rel);
    assert.ok(fs.existsSync(resolved), `Missing configured asset ${asset.rel}`);
    const dims = readPngDimensions(resolved);
    assert.ok(
      dims.width >= asset.minWidth && dims.height >= asset.minHeight,
      `Asset ${asset.rel} too small (${dims.width}x${dims.height})`,
    );
  }
});

test('mobile UI sources avoid raw Unicode emojis in favor of Lucide vector icons', () => {
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
  const sourceFiles = [
    ...walkSourceFiles(path.join(mobileRoot, 'app')),
    ...walkSourceFiles(path.join(mobileRoot, 'src')),
  ];

  assert.ok(
    sourceFiles.length >= 25,
    `Expected mobile source files to inspect, found ${sourceFiles.length}`,
  );

  const offenders = [];
  for (const filePath of sourceFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    if (emojiRegex.test(content)) {
      offenders.push(path.relative(mobileRoot, filePath));
    }
  }

  assert.deepEqual(offenders, [], `Found raw emojis in mobile files: ${offenders.join(', ')}`);
});
