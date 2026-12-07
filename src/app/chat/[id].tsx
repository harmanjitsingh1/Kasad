import { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../store/useAuthStore';
import { chatService } from '../../services/chatService';
import { Message } from '../..//types';

export default function ChatRoomScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const { session } = useAuthStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');

  useEffect(() => {
    if (!id) return;

    // 1. Fetch existing messages (newest first for inverted FlatList)
    supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setMessages(data);
      });

    // 2. Subscribe to new real-time messages in this room
    const channel = supabase
      .channel(`room:${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${id}` },
        (payload) => {
          setMessages((prev) => [payload.new as Message, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  const handleSend = async () => {
    if (!text.trim() || !session?.user || !id) return;
    const msg = text;
    setText(''); // Optimistic clear
    await chatService.sendMessage(id, session.user.id, msg);
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-gray-50"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <Stack.Screen options={{ title: name || 'Chat', headerBackTitle: 'Chats' }} />

      <FlatList
        data={messages}
        inverted
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16 }}
        renderItem={({ item }) => {
          const isMe = item.sender_id === session?.user?.id;
          return (
            <View
              className={`max-w-[78%] px-4 py-2.5 rounded-2xl mb-2 ${
                isMe ? 'self-end bg-blue-600 rounded-br-sm' : 'self-start bg-white border border-gray-200 rounded-bl-sm'
              }`}
            >
              <Text className={isMe ? 'text-white text-base' : 'text-gray-900 text-base'}>
                {item.content}
              </Text>
            </View>
          );
        }}
      />

      <View className="flex-row items-center bg-white px-3 py-2 border-t border-gray-200">
        <TextInput
          className="flex-1 bg-gray-100 rounded-full px-4 py-2.5 text-base mr-2"
          placeholder="Message..."
          value={text}
          onChangeText={setText}
        />
        <TouchableOpacity
          onPress={handleSend}
          className="w-11 h-11 rounded-full bg-blue-600 items-center justify-center"
        >
          <Ionicons name="send" size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}