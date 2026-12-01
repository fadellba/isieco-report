import { useState } from 'react';
import { Link } from 'expo-router';
import * as Linking from 'expo-linking';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../src/lib/supabase';
import { AuthScreenFrame } from '../src/ui/AuthScreenFrame';
import { FeedbackBanner } from '../src/ui/FeedbackBanner';
import { AppIcon } from '../src/ui/Icon';
import { COLORS } from '../src/ui/theme';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    if (busy || !email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const redirectTo = Linking.createURL('reset-password');
      const { error: requestError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });
      if (requestError) throw requestError;
      setSent(true);
    } catch {
      setError(
        "La demande ne peut pas être envoyée pour le moment. Vérifiez l'adresse saisie et réessayez.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreenFrame
      eyebrow="Récupération"
      title="Mot de passe oublié"
      description="Recevez un lien sécurisé par e-mail pour définir un nouveau mot de passe."
    >
      {sent ? (
        <View>
          <FeedbackBanner
            tone="success"
            title="Vérifiez votre boîte e-mail"
            message="Si cette adresse correspond à un compte, un message contenant un lien de réinitialisation vient d’être envoyé."
          />
          <Link
            className="mt-5 text-center text-xs font-extrabold text-brand-forest"
            href="/sign-in"
          >
            Retour à la connexion
          </Link>
        </View>
      ) : (
        <>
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
              returnKeyType="go"
              textContentType="emailAddress"
              value={email}
            />
          </View>
          {error ? (
            <View className="mt-4">
              <FeedbackBanner tone="error" message={error} />
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || !email.trim() }}
            disabled={busy || !email.trim()}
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
                opacity: busy || !email.trim() ? 0.5 : 1,
              }}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <AppIcon name="send" size={16} color="#6EE7B7" />
                  <Text className="text-sm font-extrabold text-white">Envoyer le lien</Text>
                </>
              )}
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
