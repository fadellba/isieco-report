import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileAuth } from '../features/auth/mobile-auth-context';
import { api } from '../lib/api';
import type { AuthenticatedProfile } from '@isieco/shared';
import { BrandMark } from './BrandMark';
import { FeedbackBanner } from './FeedbackBanner';
import { AppIcon } from './Icon';
import { StatusBadge } from './StatusBadge';
import { tapHaptic } from './haptics';
import { CARD_SHADOW, COLORS, FONTS } from './theme';

interface ProfileScreenProps {
  currentSpace: 'citizen' | 'agent';
}

export function ProfileScreen({ currentSpace }: ProfileScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile, signOut, refreshProfile } = useMobileAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [draftNom, setDraftNom] = useState(profile?.nom ?? '');
  const [draftPrenom, setDraftPrenom] = useState(profile?.prenom ?? '');
  const [draftTelephone, setDraftTelephone] = useState(profile?.telephone ?? '');

  const hasCitizen = profile?.roles.some((role) => role.code === 'CITOYEN') ?? false;
  const hasAgent = profile?.roles.some((role) => role.code === 'AGENT_TERRAIN') ?? false;
  const canSwitch = currentSpace === 'citizen' ? hasAgent : hasCitizen;
  const nextSpace = currentSpace === 'citizen' ? 'agent' : 'citizen';

  const displayName = profile?.prenom
    ? `${profile.prenom} ${profile.nom}`
    : (profile?.nom ?? 'Votre profil');
  const initials =
    [profile?.prenom?.[0], profile?.nom?.[0]].filter(Boolean).join('').toUpperCase() || 'IS';

  useEffect(() => {
    if (!editingProfile) {
      setDraftNom(profile?.nom ?? '');
      setDraftPrenom(profile?.prenom ?? '');
      setDraftTelephone(profile?.telephone ?? '');
    }
  }, [profile?.nom, profile?.prenom, profile?.telephone, editingProfile]);

  async function handleSaveProfile() {
    const nom = draftNom.trim();
    const prenom = draftPrenom.trim();
    const telephone = draftTelephone.trim();
    if (nom.length < 2 || nom.length > 100) {
      setError('Le nom doit comporter entre 2 et 100 caractères.');
      return;
    }
    if (prenom.length > 100 || telephone.length > 30) {
      setError('Le prénom ou le téléphone dépasse la longueur autorisée.');
      return;
    }

    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      await api.request<AuthenticatedProfile>('/accounts/me', {
        method: 'PATCH',
        body: JSON.stringify({ nom, prenom, telephone }),
      });
      await refreshProfile();
      setEditingProfile(false);
      setNotice('Vos informations personnelles ont été mises à jour.');
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Impossible de mettre à jour votre profil.',
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSignOut() {
    if (busy) return;
    tapHaptic();
    setBusy(true);
    setError(null);
    try {
      await signOut();
      router.replace('/sign-in');
    } catch {
      setError('La déconnexion a échoué. Vérifiez votre connexion et réessayez.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-[#F4F6F4]"
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: Math.max(insets.top + 10, 44),
        paddingBottom: 40,
      }}
    >
      <View className="flex-row items-center justify-between">
        <BrandMark size="sm" />
        <StatusBadge
          label={currentSpace === 'agent' ? 'Espace agent' : 'Espace citoyen'}
          tone="brand"
        />
      </View>

      {/* Profile Hero Card */}
      <LinearGradient
        colors={['#0A2E23', '#115E46']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          marginTop: 20,
          borderRadius: 26,
          padding: 20,
          flexDirection: 'row',
          alignItems: 'center',
          ...CARD_SHADOW,
        }}
      >
        <View
          style={{
            width: 60,
            height: 60,
            borderRadius: 20,
            backgroundColor: 'rgba(255,255,255,0.16)',
            borderWidth: 1.5,
            borderColor: 'rgba(110,231,183,0.45)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontFamily: FONTS.display, fontSize: 20, color: '#FFFFFF' }}>
            {initials}
          </Text>
        </View>
        <View className="ml-4 min-w-0 flex-1">
          <Text
            style={{ fontFamily: FONTS.display, fontSize: 20, color: '#FFFFFF' }}
            numberOfLines={1}
          >
            {displayName}
          </Text>
          <Text className="mt-0.5 text-xs text-emerald-100/85" numberOfLines={1}>
            {profile?.email ?? 'Adresse e-mail non renseignée'}
          </Text>
          <View className="mt-2.5 flex-row items-center gap-1.5 self-start rounded-full bg-white/15 px-2.5 py-1">
            <AppIcon name="shield" size={12} color="#6EE7B7" />
            <Text className="text-[10px] font-bold text-emerald-100 uppercase tracking-wider">
              Compte {profile?.etatCompte?.toLowerCase() ?? 'actif'}
            </Text>
          </View>
        </View>
      </LinearGradient>

      {currentSpace === 'citizen' ? (
        <View
          className="mt-5 rounded-3xl border border-line-subtle bg-white p-5"
          style={CARD_SHADOW}
        >
          <View className="flex-row items-center justify-between">
            <View className="min-w-0 flex-1 pr-3">
              <Text className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-petrol">
                COORDONNÉES
              </Text>
              <Text className="mt-1 text-base font-extrabold text-ink-900">
                Informations personnelles
              </Text>
            </View>
            {!editingProfile ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setError(null);
                  setNotice(null);
                  setDraftNom(profile?.nom ?? '');
                  setDraftPrenom(profile?.prenom ?? '');
                  setDraftTelephone(profile?.telephone ?? '');
                  setEditingProfile(true);
                }}
                className="rounded-xl bg-brand-mist px-3.5 py-2 border border-eco-100"
              >
                <Text className="text-xs font-extrabold text-brand-forest">Modifier</Text>
              </Pressable>
            ) : null}
          </View>

          {editingProfile ? (
            <View className="mt-4 gap-3">
              <View>
                <Text className="mb-1.5 text-xs font-bold text-ink-700">Nom *</Text>
                <TextInput
                  value={draftNom}
                  onChangeText={setDraftNom}
                  maxLength={100}
                  autoCapitalize="words"
                  editable={!savingProfile}
                  placeholder="Votre nom"
                  placeholderTextColor={COLORS.ink400}
                  className="rounded-xl border border-line-strong bg-surface-base px-4 py-3 text-sm text-ink-900"
                />
              </View>
              <View>
                <Text className="mb-1.5 text-xs font-bold text-ink-700">Prénom</Text>
                <TextInput
                  value={draftPrenom}
                  onChangeText={setDraftPrenom}
                  maxLength={100}
                  autoCapitalize="words"
                  editable={!savingProfile}
                  placeholder="Votre prénom"
                  placeholderTextColor={COLORS.ink400}
                  className="rounded-xl border border-line-strong bg-surface-base px-4 py-3 text-sm text-ink-900"
                />
              </View>
              <View>
                <Text className="mb-1.5 text-xs font-bold text-ink-700">Téléphone</Text>
                <TextInput
                  value={draftTelephone}
                  onChangeText={setDraftTelephone}
                  maxLength={30}
                  keyboardType="phone-pad"
                  editable={!savingProfile}
                  placeholder="+221 ..."
                  placeholderTextColor={COLORS.ink400}
                  className="rounded-xl border border-line-strong bg-surface-base px-4 py-3 text-sm text-ink-900"
                />
              </View>
              <View className="flex-row gap-2.5 pt-1">
                <Pressable
                  accessibilityRole="button"
                  disabled={savingProfile}
                  onPress={() => {
                    setEditingProfile(false);
                    setError(null);
                  }}
                  className="flex-1 items-center rounded-xl border border-line-strong bg-white py-3 disabled:opacity-50"
                >
                  <Text className="text-xs font-bold text-ink-700">Annuler</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={savingProfile}
                  onPress={() => void handleSaveProfile()}
                  className="flex-1 items-center rounded-xl bg-brand-forest py-3 disabled:opacity-50"
                >
                  <Text className="text-xs font-extrabold text-white">
                    {savingProfile ? 'Enregistrement…' : 'Enregistrer'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View className="mt-4 gap-3">
              <ProfileValue label="Nom complet" value={displayName} />
              <ProfileValue label="Téléphone" value={profile?.telephone || 'Non renseigné'} />
              <ProfileValue label="Adresse e-mail" value={profile?.email ?? 'Non renseignée'} />
            </View>
          )}
        </View>
      ) : null}

      <View className="mt-4 rounded-3xl border border-line-subtle bg-white p-5" style={CARD_SHADOW}>
        <Text className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-petrol">
          HABILITATIONS
        </Text>
        <Text className="mt-1 text-base font-extrabold text-ink-900">Rôles actifs</Text>
        {profile?.roles.map((role) => (
          <View
            key={role.code}
            className="mt-3 flex-row items-center justify-between border-t border-line-subtle pt-3"
          >
            <View className="min-w-0 flex-1 pr-3">
              <Text className="text-sm font-bold text-ink-800">{role.libelle ?? role.code}</Text>
              <Text className="mt-0.5 text-[10px] font-medium text-ink-400">{role.code}</Text>
            </View>
            <StatusBadge label="Actif" tone="success" />
          </View>
        ))}
      </View>

      {canSwitch ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            tapHaptic();
            router.replace(nextSpace === 'agent' ? '/(agent)/home' : '/(citizen)/home');
          }}
          className="mt-4 flex-row items-center justify-between rounded-2xl border border-eco-100 bg-white px-4 py-4"
          style={CARD_SHADOW}
        >
          <View className="flex-row items-center gap-3 flex-1 pr-3">
            <View className="h-10 w-10 items-center justify-center rounded-xl bg-brand-mist">
              <AppIcon
                name={nextSpace === 'agent' ? 'truck' : 'camera'}
                size={18}
                color={COLORS.forest}
              />
            </View>
            <View className="min-w-0 flex-1">
              <Text className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-brand-petrol">
                BASCULER D’ESPACE
              </Text>
              <Text className="mt-0.5 text-sm font-extrabold text-ink-900">
                Passer à l’espace {nextSpace === 'agent' ? 'agent terrain' : 'citoyen'}
              </Text>
            </View>
          </View>
          <AppIcon name="chevronRight" size={18} color={COLORS.forest} />
        </Pressable>
      ) : null}

      {notice ? (
        <View className="mt-4">
          <FeedbackBanner tone="success" message={notice} />
        </View>
      ) : null}
      {error ? (
        <View className="mt-4">
          <FeedbackBanner tone="error" message={error} />
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void handleSignOut()}
        className="mt-6 min-h-[52px] flex-row items-center justify-center gap-2 rounded-2xl bg-ink-900 px-5 py-4 disabled:opacity-50"
      >
        <AppIcon name="logout" size={17} color="#FFFFFF" />
        <Text className="text-sm font-extrabold text-white">
          {busy ? 'Déconnexion…' : 'Se déconnecter'}
        </Text>
      </Pressable>

      <Text className="mt-5 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400">
        ISIECO · Propreté urbaine
      </Text>
    </ScrollView>
  );
}

function ProfileValue({ label, value }: { label: string; value: string }) {
  return (
    <View className="border-b border-line-subtle pb-2.5">
      <Text className="text-[10px] font-bold uppercase tracking-wide text-ink-400">{label}</Text>
      <Text className="mt-1 text-sm font-semibold text-ink-900">{value}</Text>
    </View>
  );
}
