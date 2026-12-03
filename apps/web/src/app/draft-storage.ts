const DRAFT_PREFIX = 'isieco:work-draft:v1:';
const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;

function keyFor(ownerId: string, scope: string): string {
  return DRAFT_PREFIX + encodeURIComponent(ownerId) + ':' + encodeURIComponent(scope);
}

interface DraftEnvelope<T> {
  version: 1;
  updatedAt: number;
  value: T;
}

/** Read a user-scoped work-in-progress draft. Access/refresh tokens are never stored here. */
export function readPersistentDraft<T>(ownerId: string | null | undefined, scope: string): T | null {
  if (!ownerId || typeof window === 'undefined') return null;
  const key = keyFor(ownerId, scope);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const envelope = JSON.parse(raw) as Partial<DraftEnvelope<T>>;
    if (
      envelope.version !== 1 ||
      typeof envelope.updatedAt !== 'number' ||
      Date.now() - envelope.updatedAt > DRAFT_TTL_MS ||
      !('value' in envelope)
    ) {
      window.localStorage.removeItem(key);
      return null;
    }
    return envelope.value as T;
  } catch {
    return null;
  }
}

/** Save only incomplete form data; never call an API or commit a business decision. */
export function savePersistentDraft<T>(
  ownerId: string | null | undefined,
  scope: string,
  value: T,
): void {
  if (!ownerId || typeof window === 'undefined') return;
  try {
    const envelope: DraftEnvelope<T> = {
      version: 1,
      updatedAt: Date.now(),
      value,
    };
    window.localStorage.setItem(keyFor(ownerId, scope), JSON.stringify(envelope));
  } catch {
    // Storage may be unavailable or full. The active form remains usable.
  }
}

export function clearPersistentDraft(ownerId: string | null | undefined, scope: string): void {
  if (!ownerId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(keyFor(ownerId, scope));
  } catch {
    // Clearing a local draft must not block the business workflow.
  }
}
