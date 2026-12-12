import { ComponentRef, Ref, useState } from 'react';
import {
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface PasswordInputProps extends Omit<TextInputProps, 'secureTextEntry'> {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  containerClassName?: string;
}

/**
 * Password input with an inline eye button to toggle text visibility.
 */
export function PasswordInput({
  ref,
  containerClassName = 'mb-6',
  className = '',
  placeholder = 'Password',
  ...rest
}: PasswordInputProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <View
      className={`flex-row items-center border border-gray-300 rounded-xl px-4 ${containerClassName}`}
    >
      <TextInput
        ref={ref}
        className={`flex-1 py-3.5 text-base text-gray-900 ${className}`}
        placeholder={placeholder}
        placeholderTextColor="#9CA3AF"
        secureTextEntry={!isVisible}
        autoCapitalize="none"
        autoCorrect={false}
        {...rest}
      />
      <TouchableOpacity
        onPress={() => setIsVisible((prev) => !prev)}
        accessibilityRole="button"
        accessibilityLabel={isVisible ? 'Hide password' : 'Show password'}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        className="ml-2 p-1"
      >
        <Ionicons
          name={isVisible ? 'eye-off-outline' : 'eye-outline'}
          size={20}
          color="#6B7280"
        />
      </TouchableOpacity>
    </View>
  );
}
