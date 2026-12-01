import { Redirect, Tabs } from 'expo-router';
import { useMobileAuth } from '../../src/features/auth/mobile-auth-context';
import { LoadingScreen } from '../../src/ui/LoadingScreen';
import { RoleTabBar } from '../../src/ui/RoleTabBar';

export default function AgentLayout() {
  const { profile, loading } = useMobileAuth();

  if (loading) return <LoadingScreen />;
  if (!profile) return <Redirect href="/sign-in" />;
  if (!profile.roles.some((role) => role.code === 'AGENT_TERRAIN')) {
    return <Redirect href="/no-mobile-access" />;
  }

  return (
    <Tabs
      initialRouteName="home"
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: '#F4F6F4' } }}
      tabBar={({ state, navigation }) => (
        <RoleTabBar
          state={state}
          navigation={navigation}
          items={[
            { route: 'home', label: 'Accueil', icon: 'home' },
            { route: 'missions', label: 'Missions', icon: 'list' },
            { route: 'map', label: 'Carte', icon: 'map' },
            { route: 'profile', label: 'Profil', icon: 'profile' },
          ]}
        />
      )}
    >
      <Tabs.Screen name="home" options={{ title: 'Accueil' }} />
      <Tabs.Screen name="missions" options={{ title: 'Missions' }} />
      <Tabs.Screen name="map" options={{ title: 'Carte' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil' }} />
    </Tabs>
  );
}
