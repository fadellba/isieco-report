import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon } from './Icon';
import { tapHaptic } from './haptics';
import { COLORS, ELEVATED_SHADOW } from './theme';

export type RoleTabIconName = 'home' | 'list' | 'map' | 'profile';

export interface RoleTabItem {
  route: string;
  label: string;
  icon: RoleTabIconName;
  onPress?: () => void;
}

interface RoleTabBarProps {
  state: {
    index: number;
    routes: Array<{ key: string; name: string }>;
  };
  navigation: {
    navigate: (name: string) => void;
    emit: (event: { type: 'tabPress'; target: string; canPreventDefault: true }) => {
      defaultPrevented: boolean;
    };
  };
  items: RoleTabItem[];
  action?: {
    label: string;
    onPress: () => void;
  };
}

function mapTabIcon(name: RoleTabIconName): 'home' | 'list' | 'map' | 'user' {
  if (name === 'profile') return 'user';
  return name;
}

export function RoleTabBar({ state, navigation, items, action }: RoleTabBarProps) {
  const insets = useSafeAreaInsets();

  const renderItem = (item: RoleTabItem) => {
    const routeIndex = state.routes.findIndex((route) => route.name === item.route);
    const route = state.routes[routeIndex];
    if (!route) return null;

    const selected = routeIndex === state.index;
    const color = selected ? COLORS.forest : COLORS.ink400;

    return (
      <Pressable
        key={item.route}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        accessibilityLabel={item.label}
        onPress={() => {
          tapHaptic();
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!event.defaultPrevented) {
            if (item.onPress) item.onPress();
            else if (!selected) navigation.navigate(item.route);
          }
        }}
        style={{
          flex: 1,
          minWidth: 0,
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: 6,
        }}
      >
        <View
          style={{
            paddingHorizontal: 14,
            paddingVertical: 6,
            borderRadius: 16,
            backgroundColor: selected ? COLORS.mintSoft : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon
            name={mapTabIcon(item.icon)}
            size={20}
            color={color}
            strokeWidth={selected ? 2.3 : 1.85}
          />
        </View>
        <Text
          numberOfLines={1}
          style={{
            marginTop: 3,
            color: selected ? COLORS.pine : COLORS.ink400,
            fontSize: 10.5,
            fontWeight: selected ? '800' : '600',
          }}
        >
          {item.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderTopWidth: 1,
        borderTopColor: '#E4EBE6',
        paddingHorizontal: 10,
        paddingTop: 6,
        paddingBottom: Math.max(insets.bottom, 10),
        ...ELEVATED_SHADOW,
      }}
    >
      {action && items.length > 1 ? (
        <>
          {items.slice(0, Math.floor(items.length / 2)).map(renderItem)}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.label}
            onPress={() => {
              tapHaptic();
              action.onPress();
            }}
            style={{
              marginTop: -26,
              marginHorizontal: 6,
              alignItems: 'center',
            }}
          >
            <LinearGradient
              colors={['#10B981', '#0D7F5A']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                width: 54,
                height: 54,
                borderRadius: 27,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 4,
                borderColor: '#FFFFFF',
                ...ELEVATED_SHADOW,
              }}
            >
              <AppIcon name="camera" size={22} color="#FFFFFF" strokeWidth={2.2} />
            </LinearGradient>
            <Text
              style={{
                marginTop: 2,
                fontSize: 10,
                fontWeight: '800',
                color: COLORS.forest,
              }}
            >
              {action.label}
            </Text>
          </Pressable>
          {items.slice(Math.floor(items.length / 2)).map(renderItem)}
        </>
      ) : (
        items.map(renderItem)
      )}
    </View>
  );
}
