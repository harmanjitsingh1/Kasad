import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import KasadLogo from '../components/ui/KasadLogo';
import { useAuthStore } from '../store/useAuthStore';

export default function Index() {
  const { session, isLoading } = useAuthStore();

  // While checking Supabase session, show branded Kasad screen
  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <KasadLogo size={64} />
        <ActivityIndicator size="small" color="#2563EB" className="mt-6" />
      </View>
    );
  }

  // Explicitly redirect to the right stack
  if (session) {
    return <Redirect href="/(tabs)/chats" />;
  }

  return <Redirect href="/(auth)/login" />;
}