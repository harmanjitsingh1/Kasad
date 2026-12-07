import { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../store/useAuthStore';
import { chatService } from '../../services/chatService';
import { Profile } from '../../types/index';

export default function ContactsScreen() {
  const [users, setUsers] = useState<Profile[]>([]);
  const { session } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!session?.user) return;
    supabase
      .from('profiles')
      .select('*')
      .neq('id', session.user.id)
      .then(({ data }) => {
        if (data) setUsers(data);
      });
  }, [session]);

  const startChat = async (otherUser: Profile) => {
    if (!session?.user) return;
    const conversationId = await chatService.getOrCreateConversation(session.user.id, otherUser.id);
    router.push({ pathname: '/chat/[id]', params: { id: conversationId, name: otherUser.full_name } });
  };

  return (
    <View className="flex-1 bg-white">
      <FlatList
        data={users}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => startChat(item)}
            className="flex-row items-center px-4 py-3.5 border-b border-gray-100"
          >
            <View className="w-12 h-12 rounded-full bg-blue-100 items-center justify-center mr-3">
              <Text className="text-blue-600 font-bold text-lg">
                {item.full_name.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View>
              <Text className="text-base font-semibold text-gray-900">{item.full_name}</Text>
              <Text className="text-sm text-gray-500">{item.email}</Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}