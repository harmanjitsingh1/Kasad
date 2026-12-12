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

export default function SignupScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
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
    <KeyboardAwareWrapper>
      {({ onInputFocus }) => (
        <>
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
            submitBehavior="submit"
            onFocus={onInputFocus}
            onSubmitEditing={() => emailRef.current?.focus()}
            value={fullName}
            onChangeText={setFullName}
          />
          <TextInput
            ref={emailRef}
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
            placeholder="Password (min 6 chars)"
            returnKeyType="done"
            onFocus={onInputFocus}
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
        </>
      )}
    </KeyboardAwareWrapper>
  );
}
