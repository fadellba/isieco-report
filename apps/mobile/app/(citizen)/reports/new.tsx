import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { queueOfflineReport } from '../../../src/features/reports/offline-report-outbox';
import {
  createReportIdempotencyKey,
  listAvailableWasteTypes,
  submitReportWithPhoto,
  reverseGeocodeLocation,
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
  const [resolvingLocality, setResolvingLocality] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const localityLookupVersionRef = useRef(0);
  const locationEditedRef = useRef(false);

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
        setPhotos((current) => [...current, ...selected].slice(0, 3));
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
      if (captured) setPhotos((current) => [...current, captured].slice(0, 3));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de prendre la photo.');
    } finally {
      setMediaBusy(false);
    }
  }

  const lookupLocality = useCallback(
    async (latitudeValue: number, longitudeValue: number) => {
      const requestVersion = ++localityLookupVersionRef.current;
      setResolvingLocality(true);
      try {
        const result = await reverseGeocodeLocation(latitudeValue, longitudeValue);
        if (
          requestVersion === localityLookupVersionRef.current &&
          !locationEditedRef.current &&
          result.label
        ) {
          setLocationDescription(result.label);
        }
      } catch {
        // The citizen can still enter a street, neighbourhood or landmark manually.
      } finally {
        if (requestVersion === localityLookupVersionRef.current) {
          setResolvingLocality(false);
        }
      }
    },
    [],
  );

  const refreshLocation = useCallback(
    async (silent = false) => {
      if (!silent) tapHaptic();
      setGettingLocation(true);
      setError(null);
      locationEditedRef.current = false;
      try {
        const coordinates = await requestCurrentForegroundCoordinates();
        setLatitude(coordinates.latitude.toFixed(6));
        setLongitude(coordinates.longitude.toFixed(6));
        setPrecision(
          coordinates.precisionLocalisation === undefined
            ? ''
            : String(coordinates.precisionLocalisation),
        );
        await lookupLocality(coordinates.latitude, coordinates.longitude);
      } catch (reason) {
        setError(
          reason instanceof Error ? reason.message : 'Position GPS indisponible pour le moment.',
        );
      } finally {
        setGettingLocation(false);
      }
    },
    [lookupLocality],
  );

  useEffect(() => {
    void refreshLocation(true);
  }, [refreshLocation]);

  function handlePickFromMap(coords: MapCoordinates) {
    locationEditedRef.current = false;
    setLatitude(coords.latitude.toFixed(6));
    setLongitude(coords.longitude.toFixed(6));
    setPrecision('');
    void lookupLocality(coords.latitude, coords.longitude);
  }

  async function handleSubmit() {
    setError(null);

    if (photos.length === 0) {
      setError('Au moins une photo du dépôt est obligatoire pour enregistrer votre signalement.');
      return;
    }

    try {
      setBusy(true);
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

      let localityLabel = locationDescription.trim();
      if (!localityLabel && lat !== undefined && lon !== undefined) {
        try {
          localityLabel = (await reverseGeocodeLocation(lat, lon)).label?.trim() ?? '';
        } catch {
          // Keep manual address entry available if reverse geocoding is unavailable.
        }
      }

      const payload: CreateReportPayload = {
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(selectedWasteTypeIds.length
          ? { contenus: selectedWasteTypeIds.map((idTypeDechet) => ({ idTypeDechet })) }
          : {}),
        ...(localityLabel ? { descriptionLocalisation: localityLabel } : {}),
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
                      onPress={() => setPhotos((current) => current.filter((_, i) => i !== index))}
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
              disabled={mediaBusy || busy || photos.length >= 3}
              className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-brand-forest py-3.5 disabled:opacity-50"
            >
              <AppIcon name="camera" size={16} color="#FFFFFF" />
              <Text className="text-xs font-extrabold text-white">Appareil photo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void chooseGallery()}
              disabled={mediaBusy || busy || photos.length >= 3}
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
                <View className="flex-1">
                  <Text className="text-xs font-bold text-emerald-950">
                    {locationDescription ||
                      (resolvingLocality ? 'Recherche de la rue ou du quartier…' : 'Position GPS enregistrée')}
                  </Text>
                  {precision ? (
                    <Text className="mt-0.5 text-[10px] text-emerald-800">
                      Précision estimée : ±{Math.round(Number(precision))} m
                    </Text>
                  ) : null}
                </View>
              </View>
              <Pressable
                onPress={() => {
                  localityLookupVersionRef.current += 1;
                  locationEditedRef.current = false;
                  setResolvingLocality(false);
                  setLocationDescription('');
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
            onChangeText={(value) => {
              locationEditedRef.current = true;
              setLocationDescription(value);
            }}
            maxLength={1000}
            placeholder="Rue, quartier, ville ou repère visuel…"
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
          disabled={busy || mediaBusy}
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
