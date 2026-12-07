import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import KasadLogo from '../../components/ui/KasadLogo';

const OTP_LENGTH = 6;
const RESEND_COOLDOWN = 60; // seconds
const EXPIRY_DURATION = 600; // 10 minutes in seconds

export default function VerifyOtpScreen() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const router = useRouter();

  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendTimer, setResendTimer] = useState(RESEND_COOLDOWN);
  const [expiryTimer, setExpiryTimer] = useState(EXPIRY_DURATION);

  const inputRefs = useRef<Array<TextInput | null>>([]);

  // Countdown timers for resend cooldown & code expiration
  useEffect(() => {
    const interval = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
      setExpiryTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleVerify = async (code: string) => {
    if (!email) return Alert.alert('Error', 'Missing email address. Please sign up again.');
    if (expiryTimer === 0) {
      return Alert.alert('Code Expired', 'Your verification code has expired. Please tap Resend Code.');
    }
    if (code.length !== OTP_LENGTH || verifying) return;

    setVerifying(true);
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token: code,
      type: 'signup',
    });
    setVerifying(false);

    if (error) {
      Alert.alert('Verification Failed', error.message);
      setDigits(Array(OTP_LENGTH).fill(''));
      inputRefs.current[0]?.focus();
      return;
    }

    // Once verified, Supabase returns a valid session and RootLayout redirects to /(tabs)/chats
    if (data.session) {
      router.replace('/(tabs)/chats');
    }
  };

  const handleChange = (text: string, index: number) => {
    const cleaned = text.replace(/[^0-9]/g, '');

    // Handle full 6-digit paste
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, OTP_LENGTH).split('');
      const next = Array(OTP_LENGTH).fill('');
      pasted.forEach((char, idx) => {
        next[idx] = char;
      });
      setDigits(next);
      const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      if (pasted.length === OTP_LENGTH) handleVerify(next.join(''));
      return;
    }

    const updated = [...digits];
    updated[index] = cleaned;
    setDigits(updated);

    if (cleaned && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    const fullCode = updated.join('');
    if (fullCode.length === OTP_LENGTH) {
      handleVerify(fullCode);
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0 || resending || !email) return;

    setResending(true);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
    });
    setResending(false);

    if (error) {
      return Alert.alert('Resend Failed', error.message);
    }

    setDigits(Array(OTP_LENGTH).fill(''));
    setResendTimer(RESEND_COOLDOWN);
    setExpiryTimer(EXPIRY_DURATION);
    inputRefs.current[0]?.focus();
    Alert.alert('Code Sent', `A new 6-digit code was sent to ${email}`);
  };

  return (
    <View className="flex-1 justify-center bg-white px-6">
      <TouchableOpacity
        onPress={() => router.back()}
        className="absolute top-14 left-6 flex-row items-center"
      >
        <Ionicons name="arrow-back" size={22} color="#111827" />
        <Text className="text-gray-900 font-medium ml-1">Back</Text>
      </TouchableOpacity>

      <View className="mb-6">
        <KasadLogo size={48} />
      </View>

      <Text className="text-2xl font-bold text-gray-900 mb-1">Verify your email</Text>
      <Text className="text-gray-500 mb-6">
        Enter the 6-digit code sent to{' '}
        <Text className="font-semibold text-gray-800">{email}</Text>
      </Text>

      {/* 6-Digit OTP Boxes */}
      <View className="flex-row justify-between mb-4">
        {digits.map((digit, index) => (
          <TextInput
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            value={digit}
            onChangeText={(text) => handleChange(text, index)}
            onKeyPress={(e) => handleKeyPress(e, index)}
            keyboardType="number-pad"
            maxLength={OTP_LENGTH}
            autoFocus={index === 0}
            selectTextOnFocus
            className={`w-12 h-14 border-2 rounded-xl text-center text-xl font-bold text-gray-900 ${
              digit ? 'border-blue-600 bg-blue-50/40' : 'border-gray-300 bg-gray-50'
            }`}
          />
        ))}
      </View>

      {/* Expiration Status */}
      <View className="items-center mb-6">
        {expiryTimer > 0 ? (
          <Text className="text-xs text-gray-500">
            Code expires in <Text className="font-semibold text-gray-700">{formatTime(expiryTimer)}</Text>
          </Text>
        ) : (
          <Text className="text-xs font-semibold text-red-600">
            Code expired. Request a new code below.
          </Text>
        )}
      </View>

      {/* Verify Button */}
      <TouchableOpacity
        onPress={() => handleVerify(digits.join(''))}
        disabled={verifying || digits.join('').length < OTP_LENGTH || expiryTimer === 0}
        className={`py-4 rounded-xl items-center mb-5 ${
          digits.join('').length === OTP_LENGTH && expiryTimer > 0
            ? 'bg-blue-600'
            : 'bg-blue-300'
        }`}
      >
        {verifying ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text className="text-white font-semibold text-base">Verify & Create Account</Text>
        )}
      </TouchableOpacity>

      {/* Resend Section */}
      <View className="items-center">
        {resendTimer > 0 ? (
          <Text className="text-gray-500 text-sm">
            Resend code in <Text className="font-semibold text-gray-800">{resendTimer}s</Text>
          </Text>
        ) : (
          <TouchableOpacity onPress={handleResend} disabled={resending}>
            <Text className="text-blue-600 font-semibold text-sm">
              {resending ? 'Sending new code...' : 'Resend OTP Code'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}