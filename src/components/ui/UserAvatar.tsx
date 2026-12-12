import { Image, Text, View } from 'react-native';

interface UserAvatarProps {
  name?: string | null;
  avatarUrl?: string | null;
  isOnline?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'primary' | 'soft';
}

const SIZE_CLASSES: Record<
  NonNullable<UserAvatarProps['size']>,
  { box: string; text: string; dot: string }
> = {
  sm: { box: 'w-10 h-10', text: 'text-base', dot: 'w-2.5 h-2.5' },
  md: { box: 'w-12 h-12', text: 'text-lg', dot: 'w-3 h-3' },
  lg: { box: 'w-14 h-14', text: 'text-xl', dot: 'w-3.5 h-3.5' },
  xl: { box: 'w-16 h-16', text: 'text-2xl', dot: 'w-3.5 h-3.5' },
};

/**
 * Circular user avatar with optional image, initials fallback, and online badge.
 */
export function UserAvatar({
  name,
  avatarUrl,
  isOnline = false,
  size = 'md',
  tone = 'soft',
}: UserAvatarProps) {
  const dims = SIZE_CLASSES[size];
  const initial = (name?.trim().charAt(0) || '?').toUpperCase();
  const bgClass = tone === 'primary' ? 'bg-blue-600' : 'bg-blue-100';
  const textClass = tone === 'primary' ? 'text-white' : 'text-blue-600';

  return (
    <View className="relative">
      <View
        className={`${dims.box} rounded-full ${bgClass} items-center justify-center overflow-hidden`}
      >
        {avatarUrl ? (
          <Image
            source={{ uri: avatarUrl }}
            className="w-full h-full"
            resizeMode="cover"
          />
        ) : (
          <Text className={`${textClass} font-bold ${dims.text}`}>
            {initial}
          </Text>
        )}
      </View>
      {isOnline && (
        <View
          className={`${dims.dot} rounded-full bg-emerald-500 border-2 border-white absolute bottom-0 right-0`}
        />
      )}
    </View>
  );
}
