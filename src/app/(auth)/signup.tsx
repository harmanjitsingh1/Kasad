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

export default function SignupScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSignup = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!fullName.trim() || !cleanEmail || password.length < 6) {
      return Alert.alert(
        'Invalid Input',
        'Enter your name, valid email, and a 6+ character password.'
      );
    }

    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { full_name: fullName.trim() } },
    });
    setLoading(false);

    if (error) {
      return Alert.alert('Signup Failed', error.message);
    }

    if (data.user && data.user.identities?.length === 0) {
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
      });
      if (resendErr) {
        return Alert.alert('Account Exists', 'This email is already registered. Please sign in.');
      }
    }

    if (!data.session) {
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

          <Text className="text-2xl font-bold text-gray-900 mb-1">Create account</Text>
          <Text className="text-gray-500 mb-8">We'll send a 6-digit code to verify your email</Text>

          <TextInput
            className="border border-gray-300 rounded-xl px-4 py-3.5 mb-4 text-base text-gray-900"
            placeholder="Full Name"
            placeholderTextColor="#9CA3AF"
            returnKeyType="next"
            value={fullName}
            onChangeText={setFullName}
          />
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
            placeholder="Password (min 6 chars)"
            placeholderTextColor="#9CA3AF"
            secureTextEntry
            returnKeyType="done"
            onSubmitEditing={handleSignup}
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity
            onPress={handleSignup}
            disabled={loading}
            className="bg-blue-600 py-4 rounded-xl items-center mb-4"
          >
            <Text className="text-white font-semibold text-base">
              {loading ? 'Sending OTP...' : 'Continue'}
            </Text>
          </TouchableOpacity>

          <Link href="/(auth)/login" asChild>
            <TouchableOpacity className="items-center py-2">
              <Text className="text-gray-600">
                Already have an account? <Text className="text-blue-600 font-semibold">Sign In</Text>
              </Text>
            </TouchableOpacity>
          </Link>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}