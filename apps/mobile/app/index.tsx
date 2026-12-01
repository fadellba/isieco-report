import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useMobileAuth } from '../src/features/auth/mobile-auth-context';
import { LoadingScreen } from '../src/ui/LoadingScreen';
import { AuthScreenFrame } from '../src/ui/AuthScreenFrame';
import { FeedbackBanner } from '../src/ui/FeedbackBanner';
import { AppIcon } from '../src/ui/Icon';

const ONBOARDING_KEY = 'isieco.onboarding.v3.complete';

export default function IndexScreen() {
  const router = useRouter();
  const { profile, loading, error, refreshProfile } = useMobileAuth();
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then((value) => {
        if (active) setOnboardingComplete(value === 'true');
      })
      .catch(() => {
        if (active) setOnboardingComplete(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (loading || onboardingComplete === null) return;
    if (!profile) {
      // Keep the diagnostic screen visible when Supabase authentication succeeded
      // but the business profile could not be loaded from the API.
      if (!error) router.replace(onboardingComplete ? '/sign-in' : '/onboarding');
      return;
    }

    const hasCitizen = profile.roles.some((role) => role.code === 'CITOYEN');
    const hasAgent = profile.roles.some((role) => role.code === 'AGENT_TERRAIN');

    if (hasCitizen && hasAgent) router.replace('/choose-space');
    else if (hasCitizen) router.replace('/(citizen)/home');
    else if (hasAgent) router.replace('/(agent)/home');
    else router.replace('/no-mobile-access');
  }, [error, loading, onboardingComplete, profile, router]);

  if (error && !profile) {
    return (
      <AuthScreenFrame
        eyebrow="Vérification de session"
        title="Connexion indisponible"
        description="Votre session ne peut pas être vérifiée pour le moment. Vos données locales restent conservées."
      >
        <FeedbackBanner tone="error" message={error} />
        <Pressable
          accessibilityRole="button"
          onPress={() => void refreshProfile()}
          className="mt-5 min-h-[52px] flex-row items-center justify-center gap-2 rounded-2xl bg-brand-forest px-5 py-4"
        >
          <AppIcon name="retry" size={16} color="#6EE7B7" />
          <Text className="text-sm font-extrabold text-white">Réessayer</Text>
        </Pressable>
      </AuthScreenFrame>
    );
  }

  return <LoadingScreen />;
}
