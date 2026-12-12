import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { useAuthStore } from '../store/useAuthStore';

export default function Index() {
  const { session, isLoading } = useAuthStore();

  // RootLayout renders AnimatedSplashScreen above <Slot /> while loading
  if (isLoading) {
    return <View className="flex-1 bg-white" />;
  }

  // Explicitly redirect to the right stack
  if (session) {
    return <Redirect href="/(tabs)/chats" />;
  }

  return <Redirect href="/(auth)/login" />;
}