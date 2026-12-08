import '../global.css';
import { useEffect } from 'react';
import { Slot, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../store/useAuthStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const { session, isLoading, setSession, fetchProfile } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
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

    SplashScreen.hideAsync().catch(() => {});
  }, [session, isLoading, segments]);

  return <Slot />;
}