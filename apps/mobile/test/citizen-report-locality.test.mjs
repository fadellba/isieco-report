import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(testDir, '..');

test('opening the citizen report form requests GPS automatically', () => {
  const source = fs.readFileSync(path.join(mobileRoot, 'app', '(citizen)', 'reports', 'new.tsx'), 'utf8');
  assert.match(source, /void refreshLocation\(true\)/);
  assert.match(source, /requestCurrentForegroundCoordinates\(\)/);
  assert.match(source, /reverseGeocodeLocation\(latitudeValue, longitudeValue\)/);
});

test('the report list resolves missing addresses rather than showing raw GPS placeholders', () => {
  const source = fs.readFileSync(path.join(mobileRoot, 'app', '(citizen)', 'reports', 'index.tsx'), 'utf8');
  assert.match(source, /reverseGeocodeLocation\(latitude, longitude\)/);
  assert.match(source, /Recherche du lieu…/);
  assert.match(source, /localityLabels\[item\.idSignalement\]/);
  assert.doesNotMatch(source, /Position GPS enregistrée/);
});
