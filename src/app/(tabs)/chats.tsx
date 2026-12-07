import { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../store/useAuthStore';
import { Conversation } from '../../types';

export default function ChatsScreen() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const { session } = useAuthStore();
  const router = useRouter();

  const loadConversations = async () => {
    if (!session?.user) return;
    const uid = session.user.id;

    const { data } = await supabase
      .from('conversations')
      .select('*, user1:profiles!user1_id(*), user2:profiles!user2_id(*)')
      .or(`user1_id.eq.${uid},user2_id.eq.${uid}`)
      .order('last_message_at', { ascending: false });

    if (data) {
      const formatted = data.map((c: any) => ({
        ...c,
        other_user: c.user1_id === uid ? c.user2 : c.user1,
      }));
      setConversations(formatted);
    }
  };

  useEffect(() => {
    loadConversations();
    const channel = supabase
      .channel('inbox-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, loadConversations)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session]);

  return (
    <View className="flex-1 bg-white">
      <FlatList
        data={conversations}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <Text className="text-center text-gray-400 mt-20">
            No chats yet. Go to People tab to start messaging!
          </Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() =>
              router.push({
                pathname: '/chat/[id]',
                params: { id: item.id, name: item.other_user?.full_name || 'Chat' },
              })
            }
            className="flex-row items-center px-4 py-3.5 border-b border-gray-100"
          >
            <View className="w-12 h-12 rounded-full bg-blue-600 items-center justify-center mr-3">
              <Text className="text-white font-bold text-lg">
                {item.other_user?.full_name?.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-base font-semibold text-gray-900">
                {item.other_user?.full_name}
              </Text>
              <Text className="text-sm text-gray-500" numberOfLines={1}>
                {item.last_message || 'Say hello!'}
              </Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}