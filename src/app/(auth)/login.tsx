import { ComponentRef, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import KasadLogo from '../../components/ui/KasadLogo';
import { KeyboardAwareWrapper } from '../../components/ui/KeyboardAwareWrapper';
import { PasswordInput } from '../../components/ui/PasswordInput';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const router = useRouter();

  const handleLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return Alert.alert('Error', 'Please fill in all fields');
    }

    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    setLoading(false);

    if (error) {
      if (error.message.toLowerCase().includes('email not confirmed')) {
        await supabase.auth.resend({ type: 'signup', email: cleanEmail });
        Alert.alert(
          'Email Not Verified',
          'Please verify your email first. We have sent a new 6-digit OTP to your inbox.'
        );
        router.push({
          pathname: '/(auth)/verify-otp',
          params: { email: cleanEmail },
        });
        return;
      }
      return Alert.alert('Login Failed', error.message);
    }

    if (data.user && !data.user.email_confirmed_at) {
      await supabase.auth.signOut();
      await supabase.auth.resend({ type: 'signup', email: cleanEmail });
      router.push({
        pathname: '/(auth)/verify-otp',
        params: { email: cleanEmail },
      });
    }
  };

  return (
    <KeyboardAwareWrapper>
      {({ onInputFocus }) => (
        <>
          <View className="mb-8">
            <KasadLogo size={52} />
          </View>

          <Text className="text-2xl font-bold text-gray-900 mb-1">Welcome back</Text>
          <Text className="text-gray-500 mb-8">Sign in to continue chatting on Kasad</Text>

          <TextInput
            className="border border-gray-300 rounded-xl px-4 py-3.5 mb-4 text-base text-gray-900"
            placeholder="Email"
            placeholderTextColor="#9CA3AF"
            autoCapitalize="none"
            keyboardType="email-address"
            returnKeyType="next"
            submitBehavior="submit"
            onFocus={onInputFocus}
            onSubmitEditing={() => passwordRef.current?.focus()}
            value={email}
            onChangeText={setEmail}
          />
          <PasswordInput
            ref={passwordRef}
            placeholder="Password"
            returnKeyType="done"
            onFocus={onInputFocus}
            onSubmitEditing={handleLogin}
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity
            onPress={handleLogin}
            disabled={loading}
            className="bg-blue-600 py-4 rounded-xl items-center mb-4"
          >
            <Text className="text-white font-semibold text-base">
              {loading ? 'Signing in...' : 'Sign In'}
            </Text>
          </TouchableOpacity>

          <Link href="/(auth)/signup" asChild>
            <TouchableOpacity className="items-center py-2">
              <Text className="text-gray-600">
                Don't have an account? <Text className="text-blue-600 font-semibold">Sign Up</Text>
              </Text>
            </TouchableOpacity>
          </Link>
        </>
      )}
    </KeyboardAwareWrapper>
  );
}
