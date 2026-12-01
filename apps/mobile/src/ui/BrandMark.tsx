import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';
import { FONTS } from './theme';

interface BrandMarkProps {
  compact?: boolean;
  inverted?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandEmblemSvg({ size = 36 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Defs>
        <SvgLinearGradient
          id="pinBody"
          x1="50"
          y1="8"
          x2="50"
          y2="92"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0%" stopColor="#FFFFFF" />
          <Stop offset="100%" stopColor="#ECFDF5" />
        </SvgLinearGradient>
        <SvgLinearGradient
          id="leafRight"
          x1="50"
          y1="28"
          x2="68"
          y2="48"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0%" stopColor="#6EE7B7" />
          <Stop offset="100%" stopColor="#34D399" />
        </SvgLinearGradient>
      </Defs>

      {/* Outer G1 smooth teardrop pin + inner cavity + center stem */}
      <Path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M50 9.5C32.9 9.5 19 23.4 19 40.5C19 52.8 26.2 63.7 36.6 74.6C41.8 80 46.2 84.8 48.2 88C49 89.4 51 89.4 51.8 88C53.8 84.8 58.2 80 63.4 74.6C73.8 63.7 81 52.8 81 40.5C81 23.4 67.1 9.5 50 9.5ZM50 18.9C61.9 18.9 71.6 28.6 71.6 40.5C71.6 50.8 63.5 60.8 52.4 72.1L51.7 45.2C51.6 43.9 50.9 43.5 50 43.5C49.1 43.5 48.4 43.9 48.3 45.2L47.6 72.1C36.5 60.8 28.4 50.8 28.4 40.5C28.4 28.6 38.1 18.9 50 18.9Z"
        fill="url(#pinBody)"
      />

      {/* Left eco leaf */}
      <Path
        d="M49.8 47.2C41.2 46.8 35.4 40.5 34.4 30.6C44 30.8 49.4 37.2 49.8 47.2Z"
        fill="#10B981"
      />
      {/* Left leaf vein */}
      <Path
        d="M48.5 45.2C44.5 41.2 40.8 37.6 37.6 34.3"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeOpacity="0.92"
      />

      {/* Right eco leaf */}
      <Path
        d="M50.2 46.4C50.6 36.4 56 30 65.6 29.8C64.6 39.7 58.8 46 50.2 46.4Z"
        fill="url(#leafRight)"
      />
      {/* Right leaf vein */}
      <Path
        d="M51.5 44.4C55.5 40.4 59.2 36.8 62.4 33.5"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeOpacity="0.92"
      />
    </Svg>
  );
}

export function BrandMark({ compact = false, inverted = false, size = 'md' }: BrandMarkProps) {
  const boxSize = size === 'lg' ? 52 : size === 'sm' ? 32 : 40;
  const svgSize = size === 'lg' ? 38 : size === 'sm' ? 23 : 29;
  const titleSize = size === 'lg' ? 24 : size === 'sm' ? 15 : 18;
  const radius = size === 'lg' ? 16 : size === 'sm' ? 10 : 13;

  return (
    <View className="flex-row items-center">
      <View
        style={{
          width: boxSize,
          height: boxSize,
          borderRadius: radius,
          backgroundColor: inverted ? 'rgba(255,255,255,0.14)' : '#0A2E23',
          borderWidth: 1,
          borderColor: inverted ? 'rgba(110,231,183,0.28)' : 'rgba(17,94,70,0.22)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <BrandEmblemSvg size={svgSize} />
      </View>
      {!compact ? (
        <View className="ml-2.5">
          <Text
            style={{
              fontFamily: FONTS.display,
              fontSize: titleSize,
              letterSpacing: -0.4,
              color: inverted ? '#FFFFFF' : '#0C1A15',
              lineHeight: titleSize * 1.15,
            }}
          >
            ISIECO
          </Text>
          <Text
            style={{
              fontFamily: FONTS.heading,
              fontSize: size === 'sm' ? 8 : 9.5,
              letterSpacing: 1.4,
              color: inverted ? '#6EE7B7' : '#0F766E',
              textTransform: 'uppercase',
            }}
          >
            Propreté urbaine
          </Text>
        </View>
      ) : null}
    </View>
  );
}
