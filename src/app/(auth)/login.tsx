import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, TextInput, TouchableOpacity, View } from 'react-native';
import KasadLogo from '../../components/ui/KasadLogo';
import { supabase } from '../../lib/supabase';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) return Alert.alert('Error', 'Please fill in all fields');

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
    setLoading(false);

    if (error) {
      if (error.message.toLowerCase().includes('email not confirmed')) {
        await supabase.auth.resend({ type: 'signup', email: cleanEmail });
        Alert.alert('Verify Your Email', 'Your email is not verified yet. We sent a new OTP code.');
        router.push({ pathname: '/(auth)/verify-otp', params: { email: cleanEmail } });
        return;
      }
      Alert.alert('Login Failed', error.message);
    }
  };

  return (
    <View className="flex-1 justify-center bg-white px-6">
      <View className="mb-8">
        <KasadLogo size={52} />
      </View>

      <Text className="text-3xl font-bold text-gray-900 mb-2">Welcome back</Text>
      <Text className="text-gray-500 mb-8">Sign in to continue chatting</Text>

      <TextInput
        className="border border-gray-300 rounded-xl px-4 py-3.5 mb-4 text-base"
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        className="border border-gray-300 rounded-xl px-4 py-3.5 mb-6 text-base"
        placeholder="Password"
        secureTextEntry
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
    </View>
  );
}