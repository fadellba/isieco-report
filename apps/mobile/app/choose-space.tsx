import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useMobileAuth } from '../src/features/auth/mobile-auth-context';
import { AuthScreenFrame } from '../src/ui/AuthScreenFrame';
import { AppIcon } from '../src/ui/Icon';
import { tapHaptic } from '../src/ui/haptics';

export default function ChooseSpaceScreen() {
  const router = useRouter();
  const { profile } = useMobileAuth();
  const hasCitizen = profile?.roles.some((role) => role.code === 'CITOYEN') ?? false;
  const hasAgent = profile?.roles.some((role) => role.code === 'AGENT_TERRAIN') ?? false;

  return (
    <AuthScreenFrame
      eyebrow="Profils multiples"
      title="Choisissez votre espace"
      description="Sélectionnez le mode d’utilisation adapté à votre action immédiate."
    >
      {hasCitizen ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            tapHaptic();
            router.replace('/(citizen)/home');
          }}
        >
          <LinearGradient
            colors={['#0A2E23', '#115E46']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ borderRadius: 20, padding: 18 }}
          >
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <View className="h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                  <AppIcon name="camera" size={18} color="#6EE7B7" />
                </View>
                <Text className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-emerald-200">
                  Espace citoyen
                </Text>
              </View>
              <AppIcon name="chevronRight" size={18} color="#FFFFFF" />
            </View>
            <Text className="mt-3 text-lg font-extrabold text-white">Signaler et suivre</Text>
            <Text className="mt-1 text-xs leading-5 text-emerald-50/85">
              Déclarer un dépôt sauvage, explorer la carte et suivre le nettoyage.
            </Text>
          </LinearGradient>
        </Pressable>
      ) : null}

      {hasAgent ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            tapHaptic();
            router.replace('/(agent)/home');
          }}
          className="mt-3.5 rounded-[20px] border border-line-strong bg-surface-base p-4.5"
          style={{ padding: 18 }}
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-brand-mist">
                <AppIcon name="truck" size={18} color="#115E46" />
              </View>
              <Text className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-brand-petrol">
                Espace agent
              </Text>
            </View>
            <AppIcon name="chevronRight" size={18} color="#115E46" />
          </View>
          <Text className="mt-3 text-lg font-extrabold text-ink-900">Missions terrain</Text>
          <Text className="mt-1 text-xs leading-5 text-ink-500">
            Consulter la carte d’intervention, prendre en charge les dépôts et envoyer les preuves.
          </Text>
        </Pressable>
      ) : null}

      <View className="mt-5 flex-row items-start gap-2.5 rounded-2xl border border-line-subtle bg-surface-base p-3.5">
        <AppIcon name="shield" size={16} color="#0F766E" />
        <Text className="flex-1 text-[11px] leading-4 text-ink-500">
          Vous pourrez basculer d’un espace à l’autre à tout moment depuis l’onglet Profil.
        </Text>
      </View>
    </AuthScreenFrame>
  );
}
