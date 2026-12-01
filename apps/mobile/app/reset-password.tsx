import { useEffect, useState } from 'react';
import { Link } from 'expo-router';
import * as Linking from 'expo-linking';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../src/lib/supabase';
import { AuthScreenFrame } from '../src/ui/AuthScreenFrame';
import { FeedbackBanner } from '../src/ui/FeedbackBanner';
import { AppIcon } from '../src/ui/Icon';
import { COLORS } from '../src/ui/theme';

export default function ResetPasswordScreen() {
  const incomingUrl = Linking.useLinkingURL();
  const [checking, setChecking] = useState(true);
  const [recoveryAvailable, setRecoveryAvailable] = useState(false);
  const [complete, setComplete] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    async function prepareRecovery() {
      setChecking(true);
      setError(null);
      try {
        if (incomingUrl) {
          const parsed = new URL(incomingUrl);
          const query = new URLSearchParams(parsed.search);
          const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''));
          const param = (key: string) => query.get(key) ?? hash.get(key);
          const callbackError = param('error_description') ?? param('error');
          if (callbackError) {
            throw new Error('Le lien est invalide ou a expiré. Demandez-en un nouveau.');
          }

          const code = param('code');
          const tokenHash = param('token_hash');
          const accessToken = param('access_token');
          const refreshToken = param('refresh_token');
          const flowType = param('type');

          if (code) {
            const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
            if (exchangeError) throw exchangeError;
          } else if (tokenHash && flowType === 'recovery') {
            const { error: verifyError } = await supabase.auth.verifyOtp({
              token_hash: tokenHash,
              type: 'recovery',
            });
            if (verifyError) throw verifyError;
          } else if (accessToken && refreshToken) {
            const { error: sessionError } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (sessionError) throw sessionError;
          }
        }

        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session) {
          throw new Error(
            'Aucune session de récupération valide. Demandez un nouveau lien depuis la connexion.',
          );
        }
        if (active) setRecoveryAvailable(true);
      } catch (reason) {
        if (active) {
          setRecoveryAvailable(false);
          setError(
            reason instanceof Error
              ? reason.message
              : 'Le lien de récupération est invalide ou a expiré.',
          );
        }
      } finally {
        if (active) setChecking(false);
      }
    }

    void prepareRecovery();
    return () => {
      active = false;
    };
  }, [incomingUrl]);

  async function handleSubmit() {
    if (busy || !recoveryAvailable || password.length < 12 || password !== confirmation) return;
    setBusy(true);
    setError(null);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setComplete(true);
      await supabase.auth.signOut();
    } catch {
      setError(
        "Le mot de passe n'a pas pu être modifié. Le lien a peut-être expiré ; demandez-en un nouveau.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreenFrame
      eyebrow="Sécurité du compte"
      title={complete ? 'Mot de passe modifié' : 'Nouveau mot de passe'}
      description={
        complete
          ? 'Votre mot de passe a été mis à jour. Vous pouvez maintenant vous connecter.'
          : 'Définissez au moins 12 caractères et confirmez votre saisie.'
      }
    >
      {checking ? (
        <View className="items-center py-6">
          <ActivityIndicator color={COLORS.forest} />
          <Text className="mt-3 text-xs font-semibold text-ink-500">Vérification du lien…</Text>
        </View>
      ) : complete ? (
        <View>
          <FeedbackBanner
            tone="success"
            title="Votre compte est prêt"
            message="La session de récupération a été fermée après la modification du mot de passe."
          />
          <Link
            className="mt-5 text-center text-xs font-extrabold text-brand-forest"
            href="/sign-in"
          >
            Se connecter
          </Link>
        </View>
      ) : !recoveryAvailable ? (
        <View>
          <FeedbackBanner
            tone="error"
            message={
              error ??
              'Ce lien est invalide ou a expiré. Demandez un nouveau lien de réinitialisation.'
            }
          />
          <Link
            className="mt-5 text-center text-xs font-extrabold text-brand-forest"
            href="/forgot-password"
          >
            Demander un nouveau lien
          </Link>
        </View>
      ) : (
        <>
          <Text className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600">
            Nouveau mot de passe
          </Text>
          <View className="mt-2 min-h-[50px] flex-row items-center rounded-2xl border border-line-strong bg-surface-base px-3.5">
            <AppIcon name="lock" size={17} color={COLORS.ink400} />
            <TextInput
              accessibilityLabel="Nouveau mot de passe, 12 caractères minimum"
              autoCapitalize="none"
              autoComplete="new-password"
              className="ml-2.5 flex-1 py-3 text-sm text-ink-900"
              onChangeText={setPassword}
              placeholder="12 caractères minimum"
              placeholderTextColor={COLORS.ink400}
              secureTextEntry={!showPassword}
              textContentType="newPassword"
              value={password}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowPassword((visible) => !visible)}
              hitSlop={10}
              className="pl-2"
            >
              <AppIcon name={showPassword ? 'eyeOff' : 'eye'} size={18} color={COLORS.forest} />
            </Pressable>
          </View>

          <Text className="mt-4 text-[11px] font-extrabold uppercase tracking-wider text-ink-600">
            Confirmer le mot de passe
          </Text>
          <View className="mt-2 min-h-[50px] flex-row items-center rounded-2xl border border-line-strong bg-surface-base px-3.5">
            <AppIcon name="lock" size={17} color={COLORS.ink400} />
            <TextInput
              accessibilityLabel="Confirmer le nouveau mot de passe"
              autoCapitalize="none"
              autoComplete="new-password"
              className="ml-2.5 flex-1 py-3 text-sm text-ink-900"
              onChangeText={setConfirmation}
              placeholder="Saisissez-le à nouveau"
              placeholderTextColor={COLORS.ink400}
              secureTextEntry={!showPassword}
              textContentType="newPassword"
              value={confirmation}
            />
          </View>

          {password && confirmation && password !== confirmation ? (
            <Text
              accessibilityRole="alert"
              className="mt-3 text-xs font-semibold text-status-danger"
            >
              Les deux mots de passe ne correspondent pas.
            </Text>
          ) : null}

          {error ? (
            <View className="mt-4">
              <FeedbackBanner tone="error" message={error} />
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              disabled: busy || password.length < 12 || password !== confirmation,
            }}
            disabled={busy || password.length < 12 || password !== confirmation}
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
                alignItems: 'center',
                justifyContent: 'center',
                opacity: busy || password.length < 12 || password !== confirmation ? 0.5 : 1,
              }}
            >
              <Text className="text-sm font-extrabold text-white">
                {busy ? 'Mise à jour…' : 'Enregistrer le mot de passe'}
              </Text>
            </LinearGradient>
          </Pressable>
        </>
      )}
      <View className="mt-6 flex-row justify-center border-t border-line-subtle pt-5">
        <Link className="text-xs font-extrabold text-brand-forest" href="/sign-in">
          Retour à la connexion
        </Link>
      </View>
    </AuthScreenFrame>
  );
}
