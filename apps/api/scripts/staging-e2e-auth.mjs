import { createHmac } from 'node:crypto';

export function stagingE2EAccountKey(account) {
  const key = account.passwordKey ?? account.slug ?? account.role;
  if (typeof key !== 'string' || key.trim().length === 0) {
    throw new Error('A staging E2E account must define passwordKey, slug, or role.');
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
