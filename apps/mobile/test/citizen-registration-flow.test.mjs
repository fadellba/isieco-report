import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(testDir, '..', 'app', 'sign-up.tsx'), 'utf8');

test('citizen registration waits for the CITOYEN profile before leaving the sign-up screen', () => {
  assert.match(source, /setAccountCreated\(true\)/);
  assert.match(source, /profile\.roles\.some\(\(role\) => role\.code === 'CITOYEN'\)/);
  assert.match(source, /if \(hasCitizenRole\) \{\s*router\.replace\('\/'\);/);
  assert.match(source, /Réessayer la vérification/);
  assert.doesNotMatch(source, /if \(data\.session\) \{\s*router\.replace\('\/'\)/);
});
