import { View, Text, TouchableOpacity } from 'react-native';
import { useAuthStore } from '../../../store/useAuthStore';

export default function ProfileScreen() {
  const { profile, signOut } = useAuthStore();

  return (
    <View className="flex-1 bg-white items-center pt-16 px-6">
      <View className="w-24 h-24 rounded-full bg-blue-600 items-center justify-center mb-4">
        <Text className="text-white text-3xl font-bold">
          {profile?.full_name?.charAt(0).toUpperCase()}
        </Text>
      </View>
      <Text className="text-2xl font-bold text-gray-900">{profile?.full_name}</Text>
      <Text className="text-gray-500 mb-10">{profile?.email}</Text>

      <TouchableOpacity
        onPress={signOut}
        className="w-full bg-red-50 border border-red-200 py-3.5 rounded-xl items-center"
      >
        <Text className="text-red-600 font-semibold">Log Out</Text>
      </TouchableOpacity>
    </View>
  );
}
