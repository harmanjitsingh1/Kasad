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
import { KeyboardAwareWrapper } from '../../components/ui/KeyboardAwareWrapper';

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;
const OTP_EXPIRY_SECONDS = 600;

export default function VerifyOtpScreen() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const router = useRouter();

  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [expirySecondsLeft, setExpirySecondsLeft] = useState(OTP_EXPIRY_SECONDS);

  const inputRefs = useRef<Array<TextInput | null>>([]);

  useEffect(() => {
    const interval = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setExpirySecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatMinutesSeconds = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleVerify = async (code: string) => {
    if (!email) {
      return Alert.alert('Error', 'Missing email address. Please sign up again.');
    }
    if (expirySecondsLeft === 0) {
      return Alert.alert('OTP Expired', 'This 6-digit code has expired. Please tap "Resend OTP Code".');
    }
    if (code.length !== OTP_LENGTH || verifying) return;

    setVerifying(true);
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code,
      type: 'signup',
    });
    setVerifying(false);

    if (error) {
      Alert.alert('Invalid Code', error.message);
      setDigits(Array(OTP_LENGTH).fill(''));
      inputRefs.current[0]?.focus();
      return;
    }

    if (data.session) {
      router.replace('/(tabs)/chats');
    }
  };

  const handleChange = (text: string, index: number) => {
    const cleaned = text.replace(/[^0-9]/g, '');

    if (cleaned.length > 1) {
      const pastedChars = cleaned.slice(0, OTP_LENGTH).split('');
      const updated = Array(OTP_LENGTH).fill('');
      pastedChars.forEach((char, idx) => {
        updated[idx] = char;
      });
      setDigits(updated);

      const nextFocus = Math.min(pastedChars.length, OTP_LENGTH - 1);
      inputRefs.current[nextFocus]?.focus();

      if (pastedChars.length === OTP_LENGTH) {
        handleVerify(updated.join(''));
      }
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
    if (resendCooldown > 0 || resending || !email) return;

    setResending(true);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
    });
    setResending(false);

    if (error) {
      return Alert.alert('Resend Failed', error.message);
    }

    setDigits(Array(OTP_LENGTH).fill(''));
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
    setExpirySecondsLeft(OTP_EXPIRY_SECONDS);
    inputRefs.current[0]?.focus();

    Alert.alert('New Code Sent', `A fresh 6-digit OTP has been sent to ${email}.`);
  };

  const currentCode = digits.join('');
  const isCodeComplete = currentCode.length === OTP_LENGTH;
  const isExpired = expirySecondsLeft === 0;

  return (
    <KeyboardAwareWrapper>
      <TouchableOpacity
        onPress={() => router.back()}
        className="flex-row items-center mb-8 self-start"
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
            editable={!isExpired && !verifying}
            className={`w-12 h-14 border-2 rounded-xl text-center text-xl font-bold ${
              isExpired
                ? 'border-red-200 bg-red-50 text-gray-400'
                : digit
                ? 'border-blue-600 bg-blue-50/40 text-gray-900'
                : 'border-gray-300 bg-gray-50 text-gray-900'
            }`}
          />
        ))}
      </View>

      <View className="items-center mb-6">
        {!isExpired ? (
          <Text className="text-sm text-gray-500">
            Code valid for{' '}
            <Text className="font-semibold text-gray-800">
              {formatMinutesSeconds(expirySecondsLeft)}
            </Text>
          </Text>
        ) : (
          <Text className="text-sm font-semibold text-red-600">
            This OTP has expired. Please request a new code below.
          </Text>
        )}
      </View>

      <TouchableOpacity
        onPress={() => handleVerify(currentCode)}
        disabled={verifying || !isCodeComplete || isExpired}
        className={`py-4 rounded-xl items-center mb-5 ${
          isCodeComplete && !isExpired ? 'bg-blue-600' : 'bg-blue-300'
        }`}
      >
        {verifying ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text className="text-white font-semibold text-base">Verify & Continue</Text>
        )}
      </TouchableOpacity>

      <View className="items-center">
        {resendCooldown > 0 ? (
          <Text className="text-gray-500 text-sm">
            Didn't receive it? Resend code in{' '}
            <Text className="font-semibold text-gray-800">
              {formatMinutesSeconds(resendCooldown)}
            </Text>
          </Text>
        ) : (
          <TouchableOpacity onPress={handleResend} disabled={resending}>
            <Text className="text-blue-600 font-semibold text-sm">
              {resending ? 'Sending new OTP...' : 'Resend OTP Code'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAwareWrapper>
  );
}