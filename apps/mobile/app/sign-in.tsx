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

export default function SignInScreen() {
  const router = useRouter();
  const {
    profile,
    loading: profileLoading,
    error: profileError,
    refreshProfile,
  } = useMobileAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);

  useEffect(() => {
    if (!authenticating || profileLoading) return;
    if (profile) {
      router.replace('/');
      return;
    }
    if (profileError) {
      setError(profileError);
      setAuthenticating(false);
    }
  }, [authenticating, profile, profileError, profileLoading, router]);

  async function handleSubmit() {
    if (busy || !email.trim() || !password) return;
    tapHaptic();
    setError(null);
    setBusy(true);
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) {
        setError(
          'Connexion impossible. Vérifiez vos identifiants ou confirmez votre adresse e-mail.',
        );
        return;
      }
      if (!data.session) {
        setError('La connexion est établie, mais aucune session active n’a été retournée.');
        return;
      }
      setAuthenticating(true);
    } catch {
      setError('Le service de connexion est momentanément indisponible. Réessayez.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreenFrame
      eyebrow="Accès sécurisé"
      title="Bon retour"
      description="Connectez-vous pour signaler un dépôt ou retrouver vos missions terrain."
    >
      <View>
        <Text className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600">
          Adresse e-mail
        </Text>
        <View className="mt-2 min-h-[50px] flex-row items-center rounded-2xl border border-line-strong bg-surface-base px-3.5">
          <AppIcon name="mail" size={17} color={COLORS.ink400} />
          <TextInput
            accessibilityLabel="Adresse e-mail"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            className="ml-2.5 flex-1 py-3 text-sm text-ink-900"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="nom@organisation.sn"
            placeholderTextColor={COLORS.ink400}
            returnKeyType="next"
            textContentType="emailAddress"
            value={email}
          />
        </View>
      </View>

      <View className="mt-4">
        <View className="flex-row items-center justify-between">
          <Text className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600">
            Mot de passe
          </Text>
          <Link className="text-xs font-extrabold text-brand-forest" href="/forgot-password">
            Mot de passe oublié ?
          </Link>
        </View>
        <View className="mt-2 min-h-[50px] flex-row items-center rounded-2xl border border-line-strong bg-surface-base px-3.5">
          <AppIcon name="lock" size={17} color={COLORS.ink400} />
          <TextInput
            accessibilityLabel="Mot de passe"
            autoCapitalize="none"
            autoComplete="current-password"
            className="ml-2.5 flex-1 py-3 text-sm text-ink-900"
            onChangeText={setPassword}
            onSubmitEditing={() => void handleSubmit()}
            placeholder="Votre mot de passe"
            placeholderTextColor={COLORS.ink400}
            returnKeyType="go"
            secureTextEntry={!showPassword}
            textContentType="password"
            value={password}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
            }
            onPress={() => setShowPassword((visible) => !visible)}
            hitSlop={10}
            className="pl-2 py-2"
          >
            <AppIcon name={showPassword ? 'eyeOff' : 'eye'} size={18} color={COLORS.forest} />
          </Pressable>
        </View>
      </View>

      {error ? (
        <View className="mt-4">
          <FeedbackBanner tone="error" message={error} />
        </View>
      ) : null}

      {profileError && !authenticating ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setError(null);
            setAuthenticating(true);
            void refreshProfile();
          }}
          className="mt-3 min-h-[44px] items-center justify-center rounded-xl border border-line-strong bg-white px-4"
        >
          <Text className="text-xs font-extrabold text-brand-forest">
            Réessayer la vérification du profil
          </Text>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Se connecter"
        disabled={busy || authenticating || !email.trim() || !password}
        onPress={() => void handleSubmit()}
        className="mt-6"
      >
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
            opacity: busy || authenticating || !email.trim() || !password ? 0.6 : 1,
          }}
        >
          {busy || authenticating ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <>
              <Text className="text-sm font-extrabold text-white">Se connecter</Text>
              <AppIcon name="arrowRight" size={16} color="#6EE7B7" strokeWidth={2.4} />
            </>
          )}
        </LinearGradient>
      </Pressable>

      <View className="mt-6 items-center border-t border-line-subtle pt-5">
        <Text className="text-xs text-ink-500">
          Nouveau citoyen ?{' '}
          <Link className="font-extrabold text-brand-forest" href="/sign-up">
            Créer un compte gratuit
          </Link>
        </Text>
      </View>
    </AuthScreenFrame>
  );
}
