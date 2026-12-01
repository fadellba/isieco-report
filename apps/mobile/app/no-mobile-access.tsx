import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { AuthScreenFrame } from '../src/ui/AuthScreenFrame';
import { FeedbackBanner } from '../src/ui/FeedbackBanner';
import { useMobileAuth } from '../src/features/auth/mobile-auth-context';

export default function NoMobileAccessScreen() {
  const router = useRouter();
  const { refreshProfile, signOut } = useMobileAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function retryAccess() {
    if (refreshing) return;
    setRefreshing(true);
    setError(null);
    try {
      await refreshProfile();
      router.replace('/');
    } catch {
      setError('La vérification des accès a échoué. Réessayez.');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError(null);
    try {
      await signOut();
      router.replace('/sign-in');
    } catch {
      setError('La déconnexion est momentanément indisponible. Réessayez.');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <AuthScreenFrame
      eyebrow="Accès mobile"
      title="Espace non activé"
      description="Votre compte est authentifié, mais aucune habilitation citoyen ou agent de terrain active n’est associée."
    >
      <FeedbackBanner
        tone="warning"
        title="Accès réservé au web"
        message="Les rôles d’administration et de supervision s’utilisent depuis la console Web. Contactez votre organisation pour un accès mobile."
      />

      {error ? (
        <Pressable className="mt-4">
          <FeedbackBanner tone="error" message={error} />
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={refreshing || signingOut}
        onPress={() => void retryAccess()}
        className="mt-5 min-h-[50px] items-center justify-center rounded-2xl bg-brand-forest px-4 py-3 disabled:opacity-50"
      >
        <Text className="text-xs font-extrabold text-white">
          {refreshing ? 'Vérification…' : 'Vérifier mes accès'}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={refreshing || signingOut}
        onPress={() => void handleSignOut()}
        className="mt-3 min-h-[50px] items-center justify-center rounded-2xl border border-line-strong bg-white px-4 py-3 disabled:opacity-50"
      >
        <Text className="text-xs font-extrabold text-ink-700">
          {signingOut ? 'Déconnexion…' : 'Se déconnecter'}
        </Text>
      </Pressable>
    </AuthScreenFrame>
  );
}
