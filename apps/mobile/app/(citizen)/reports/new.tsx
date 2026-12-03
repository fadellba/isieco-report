import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { ApiRequestError } from '@isieco/api-client';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileAuth } from '../../../src/features/auth/mobile-auth-context';
import {
  clearMobileDraft,
  deleteMobileDraftPhoto,
  loadMobileDraft,
  persistMobileDraftPhoto,
  saveMobileDraft,
} from '../../../src/features/drafts/mobile-draft-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { queueOfflineReport } from '../../../src/features/reports/offline-report-outbox';
import {
  createReportIdempotencyKey,
  listAvailableWasteTypes,
  submitReportWithPhoto,
  uploadReportPhoto,
  type CreateReportPayload,
  type WasteTypeOption,
} from '../../../src/features/reports/reports-api';
import { parseOptionalCoordinate } from '../../../src/features/reports/report-format';
import { FeedbackBanner } from '../../../src/ui/FeedbackBanner';
import { AppIcon } from '../../../src/ui/Icon';
import { InteractiveMap, type MapCoordinates } from '../../../src/ui/InteractiveMap';
import {
  captureMobilePhoto,
  pickMobilePhotos,
  requestCurrentForegroundCoordinates,
  type PreparedMobilePhoto,
} from '../../../src/features/media/mobile-media';
import { successHaptic, tapHaptic } from '../../../src/ui/haptics';
import { DAKAR_CENTER, toValidCoordinates } from '../../../src/features/map/coordinates';
import { CARD_SHADOW, COLORS, FONTS } from '../../../src/ui/theme';

interface CitizenReportDraft {
  photos: PreparedMobilePhoto[];
  description: string;
  selectedWasteTypeIds: string[];
  locationDescription: string;
  latitude: string;
  longitude: string;
  precision: string;
  idempotency: { fingerprint: string; key: string } | null;
}

const CITIZEN_REPORT_DRAFT_SCOPE = 'citizen-report:new';

