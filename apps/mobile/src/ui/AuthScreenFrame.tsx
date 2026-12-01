import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { BrandMark } from './BrandMark';
import { CARD_SHADOW, FONTS } from './theme';

interface AuthScreenFrameProps extends PropsWithChildren {
  eyebrow?: string;
  title: string;
  description?: string;
}

export function AuthScreenFrame({ eyebrow, title, description, children }: AuthScreenFrameProps) {
  return (
    <View style={{ flex: 1, backgroundColor: '#F4F6F4' }}>
      <StatusBar style="light" />
      <LinearGradient
        colors={['#08241B', '#0A2E23', '#115E46']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 280,
          borderBottomLeftRadius: 36,
          borderBottomRightRadius: 36,
        }}
      />

      <SafeAreaView className="flex-1" edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: 'center',
              paddingHorizontal: 20,
              paddingVertical: 24,
            }}
            showsVerticalScrollIndicator={false}
          >
            <View className="items-center mb-6">
              <BrandMark size="lg" inverted />
            </View>

            <View
              style={{
                borderRadius: 28,
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#E4EBE6',
                padding: 24,
                ...CARD_SHADOW,
              }}
            >
              <View className="mb-5">
                {eyebrow ? (
                  <View className="self-start rounded-full bg-brand-mist px-3 py-1 mb-2.5">
                    <Text className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-brand-forest">
                      {eyebrow}
                    </Text>
                  </View>
                ) : null}
                <Text
                  accessibilityRole="header"
                  style={{
                    fontFamily: FONTS.display,
                    fontSize: 25,
                    color: '#0C1A15',
                    letterSpacing: -0.5,
                  }}
                >
                  {title}
                </Text>
                {description ? (
                  <Text className="mt-1.5 text-xs leading-5 text-ink-500">{description}</Text>
                ) : null}
              </View>

              {children}
            </View>

            <Text className="mt-7 text-center text-[10px] font-bold uppercase tracking-[0.14em] text-ink-400">
              ISIECO · Plateforme de propreté urbaine
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
