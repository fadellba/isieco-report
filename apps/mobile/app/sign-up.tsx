import { useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../src/lib/supabase';
import { useMobileAuth } from '../src/features/auth/mobile-auth-context';
import { AuthScreenFrame } from '../src/ui/AuthScreenFrame';
import { FeedbackBanner } from '../src/ui/FeedbackBanner';
import { AppIcon } from '../src/ui/Icon';
import { tapHaptic } from '../src/ui/haptics';
import { COLORS } from '../src/ui/theme';

export default function SignUpScreen() {
  const router = useRouter();
  const {
    profile,
    loading: profileLoading,
    error: profileError,
    refreshProfile,
  } = useMobileAuth();
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);

  useEffect(() => {
    if (!accountCreated || profileLoading || !profile) return;
    const hasCitizenRole = profile.roles.some((role) => role.code === 'CITOYEN');
    if (hasCitizenRole) {
      router.replace('/');
    } else {
      setError("Le compte est créé, mais le profil citoyen n'a pas encore été activé.");
    }
  }, [accountCreated, profile, profileLoading, router]);

  async function handleSubmit() {
    if (
      busy ||
      nom.trim().length < 2 ||
      prenom.trim().length < 2 ||
      !email.trim() ||
      password.length < 8
    ) {
      return;
    }
    tapHaptic();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const { data, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { nom: nom.trim(), prenom: prenom.trim() } },
      });
      if (authError) {
        if (
          authError.message?.toLowerCase().includes('rate limit') ||
          (authError as { code?: string }).code === 'over_email_send_rate_limit'
        ) {
          setError(
            "Limite d'envoi d'e-mails atteinte sur le serveur Supabase. Veuillez patienter quelques instants.",
          );
        } else if (
          authError.message?.toLowerCase().includes('already registered') ||
          (authError as { code?: string }).code === 'user_already_exists'
        ) {
          setError('Un compte existe déjà avec cette adresse e-mail. Veuillez vous connecter.');
        } else {
          setError(
            authError.message ||
              'La création du compte est impossible. Vérifiez les informations ou réessayez.',
          );
        }
        return;
      }
      if (data.session) {
        setAccountCreated(true);
        setMessage('Votre compte est créé. Préparation de votre espace citoyen…');
        return;
      }
      setMessage('Votre compte a été créé. Consultez vos e-mails pour confirmer votre adresse.');
    } catch {
      setError('La création du compte est momentanément indisponible. Réessayez.');
    } finally {
      setBusy(false);
    }
  }

  const canSubmit =
    !busy &&
    !accountCreated &&
    nom.trim().length >= 2 &&
    prenom.trim().length >= 2 &&
    Boolean(email.trim()) &&
    password.length >= 8;

  return (
    <AuthScreenFrame
      eyebrow="Inscription citoyenne"
      title="Créer un compte"
      description="Rejoignez le réseau citoyen pour signaler les dépôts sauvages et suivre les interventions."
    >
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Text className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600">
            Prénom
          </Text>
          <View className="mt-2 min-h-[48px] flex-row items-center rounded-2xl border border-line-strong bg-surface-base px-3">
            <AppIcon name="user" size={16} color={COLORS.ink400} />
            <TextInput
              autoCapitalize="words"
              className="ml-2 flex-1 py-2.5 text-sm text-ink-900"
              onChangeText={setPrenom}
              placeholder="Fatou"
              placeholderTextColor={COLORS.ink400}
              value={prenom}
            />
          </View>
        </View>
        <View className="flex-1">
          <Text className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600">
            Nom
          </Text>
          <View className="mt-2 min-h-[48px] flex-row items-center rounded-2xl border border-line-strong bg-surface-base px-3">
            <TextInput
              autoCapitalize="words"
              className="flex-1 py-2.5 text-sm text-ink-900"
              onChangeText={setNom}
              placeholder="Diallo"
              placeholderTextColor={COLORS.ink400}
              value={nom}
            />
          </View>
        </View>
      </View>

      <View className="mt-4">
        <Text className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600">
          Adresse e-mail
        </Text>
        <View className="mt-2 min-h-[50px] flex-row items-center rounded-2xl border border-line-strong bg-surface-base px-3.5">
          <AppIcon name="mail" size={17} color={COLORS.ink400} />
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            className="ml-2.5 flex-1 py-3 text-sm text-ink-900"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="nom@exemple.sn"
            placeholderTextColor={COLORS.ink400}
            value={email}
          />
        </View>
      </View>

      <View className="mt-4">
        <Text className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600">
          Mot de passe
        </Text>
        <View className="mt-2 min-h-[50px] flex-row items-center rounded-2xl border border-line-strong bg-surface-base px-3.5">
          <AppIcon name="lock" size={17} color={COLORS.ink400} />
          <TextInput
            autoCapitalize="none"
            className="ml-2.5 flex-1 py-3 text-sm text-ink-900"
            onChangeText={setPassword}
            placeholder="8 caractères minimum"
            placeholderTextColor={COLORS.ink400}
            secureTextEntry={!showPassword}
            value={password}
          />
          <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={10} className="pl-2">
            <AppIcon name={showPassword ? 'eyeOff' : 'eye'} size={18} color={COLORS.forest} />
          </Pressable>
        </View>
      </View>

      {error ? (
        <View className="mt-4">
          <FeedbackBanner tone="error" message={error} />
        </View>
      ) : null}

      {message ? (
        <View className="mt-4">
          <FeedbackBanner tone="success" title="Compte créé" message={message} />
        </View>
      ) : null}

      {accountCreated && profileError ? (
        <View className="mt-4">
          <FeedbackBanner
            tone="error"
            title="Activation du profil incomplète"
            message={profileError}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => void refreshProfile()}
            className="mt-3 min-h-[44px] items-center justify-center rounded-xl border border-line-strong bg-white px-4"
          >
            <Text className="text-xs font-extrabold text-brand-forest">
              Réessayer la vérification
            </Text>
          </Pressable>
        </View>
      ) : null}

      <Pressable disabled={!canSubmit} onPress={() => void handleSubmit()} className="mt-6">
        <LinearGradient
          colors={['#115E46', '#0A2E23']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{
            minHeight: 52,
            borderRadius: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            opacity: !canSubmit ? 0.5 : 1,
          }}
        >
          {busy || (accountCreated && profileLoading) ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <>
              <Text className="text-sm font-extrabold text-white">
                {accountCreated ? 'Activation en cours…' : 'Créer mon compte'}
              </Text>
              {!accountCreated ? (
                <AppIcon name="arrowRight" size={16} color="#6EE7B7" strokeWidth={2.4} />
              ) : null}
            </>
          )}
        </LinearGradient>
      </Pressable>

      <View className="mt-6 items-center border-t border-line-subtle pt-5">
        <Text className="text-xs text-ink-500">
          Déjà inscrit ?{' '}
          <Link className="font-extrabold text-brand-forest" href="/sign-in">
            Se connecter
          </Link>
        </Text>
      </View>
    </AuthScreenFrame>
  );
}
