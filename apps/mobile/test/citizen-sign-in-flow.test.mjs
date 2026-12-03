import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(testDir, '..', 'app', 'sign-in.tsx'), 'utf8');

test('sign-in waits for the authenticated business profile before navigating', () => {
  assert.match(source, /useMobileAuth\(\)/);
  assert.match(source, /setAuthenticating\(true\)/);
  assert.match(source, /if \(!authenticating \|\| profileLoading\) return/);
  assert.match(source, /if \(profile\) \{\s*router\.replace\('\/'\)/);
  assert.match(source, /Réessayer la vérification du profil/);
  assert.doesNotMatch(source, /router\.replace\('\/'\);\s*\}\s*catch/);
});
