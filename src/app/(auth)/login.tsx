import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import KasadLogo from '../../components/ui/KasadLogo';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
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
    <SafeAreaView className="flex-1 bg-white">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          className="px-6 py-8"
        >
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
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            className="border border-gray-300 rounded-xl px-4 py-3.5 mb-6 text-base text-gray-900"
            placeholder="Password"
            placeholderTextColor="#9CA3AF"
            secureTextEntry
            returnKeyType="done"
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
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}