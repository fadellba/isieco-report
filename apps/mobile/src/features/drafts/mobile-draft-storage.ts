import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

export interface PersistentDraftPhoto {
  uri: string;
  name: string;
  type: 'image/jpeg';
}

interface DraftEnvelope<T> {
  version: 1;
  updatedAt: number;
  value: T;
}

const STORAGE_PREFIX = 'isieco:work-draft:v1:';
const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const DIRECTORY = (FileSystem.documentDirectory ?? '') + 'isieco-work-drafts/';

function storageKey(ownerId: string, scope: string): string {
  return STORAGE_PREFIX + encodeURIComponent(ownerId) + ':' + encodeURIComponent(scope);
}

function safeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80) || 'draft';
}

async function ensureDirectory(): Promise<void> {
  if (!FileSystem.documentDirectory) {
    throw new Error('Le stockage local permanent est indisponible sur cet appareil.');
  }
  const info = await FileSystem.getInfoAsync(DIRECTORY);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(DIRECTORY, { intermediates: true });
  }
}

export async function loadMobileDraft<T>(
  ownerId: string | null | undefined,
  scope: string,
): Promise<T | null> {
  if (!ownerId) return null;
  try {
    const raw = await AsyncStorage.getItem(storageKey(ownerId, scope));
    if (!raw) return null;
    const envelope = JSON.parse(raw) as Partial<DraftEnvelope<T>>;
    if (
      envelope.version !== 1 ||
      typeof envelope.updatedAt !== 'number' ||
      Date.now() - envelope.updatedAt > DRAFT_TTL_MS ||
      !('value' in envelope)
    ) {
      await clearMobileDraft(ownerId, scope);
      return null;
    }
    return envelope.value as T;
  } catch {
    return null;
  }
}

export async function saveMobileDraft<T>(
  ownerId: string | null | undefined,
  scope: string,
  value: T,
): Promise<void> {
  if (!ownerId) return;
  const envelope: DraftEnvelope<T> = {
    version: 1,
    updatedAt: Date.now(),
    value,
  };
  await AsyncStorage.setItem(storageKey(ownerId, scope), JSON.stringify(envelope));
}

export async function persistMobileDraftPhoto(
  ownerId: string,
  scope: string,
  index: number,
  photo: PersistentDraftPhoto,
): Promise<PersistentDraftPhoto> {
  await ensureDirectory();
  const extension = photo.name.toLowerCase().endsWith('.png') ? '.png' : '.jpg';
  const destination =
    DIRECTORY +
    safeSegment(ownerId) +
    '-' +
    safeSegment(scope) +
    '-' +
    String(index) +
    '-' +
    Date.now().toString(36) +
    extension;

  await FileSystem.copyAsync({ from: photo.uri, to: destination });
  return { uri: destination, name: photo.name, type: 'image/jpeg' };
}

export async function deleteMobileDraftPhoto(uri: string): Promise<void> {
  if (!uri.startsWith(DIRECTORY)) return;
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

function collectOwnedPhotoUris(value: unknown, output: Set<string>, seen: Set<object>): void {
  if (!value || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const entry of value) collectOwnedPhotoUris(entry, output, seen);
    return;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.uri === 'string' && record.uri.startsWith(DIRECTORY)) {
    output.add(record.uri);
  }
  for (const entry of Object.values(record)) {
    collectOwnedPhotoUris(entry, output, seen);
  }
}

export async function clearMobileDraft(
  ownerId: string | null | undefined,
  scope: string,
): Promise<void> {
  if (!ownerId) return;
  const key = storageKey(ownerId, scope);
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      try {
        const envelope = JSON.parse(raw) as Partial<DraftEnvelope<unknown>>;
        const uris = new Set<string>();
        collectOwnedPhotoUris(envelope.value, uris, new Set<object>());
        await Promise.all([...uris].map(deleteMobileDraftPhoto));
      } catch {
        // A malformed draft can still be removed from AsyncStorage.
      }
    }
    await AsyncStorage.removeItem(key);
  } catch {
    // Draft cleanup must not prevent a completed business action.
  }
}
