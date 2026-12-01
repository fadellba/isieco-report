import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { BrandEmblemSvg, BrandMark } from '../src/ui/BrandMark';
import { AppIcon, type AppIconName } from '../src/ui/Icon';
import { tapHaptic } from '../src/ui/haptics';
import { CARD_SHADOW, FONTS } from '../src/ui/theme';

const ONBOARDING_KEY = 'isieco.onboarding.v3.complete';

interface OnboardingSlide {
  badge: string;
  icon: AppIconName;
  accentIcon: AppIconName;
  title: string;
  subtitle: string;
  highlights: string[];
}

const onboardingSlides: OnboardingSlide[] = [
  {
    badge: 'Signalement citoyen',
    icon: 'camera',
    accentIcon: 'pin',
    title: 'Signalez un dépôt en quelques secondes',
    subtitle:
      'Capturez une photo, placez le repère sur la carte interactive et transmettez l’alerte aux services municipaux.',
    highlights: ['Photo horodatée', 'Repère carte précis', 'Hors ligne supporté'],
  },
  {
    badge: 'Cartographie active',
    icon: 'map',
    accentIcon: 'compass',
    title: 'Visualisez l’état de votre quartier',
    subtitle:
      'Explorez les signalements qualifiés autour de vous sur une carte interactive et suivez chaque étape de prise en charge.',
    highlights: ['Carte interactive', 'Suivi en 4 jalons', 'Notifications ciblées'],
  },
  {
    badge: 'Équipes de terrain',
    icon: 'truck',
    accentIcon: 'shield',
    title: 'Des interventions tracées de bout en bout',
    subtitle:
      'Les équipes terrain reçoivent leur mission géolocalisée, documentent l’action et soumettent des preuves vérifiées.',
    highlights: ['Itinéraire GPS', 'Preuves vérifiées', 'Clôture auditée'],
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const [index, setIndex] = useState(0);

  async function handleFinish() {
    tapHaptic();
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
    } catch {
      // Continue anyway
    }
    router.replace('/sign-in');
  }

  function handleNext() {
    tapHaptic();
    if (index < onboardingSlides.length - 1) {
      setIndex(index + 1);
    } else {
      void handleFinish();
    }
  }

  const current = onboardingSlides[index] ?? onboardingSlides[0]!;

  return (
    <SafeAreaView className="flex-1 bg-[#F4F6F4] justify-between px-5 py-4">
      <StatusBar style="dark" />

      {/* Header */}
      <View className="flex-row items-center justify-between pt-2">
        <BrandMark size="sm" />
        <Pressable
          onPress={() => void handleFinish()}
          hitSlop={12}
          className="rounded-full bg-white px-3.5 py-2 border border-line-subtle"
        >
          <Text className="text-xs font-bold text-ink-500">Passer</Text>
        </Pressable>
      </View>

      {/* Editorial Visual Stage */}
      <View className="my-auto">
        <LinearGradient
          colors={['#08241B', '#0A2E23', '#115E46']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 32,
            padding: 26,
            overflow: 'hidden',
            position: 'relative',
            ...CARD_SHADOW,
          }}
        >
          {/* Topographic decorative rings */}
          <View
            style={{
              position: 'absolute',
              right: -46,
              top: -46,
              width: 180,
              height: 180,
              borderRadius: 90,
              borderWidth: 1,
              borderColor: 'rgba(110, 231, 183, 0.16)',
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: -36,
              bottom: -56,
              width: 160,
              height: 160,
              borderRadius: 80,
              backgroundColor: 'rgba(16, 185, 129, 0.12)',
            }}
          />

          <View className="flex-row items-center justify-between">
            <View className="rounded-full bg-white/15 px-3 py-1.5 border border-emerald-300/20">
              <Text className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200">
                {current.badge}
              </Text>
            </View>
            <Text className="text-xs font-bold text-emerald-200/80">
              0{index + 1} / 0{onboardingSlides.length}
            </Text>
          </View>

          <View className="my-8 items-center">
            <View className="relative items-center justify-center">
              <View
                style={{
                  width: 112,
                  height: 112,
                  borderRadius: 34,
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  borderWidth: 1.5,
                  borderColor: 'rgba(110,231,183,0.35)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {index === 0 ? (
                  <BrandEmblemSvg size={72} />
                ) : (
                  <AppIcon name={current.icon} size={46} color="#6EE7B7" strokeWidth={1.8} />
                )}
              </View>
              <View
                style={{
                  position: 'absolute',
                  right: -10,
                  bottom: -8,
                  width: 42,
                  height: 42,
                  borderRadius: 15,
                  backgroundColor: '#10B981',
                  borderWidth: 3,
                  borderColor: '#0E4836',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon name={current.accentIcon} size={19} color="#FFFFFF" strokeWidth={2.2} />
              </View>
            </View>
          </View>

          <View className="flex-row flex-wrap justify-center gap-2">
            {current.highlights.map((chip) => (
              <View
                key={chip}
                className="flex-row items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 border border-white/10"
              >
                <AppIcon name="check" size={12} color="#6EE7B7" strokeWidth={2.5} />
                <Text className="text-[11px] font-bold text-white">{chip}</Text>
              </View>
            ))}
          </View>
        </LinearGradient>

        {/* Copy */}
        <View className="mt-7 px-2 items-center">
          <Text
            style={{
              fontFamily: FONTS.display,
              fontSize: 25,
              color: '#0C1A15',
              textAlign: 'center',
              letterSpacing: -0.5,
              lineHeight: 31,
            }}
          >
            {current.title}
          </Text>
          <Text className="mt-3 text-sm text-ink-500 text-center leading-6 px-2">
            {current.subtitle}
          </Text>
        </View>

        {/* Progress Bars */}
        <View className="flex-row items-center justify-center gap-2 mt-7">
          {onboardingSlides.map((_, i) => (
            <View
              key={i}
              style={{
                height: 6,
                width: i === index ? 28 : 8,
                borderRadius: 3,
                backgroundColor: i === index ? '#115E46' : '#CBD7CF',
              }}
            />
          ))}
        </View>
      </View>

      {/* Bottom CTA */}
      <View className="w-full pb-2 pt-3">
        <Pressable onPress={handleNext}>
          <LinearGradient
            colors={['#115E46', '#0A2E23']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{
              height: 56,
              borderRadius: 18,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              ...CARD_SHADOW,
            }}
          >
            <Text className="text-white font-extrabold text-base">
              {index === onboardingSlides.length - 1 ? 'Commencer' : 'Continuer'}
            </Text>
            <AppIcon name="arrowRight" size={18} color="#6EE7B7" strokeWidth={2.4} />
          </LinearGradient>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
