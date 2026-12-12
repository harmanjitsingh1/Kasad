import '../global.css';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import AnimatedSplashScreen from '../components/ui/AnimatedSplashScreen';
import { supabase } from '../lib/supabase';
import { chatService } from '../services/chatService';
import { useAuthStore } from '../store/useAuthStore';

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 300, fade: true });

export default function RootLayout() {
  const { session, isLoading, setSession, fetchProfile } = useAuthStore();
  const [showSplash, setShowSplash] = useState(true);
  const segments = useSegments();
  const router = useRouter();

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  useEffect(() => {
    // Hand off seamlessly from the native splash screen to our animated splash overlay
    SplashScreen.hideAsync().catch(() => {});

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user?.email_confirmed_at) {
        fetchProfile(session.user.id);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session?.user?.email_confirmed_at) {
        fetchProfile(session.user.id);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  // Track active user online / last_seen presence
  useEffect(() => {
    const uid = session?.user?.email_confirmed_at ? session.user.id : null;
    if (!uid) return;

    chatService.updatePresence(uid, true);

    const sub = AppState.addEventListener('change', (nextState) => {
      chatService.updatePresence(uid, nextState === 'active');
    });

    return () => {
      sub.remove();
      chatService.updatePresence(uid, false);
    };
  }, [session?.user?.id, session?.user?.email_confirmed_at]);

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const isVerified = Boolean(session?.user?.email_confirmed_at);

    if (!session || !isVerified) {
      // Allow user to stay on login, signup, or verify-otp; otherwise force login
      if (!inAuthGroup) {
        router.replace('/(auth)/login');
      }
    } else if (session && isVerified && inAuthGroup) {
      // Verified user -> enter app
      router.replace('/(tabs)/chats');
    }
  }, [session, isLoading, segments]);

  return (
    <View className="flex-1 bg-white">
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="chat/[id]" options={{ animation: 'slide_from_right' }} />
      </Stack>
      {showSplash && (
        <AnimatedSplashScreen
          isAppReady={!isLoading}
          onFinish={handleSplashFinish}
        />
      )}
    </View>
  );
}