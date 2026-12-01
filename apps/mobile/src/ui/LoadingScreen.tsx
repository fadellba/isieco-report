import { ActivityIndicator, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { BrandEmblemSvg } from './BrandMark';
import { FONTS } from './theme';

export function LoadingScreen({ label = 'Initialisation de votre espace…' }: { label?: string }) {
  return (
    <LinearGradient
      colors={['#08241B', '#0A2E23', '#115E46']}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 0.9, y: 1 }}
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 32,
        paddingTop: 96,
        paddingBottom: 48,
      }}
    >
      <StatusBar style="light" />

      <View className="h-4" />

      <View className="w-full max-w-[320px] items-center">
        <View
          style={{
            width: 96,
            height: 96,
            borderRadius: 30,
            backgroundColor: 'rgba(255,255,255,0.09)',
            borderWidth: 1,
            borderColor: 'rgba(110,231,183,0.28)',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 24,
          }}
        >
          <BrandEmblemSvg size={64} />
        </View>

        <Text
          style={{
            fontFamily: FONTS.display,
            fontSize: 36,
            letterSpacing: -0.8,
            color: '#FFFFFF',
            textAlign: 'center',
          }}
        >
          ISIECO
        </Text>

        <Text
          style={{
            fontFamily: FONTS.medium,
            fontSize: 14,
            color: 'rgba(209,250,229,0.88)',
            textAlign: 'center',
            marginTop: 8,
            lineHeight: 20,
          }}
        >
          Ensemble pour une ville plus propre
        </Text>
      </View>

      <View className="items-center pb-2">
        <ActivityIndicator color="#6EE7B7" size="small" />
        <Text
          style={{
            marginTop: 12,
            fontSize: 11,
            color: 'rgba(167,243,208,0.72)',
            letterSpacing: 0.4,
            textAlign: 'center',
          }}
        >
          {label}
        </Text>
      </View>
    </LinearGradient>
  );
}
