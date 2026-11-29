import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { stagingE2EAccountKey, stagingE2EPassword, stagingE2ETokenKey } from '../scripts/staging-e2e-auth.mjs';

const seed = 'a'.repeat(48);

test('uses the same canonical key even when the runner only has the test account email', () => {
  const seededAccount = { slug: 'citoyen', role: 'CITOYEN' };
  const runnerAccount = {
    email: 'E2E.CITOYEN@STAGING.ISIECO.TEST',
    slug: 'wrong-role-derived-key',
    role: 'CITOYEN',
  };

  assert.equal(stagingE2EAccountKey(seededAccount), 'citoyen');
  assert.equal(stagingE2EAccountKey(runnerAccount), 'citoyen');
  assert.equal(
    stagingE2EPassword(seededAccount, { seed }),
    stagingE2EPassword(runnerAccount, { seed }),
  );
});


test('keeps API role-token lookup keys separate from deterministic password keys', () => {
  assert.equal(stagingE2ETokenKey({ role: 'CITOYEN', slug: 'citoyen' }), 'CITOYEN');
  assert.equal(
    stagingE2ETokenKey({
      role: 'CITOYEN',
      slug: 'citoyen-secondaire',
      passwordKey: 'CITOYEN_SECONDARY',
    }),
    'CITOYEN_SECONDARY',
  );
});

test('uses the explicit shared password key for secondary citizen accounts', () => {
  const account = {
    slug: 'citoyen-secondaire',
    role: 'CITOYEN',
    passwordKey: 'CITOYEN_SECONDARY',
  };
  const expected = createHmac('sha256', seed)
    .update('isieco-staging-e2e:CITOYEN_SECONDARY')
    .digest('base64url') + 'A1!';

  assert.equal(stagingE2EAccountKey(account), 'CITOYEN_SECONDARY');
  assert.equal(stagingE2EPassword(account, { seed }), expected);
});

test('supports only the persisted shared common-password override', () => {
  assert.equal(
    stagingE2EPassword({ slug: 'citoyen' }, { seed: '', commonPassword: ' SharedPass123! ' }),
    'SharedPass123!',
  );
  assert.throws(
    () => stagingE2EPassword({ slug: 'citoyen' }, { seed: 'short', commonPassword: null }),
    /STAGING_E2E_PASSWORD_SEED/,
  );
  assert.throws(
    () => stagingE2EPassword({ slug: 'citoyen' }, { seed: '', commonPassword: 'short' }),
    /STAGING_COMMON_PASSWORD/,
  );
  assert.throws(
    () => stagingE2EPassword({}, { seed }),
    /must define a canonical passwordKey, slug, or role/,
  );
});

test('canonical legacy E2E keys do not inherit the legacy slug suffix', () => {
  const legacyCitizen = {
    slug: 'citoyen-legacy',
    passwordKey: 'citoyen',
    role: 'CITOYEN',
  };
  const currentCitizen = { slug: 'citoyen', role: 'CITOYEN' };

  assert.equal(stagingE2EPassword(legacyCitizen, { seed }), stagingE2EPassword(currentCitizen, { seed }));
});