export default function NewCitizenReportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile } = useMobileAuth();

  const [photos, setPhotos] = useState<PreparedMobilePhoto[]>([]);
  const [description, setDescription] = useState('');
  const [wasteTypes, setWasteTypes] = useState<WasteTypeOption[]>([]);
  const [selectedWasteTypeIds, setSelectedWasteTypeIds] = useState<string[]>([]);
  const [locationDescription, setLocationDescription] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [precision, setPrecision] = useState('');
  const [mediaBusy, setMediaBusy] = useState(false);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    if (!profile?.utilisateurId) return;
    let active = true;
    setDraftReady(false);
    void loadMobileDraft<CitizenReportDraft>(profile.utilisateurId, CITIZEN_REPORT_DRAFT_SCOPE)
      .then(async (draft) => {
        if (!active) return;
        if (draft) {
          const availablePhotos = await Promise.all(
            (draft.photos ?? []).map(async (photo) => {
              const info = await FileSystem.getInfoAsync(photo.uri).catch(() => ({ exists: false }));
              return info.exists ? photo : null;
            }),
          );
          if (!active) return;
          setPhotos(availablePhotos.filter((photo): photo is PreparedMobilePhoto => photo !== null));
          setDescription(draft.description ?? '');
          setSelectedWasteTypeIds(draft.selectedWasteTypeIds ?? []);
          setLocationDescription(draft.locationDescription ?? '');
          setLatitude(draft.latitude ?? '');
          setLongitude(draft.longitude ?? '');
          setPrecision(draft.precision ?? '');
          idempotencyRef.current = draft.idempotency ?? null;
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setDraftReady(true);
      });
    return () => {
      active = false;
    };
  }, [profile?.utilisateurId]);

  useEffect(() => {
    if (!profile?.utilisateurId || !draftReady) return;
    const timer = setTimeout(() => {
      void saveMobileDraft<CitizenReportDraft>(profile.utilisateurId, CITIZEN_REPORT_DRAFT_SCOPE, {
        photos,
        description,
        selectedWasteTypeIds,
        locationDescription,
        latitude,
        longitude,
        precision,
        idempotency: idempotencyRef.current,
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [profile?.utilisateurId, draftReady, photos, description, selectedWasteTypeIds, locationDescription, latitude, longitude, precision]);

  useEffect(() => {
    let active = true;
    listAvailableWasteTypes()
      .then((items) => {
        if (active) setWasteTypes(items);
      })
      .catch(() => {
        // Categories optional
      });

    return () => {
      active = false;
    };
  }, []);

  const pickedCoords = useMemo<MapCoordinates | null>(
    () => toValidCoordinates(latitude, longitude),
    [latitude, longitude],
  );

  async function chooseGallery() {
    tapHaptic();
    const remaining = Math.max(0, 3 - photos.length);
    if (remaining === 0) {
      setError('Vous pouvez joindre au maximum 3 photos par signalement.');
      return;
    }
    setMediaBusy(true);
    setError(null);
    try {
      const selected = await pickMobilePhotos(remaining);
      if (selected.length) {
        const stored = profile?.utilisateurId
          ? await Promise.all(selected.map((photo, index) =>
              persistMobileDraftPhoto(profile.utilisateurId, CITIZEN_REPORT_DRAFT_SCOPE, photos.length + index, photo),
            ))
          : selected;
        const nextPhotos = [...photos, ...stored].slice(0, 3);
        setPhotos(nextPhotos);
        if (profile?.utilisateurId) {
          await saveMobileDraft<CitizenReportDraft>(profile.utilisateurId, CITIZEN_REPORT_DRAFT_SCOPE, {
            photos: nextPhotos,
            description,
            selectedWasteTypeIds,
            locationDescription,
            latitude,
            longitude,
            precision,
            idempotency: idempotencyRef.current,
          });
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de sélectionner les photos.');
    } finally {
      setMediaBusy(false);
    }
  }

  async function takePhoto() {
    tapHaptic();
    if (photos.length >= 3) {
      setError('Vous pouvez joindre au maximum 3 photos par signalement.');
      return;
    }
    setMediaBusy(true);
    setError(null);
    try {
      const captured = await captureMobilePhoto();
      if (captured) {
        const stored = profile?.utilisateurId
          ? await persistMobileDraftPhoto(profile.utilisateurId, CITIZEN_REPORT_DRAFT_SCOPE, photos.length, captured)
          : captured;
        const nextPhotos = [...photos, stored].slice(0, 3);
        setPhotos(nextPhotos);
        if (profile?.utilisateurId) {
          await saveMobileDraft<CitizenReportDraft>(profile.utilisateurId, CITIZEN_REPORT_DRAFT_SCOPE, {
            photos: nextPhotos,
            description,
            selectedWasteTypeIds,
            locationDescription,
            latitude,
            longitude,
            precision,
            idempotency: idempotencyRef.current,
          });
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de prendre la photo.');
    } finally {
      setMediaBusy(false);
    }
  }

  async function refreshLocation() {
    tapHaptic();
    setGettingLocation(true);
    setError(null);
    try {
      const coordinates = await requestCurrentForegroundCoordinates();
      setLatitude(coordinates.latitude.toFixed(6));
      setLongitude(coordinates.longitude.toFixed(6));
      setPrecision(
        coordinates.precisionLocalisation === undefined
          ? ''
          : String(coordinates.precisionLocalisation),
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Position GPS indisponible pour le moment.',
      );
    } finally {
      setGettingLocation(false);
    }
  }

  function handlePickFromMap(coords: MapCoordinates) {
    setLatitude(coords.latitude.toFixed(6));
    setLongitude(coords.longitude.toFixed(6));
    setPrecision('');
  }

  async function handleSubmit() {
    setError(null);

    if (photos.length === 0) {
      setError('Au moins une photo du dépôt est obligatoire pour enregistrer votre signalement.');
      return;
    }

    try {
      const lat = parseOptionalCoordinate(latitude, -90, 90);
      const lon = parseOptionalCoordinate(longitude, -180, 180);
      const precisionNumber = precision.trim()
        ? Number(precision.trim().replace(',', '.'))
        : undefined;

      if ((lat === undefined) !== (lon === undefined)) {
        throw new Error(
          'Renseignez la latitude et la longitude ensemble, ou laissez les deux vides.',
        );
      }
      if (
        precisionNumber !== undefined &&
        (!Number.isFinite(precisionNumber) || precisionNumber < 0)
      ) {
        throw new Error('La précision GPS doit être un nombre positif.');
      }

      const payload: CreateReportPayload = {
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(selectedWasteTypeIds.length
          ? { contenus: selectedWasteTypeIds.map((idTypeDechet) => ({ idTypeDechet })) }
          : {}),
        ...(locationDescription.trim()
          ? { descriptionLocalisation: locationDescription.trim() }
          : {}),
        ...(lat !== undefined && lon !== undefined
          ? {
              latitude: lat,
              longitude: lon,
              ...(precisionNumber !== undefined ? { precisionLocalisation: precisionNumber } : {}),
            }
          : {}),
      };

      const fingerprint = JSON.stringify({ payload, photoUris: photos.map((item) => item.uri) });
      if (!idempotencyRef.current || idempotencyRef.current.fingerprint !== fingerprint) {
        idempotencyRef.current = { fingerprint, key: createReportIdempotencyKey() };
      }

      const idempotencyKey = idempotencyRef.current.key;
      if (profile?.utilisateurId) {
        await saveMobileDraft<CitizenReportDraft>(profile.utilisateurId, CITIZEN_REPORT_DRAFT_SCOPE, {
          photos,
          description,
          selectedWasteTypeIds,
          locationDescription,
          latitude,
          longitude,
          precision,
          idempotency: idempotencyRef.current,
        });
      }
      setBusy(true);
      const primaryPhoto = photos[0];
      if (!primaryPhoto) throw new Error('La photo principale est absente.');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);
      let createdReport: Awaited<ReturnType<typeof submitReportWithPhoto>>;
      try {
        createdReport = await submitReportWithPhoto(
          payload,
          idempotencyKey,
          primaryPhoto,
          controller.signal,
        );
      } catch (submissionError) {
        const message = submissionError instanceof Error ? submissionError.message : '';
        const multipartFailure = /UnsupportedFormData|FormDataPart/i.test(message);
        const networkFailure =
          !multipartFailure &&
          (submissionError instanceof TypeError ||
            (submissionError instanceof ApiRequestError &&
              (submissionError.status === 408 ||
                submissionError.status === 429 ||
                submissionError.status >= 500)) ||
            (typeof submissionError === 'object' &&
              submissionError !== null &&
              'name' in submissionError &&
              (submissionError.name === 'AbortError' || submissionError.name === 'NetworkError')));

        if (!networkFailure) throw submissionError;
        if (!profile?.utilisateurId) {
          throw new Error(
            'Votre profil doit être chargé avant de conserver un signalement hors ligne.',
          );
        }

        await queueOfflineReport({
          ownerId: profile.utilisateurId,
          idempotencyKey,
          payload,
          photos,
        });
        idempotencyRef.current = null;
        await clearMobileDraft(profile.utilisateurId, CITIZEN_REPORT_DRAFT_SCOPE);
        successHaptic();
        router.replace('/(citizen)/home');
        return;
      } finally {
        clearTimeout(timeout);
      }

      let photosFailed = 0;
      for (const extraPhoto of photos.slice(1)) {
        try {
          await uploadReportPhoto(createdReport.idSignalement, extraPhoto);
        } catch {
          photosFailed += 1;
        }
      }
      idempotencyRef.current = null;
      if (profile?.utilisateurId) {
        await clearMobileDraft(profile.utilisateurId, CITIZEN_REPORT_DRAFT_SCOPE);
      }
      successHaptic();
      router.replace({
        pathname: '/(citizen)/reports/[id]',
        params: {
          id: createdReport.idSignalement,
          ...(photosFailed > 0 ? { photosFailed: String(photosFailed) } : {}),
        },
      });
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Impossible d’enregistrer le signalement.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-[#F4F6F4]"
    >
      {/* Top Header */}
      <View
        className="flex-row items-center justify-between border-b border-line-subtle bg-white px-5 pb-3.5"
        style={{ paddingTop: Math.max(insets.top + 8, 44) }}
      >
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(citizen)/home'))}
          className="h-10 w-10 items-center justify-center rounded-2xl bg-surface-base border border-line-subtle"
        >
          <AppIcon name="back" size={18} color={COLORS.ink900} />
        </TouchableOpacity>
        <Text style={{ fontFamily: FONTS.heading, fontSize: 16, color: COLORS.ink900 }}>
          Nouveau signalement
        </Text>
        <TouchableOpacity
          onPress={() => router.replace('/(citizen)/home')}
          className="h-10 w-10 items-center justify-center rounded-2xl bg-surface-base border border-line-subtle"
        >
          <AppIcon name="close" size={18} color={COLORS.ink500} />
        </TouchableOpacity>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* 1. PHOTOS DU DÉPÔT */}
        <View className="rounded-3xl border border-line-subtle bg-white p-5" style={CARD_SHADOW}>
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2.5">
              <View className="h-8 w-8 items-center justify-center rounded-xl bg-brand-mist">
                <Text className="text-xs font-extrabold text-brand-forest">1</Text>
              </View>
              <View>
                <Text className="text-sm font-extrabold text-ink-900">Preuve photo</Text>
                <Text className="text-[11px] text-ink-500">Obligatoire • 1 à 3 images</Text>
              </View>
            </View>
            <View className="rounded-full bg-brand-mist px-2.5 py-1 border border-eco-100">
              <Text className="text-[11px] font-extrabold text-brand-forest">
                {photos.length}/3
              </Text>
            </View>
          </View>

          {photos.length ? (
            <View className="mt-4 flex-row flex-wrap gap-2.5">
              {photos.map((item, index) => (
                <View
                  key={item.uri}
                  className="overflow-hidden rounded-2xl border border-line-subtle bg-surface-base"
                  style={{ width: '48%' }}
                >
                  <Image
                    source={{ uri: item.uri }}
                    resizeMode="cover"
                    style={{ width: '100%', height: 126 }}
                  />
                  <View className="flex-row items-center justify-between px-2.5 py-2">
                    <Text className="text-[10px] font-extrabold text-ink-700">
                      {index === 0 ? 'Principale' : `Photo ${index + 1}`}
                    </Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Supprimer la photo ${index + 1}`}
                      onPress={() => {
                        const removed = photos[index];
                        if (removed) void deleteMobileDraftPhoto(removed.uri);
                        setPhotos((current) => current.filter((_, i) => i !== index));
                      }}
                      disabled={busy || mediaBusy}
                      className="h-6 w-6 items-center justify-center rounded-full bg-rose-100"
                    >
                      <AppIcon name="close" size={12} color="#BE123C" strokeWidth={2.5} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View className="mt-4 min-h-[140px] items-center justify-center rounded-2xl border-2 border-dashed border-eco-400/50 bg-brand-mist/40 p-5">
              <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brand-mist border border-eco-100">
                <AppIcon name="camera" size={24} color={COLORS.forest} />
              </View>
              <Text className="mt-3 text-sm font-extrabold text-ink-900">
                Ajoutez une photo du dépôt
              </Text>
              <Text className="mt-1 text-center text-xs leading-5 text-ink-500">
                Cadrez clairement les déchets pour accélérer la qualification.
              </Text>
            </View>
          )}

          <View className="mt-3.5 flex-row gap-2.5">
            <TouchableOpacity
              onPress={() => void takePhoto()}
              disabled={mediaBusy || busy || !draftReady || photos.length >= 3}
              className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-brand-forest py-3.5 disabled:opacity-50"
            >
              <AppIcon name="camera" size={16} color="#FFFFFF" />
              <Text className="text-xs font-extrabold text-white">Appareil photo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void chooseGallery()}
              disabled={mediaBusy || busy || !draftReady || photos.length >= 3}
              className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-line-strong bg-white py-3.5 disabled:opacity-50"
            >
              <AppIcon name="gallery" size={16} color={COLORS.ink900} />
              <Text className="text-xs font-extrabold text-ink-900">Galerie</Text>
            </TouchableOpacity>
          </View>
          {mediaBusy ? (
            <View className="mt-3 flex-row items-center gap-2">
              <ActivityIndicator size="small" color={COLORS.forest} />
              <Text className="text-xs text-ink-500">Optimisation des images…</Text>
            </View>
          ) : null}
        </View>

        {/* 2. LOCALISATION + VRAIE MINI-CARTE INTERACTIVE */}
        <View
          className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
          style={CARD_SHADOW}
        >
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center gap-2.5">
              <View className="h-8 w-8 items-center justify-center rounded-xl bg-brand-mist">
                <Text className="text-xs font-extrabold text-brand-forest">2</Text>
              </View>
              <View>
                <Text className="text-sm font-extrabold text-ink-900">Localisation</Text>
                <Text className="text-[11px] text-ink-500">GPS ou pointez sur la carte</Text>
              </View>
            </View>

            <Pressable
              onPress={() => void refreshLocation()}
              disabled={gettingLocation || busy}
              className="flex-row items-center gap-1.5 rounded-xl bg-brand-mist px-3 py-2 border border-eco-100"
            >
              {gettingLocation ? (
                <ActivityIndicator size="small" color={COLORS.forest} />
              ) : (
                <AppIcon name="crosshair" size={14} color={COLORS.forest} />
              )}
              <Text className="text-[11px] font-extrabold text-brand-forest">
                {pickedCoords ? 'GPS actuel' : 'Ma position'}
              </Text>
            </Pressable>
          </View>

          <InteractiveMap
            center={pickedCoords ?? DAKAR_CENTER}
            zoom={pickedCoords ? 15 : 12}
            height={210}
            pickerMode
            pickedLocation={pickedCoords}
            onPickLocation={handlePickFromMap}
            onRequestGps={() => void refreshLocation()}
            gpsLoading={gettingLocation}
            showFitButton={false}
            accessibilityLabel="Sélecteur de position sur la carte"
          />

          {pickedCoords ? (
            <View className="mt-3 flex-row items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
              <View className="flex-row items-center gap-2 flex-1">
                <AppIcon name="pin" size={15} color="#047857" />
                <Text className="text-xs font-bold text-emerald-950">
                  {pickedCoords.latitude.toFixed(5)}, {pickedCoords.longitude.toFixed(5)}
                  {precision ? ` (±${Math.round(Number(precision))} m)` : ''}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setLatitude('');
                  setLongitude('');
                  setPrecision('');
                }}
              >
                <Text className="text-[11px] font-bold text-rose-700">Effacer</Text>
              </Pressable>
            </View>
          ) : null}

          <TextInput
            value={locationDescription}
            onChangeText={setLocationDescription}
            maxLength={1000}
            placeholder="Quartier, rue ou repère visuel (facultatif)…"
            placeholderTextColor={COLORS.ink400}
            className="mt-3 rounded-xl border border-line-strong bg-surface-base px-4 py-3 text-sm text-ink-900"
          />
        </View>

        {/* 3. DESCRIPTION & TYPES DE DÉCHETS */}
        <View
          className="mt-4 rounded-3xl border border-line-subtle bg-white p-5"
          style={CARD_SHADOW}
        >
          <View className="flex-row items-center gap-2.5 mb-3">
            <View className="h-8 w-8 items-center justify-center rounded-xl bg-brand-mist">
              <Text className="text-xs font-extrabold text-brand-forest">3</Text>
            </View>
            <View>
              <Text className="text-sm font-extrabold text-ink-900">Détails & catégories</Text>
              <Text className="text-[11px] text-ink-500">Facultatif</Text>
            </View>
          </View>

          {wasteTypes.length > 0 ? (
            <View className="mb-3 flex-row flex-wrap gap-2">
              {wasteTypes.map((item) => {
                const selected = selectedWasteTypeIds.includes(item.idTypeDechet);
                return (
                  <TouchableOpacity
                    key={item.idTypeDechet}
                    onPress={() => {
                      tapHaptic();
                      setSelectedWasteTypeIds((current) =>
                        selected
                          ? current.filter((id) => id !== item.idTypeDechet)
                          : [...current, item.idTypeDechet],
                      );
                    }}
                    className={`flex-row items-center gap-1.5 rounded-full px-3.5 py-2 ${
                      selected ? 'bg-brand-forest' : 'border border-line-strong bg-surface-base'
                    }`}
                  >
                    {selected ? (
                      <AppIcon name="check" size={12} color="#6EE7B7" strokeWidth={2.6} />
                    ) : null}
                    <Text
                      className={`text-xs font-bold ${selected ? 'text-white' : 'text-ink-700'}`}
                    >
                      {item.libelle}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}

          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            maxLength={5000}
            textAlignVertical="top"
            placeholder="Décrivez brièvement le dépôt (nature, volume, accès)…"
            placeholderTextColor={COLORS.ink400}
            className="min-h-[88px] rounded-xl border border-line-strong bg-surface-base px-4 py-3 text-sm text-ink-900"
          />
        </View>

        {error ? (
          <View className="mt-4">
            <FeedbackBanner tone="error" message={error} />
          </View>
        ) : null}

        <TouchableOpacity
          onPress={() => void handleSubmit()}
          disabled={busy || mediaBusy || !draftReady}
          className="mt-6"
        >
          <LinearGradient
            colors={photos.length === 0 ? ['#55665F', '#3E4F48'] : ['#115E46', '#0A2E23']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{
              minHeight: 54,
              borderRadius: 18,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              ...CARD_SHADOW,
            }}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <AppIcon name="send" size={17} color="#6EE7B7" />
                <Text className="text-center font-extrabold text-white text-base">
                  {photos.length ? 'Envoyer le signalement' : 'Ajoutez d’abord une photo'}
                </Text>
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
