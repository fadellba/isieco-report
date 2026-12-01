import { Stack } from 'expo-router';

export default function CitizenReportsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#F4F6F4' },
        animation: 'slide_from_right',
      }}
    />
  );
}
