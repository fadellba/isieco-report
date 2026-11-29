import { createHmac } from 'node:crypto';

const CANONICAL_E2E_PASSWORD_KEYS = Object.freeze({
  'e2e.citoyen@staging.isieco.test': 'citoyen',
  'e2e.citoyen-secondaire@staging.isieco.test': 'CITOYEN_SECONDARY',
  'e2e.agent-qualification@staging.isieco.test': 'agent-qualification',
  'e2e.responsable-traitement@staging.isieco.test': 'responsable-traitement',
  'e2e.responsable-affectation@staging.isieco.test': 'responsable-affectation',
  'e2e.agent-terrain@staging.isieco.test': 'agent-terrain',
  'e2e.verificateur-cloture@staging.isieco.test': 'verificateur-cloture',
  'e2e.gestionnaire-referentiel@staging.isieco.test': 'gestionnaire-referentiel',
  'e2e.administrateur-comptes@staging.isieco.test': 'administrateur-comptes',
  'e2e.superadmin@staging.isieco.test': 'superadmin',
});

export function stagingE2EAccountKey(account) {
  const email = typeof account.email === 'string' ? account.email.trim().toLowerCase() : '';
  const key = account.passwordKey ?? CANONICAL_E2E_PASSWORD_KEYS[email] ?? account.slug ?? account.role;
  if (typeof key !== 'string' || key.trim().length === 0) {
    throw new Error('A staging E2E account must define a canonical passwordKey, slug, or role.');
  }
  return key;
}

export function stagingE2ETokenKey(account) {
  const key = account.passwordKey ?? account.role;
  if (typeof key !== 'string' || key.trim().length === 0) {
    throw new Error('A staging E2E account must define a role or token passwordKey.');
  }
  return key;
}

export function stagingE2EPassword(account, options = {}) {
  const commonPassword = typeof options.commonPassword === 'string'
    ? options.commonPassword.trim()
    : '';
  if (commonPassword) {
    if (commonPassword.length < 8) {
      throw new Error('STAGING_COMMON_PASSWORD must contain at least 8 characters.');
    }
    return commonPassword;
  }

  const seed = typeof options.seed === 'string' ? options.seed : '';
  if (Buffer.byteLength(seed, 'utf8') < 32) {
    throw new Error('STAGING_E2E_PASSWORD_SEED must contain at least 32 bytes.');
  }
  return createHmac('sha256', seed)
    .update('isieco-staging-e2e:' + stagingE2EAccountKey(account))
    .digest('base64url') + 'A1!';
}
