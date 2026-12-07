import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert } from 'react-native';
import { Link } from 'expo-router';
import { supabase } from '../../lib/supabase';

export default function SignupScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSignup = async () => {
    if (!fullName || !email || !password) return Alert.alert('Error', 'All fields are required');
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim() } },
    });
    setLoading(false);
    if (error) Alert.alert('Signup Failed', error.message);
  };

  return (
    <View className="flex-1 justify-center bg-white px-6">
      <Text className="text-3xl font-bold text-gray-900 mb-2">Create account</Text>
      <Text className="text-gray-500 mb-8">Join and start messaging friends</Text>

      <TextInput
        className="border border-gray-300 rounded-xl px-4 py-3.5 mb-4 text-base"
        placeholder="Full Name"
        value={fullName}
        onChangeText={setFullName}
      />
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
        placeholder="Password (min 6 chars)"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      <TouchableOpacity
        onPress={handleSignup}
        disabled={loading}
        className="bg-blue-600 py-4 rounded-xl items-center mb-4"
      >
        <Text className="text-white font-semibold text-base">
          {loading ? 'Creating account...' : 'Sign Up'}
        </Text>
      </TouchableOpacity>

      <Link href="/(auth)/login" asChild>
        <TouchableOpacity className="items-center py-2">
          <Text className="text-gray-600">
            Already have an account? <Text className="text-blue-600 font-semibold">Sign In</Text>
          </Text>
        </TouchableOpacity>
      </Link>
    </View>
  );
}