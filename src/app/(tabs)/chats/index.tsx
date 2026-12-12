import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import KasadLogo from '../../../components/ui/KasadLogo';
import { UserAvatar } from '../../../components/ui/UserAvatar';
import { supabase } from '../../../lib/supabase';
import { chatService, stripReplyEnvelope } from '../../../services/chatService';
import { useAuthStore } from '../../../store/useAuthStore';
import { Conversation } from '../../../types';
import { formatConversationTime } from '../../../utils/dateFormat';

export default function ChatsScreen() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [menuVisible, setMenuVisible] = useState(false);
  const { session, signOut } = useAuthStore();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const loadConversations = useCallback(async () => {
    if (!session?.user) return;
    const uid = session.user.id;

    const { data, error } = await supabase
      .from('conversations')
      .select('*, user1:profiles!user1_id(*), user2:profiles!user2_id(*)')
      .or(`user1_id.eq.${uid},user2_id.eq.${uid}`)
      .order('last_message_at', { ascending: false });

    if (!error && data) {
      const convIds = data.map((c: any) => c.id);
      const unreadMap = await chatService.fetchUnreadCounts(convIds, uid);

      const formatted = data.map((c: any) => ({
        ...c,
        last_message: c.last_message ? stripReplyEnvelope(c.last_message) : c.last_message,
        other_user: c.user1_id === uid ? c.user2 : c.user1,
        unread_count: unreadMap[c.id] || 0,
      }));
      setConversations(formatted);
    }
    setLoading(false);
    setRefreshing(false);
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      loadConversations();
    }, [loadConversations])
  );

  useEffect(() => {
    loadConversations();
    const uid = session?.user?.id;
    const channel = supabase
      .channel('inbox-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, loadConversations)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          const msg = payload.new as { conversation_id?: string; sender_id?: string };
          if (uid && msg.conversation_id && msg.sender_id && msg.sender_id !== uid) {
            chatService.markMessagesAsDelivered(msg.conversation_id, uid);
          }
        }
        loadConversations();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadConversations, session?.user?.id]);

  const filteredConversations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return conversations;
    return conversations.filter((item) => {
      const name = item.other_user?.full_name?.toLowerCase() ?? '';
      const lastMessage = item.last_message?.toLowerCase() ?? '';
      return name.includes(query) || lastMessage.includes(query);
    });
  }, [conversations, searchQuery]);

  const handleMenuNavigate = (href: '/(tabs)/contacts' | '/(tabs)/profile') => {
    setMenuVisible(false);
    router.navigate(href);
  };

  const handleSignOut = async () => {
    setMenuVisible(false);
    await signOut();
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadConversations();
  };

  return (
    <View className="flex-1 bg-white">
      {/* Fixed WhatsApp-style two-row header */}
      <SafeAreaView edges={['top']} className="bg-white border-b border-gray-100">
        {/* Row 1: Brand name on left, three-dots menu on right */}
        <View className="flex-row items-center justify-between px-4 pt-2 pb-2.5">
          <KasadLogo size={32} />
          <TouchableOpacity
            onPress={() => setMenuVisible(true)}
            accessibilityLabel="More options"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            className="w-9 h-9 rounded-full items-center justify-center active:bg-gray-100"
          >
            <Ionicons name="ellipsis-vertical" size={20} color="#111827" />
          </TouchableOpacity>
        </View>

        {/* Row 2: Search bar */}
        <View className="px-4 pb-3">
          <View className="flex-row items-center bg-gray-100 rounded-full px-3.5 py-2 border border-gray-200/70">
            <Ionicons name="search" size={18} color="#6B7280" />
            <TextInput
              className="flex-1 ml-2.5 text-base text-gray-900 py-0.5"
              placeholder="Search chats..."
              placeholderTextColor="#9CA3AF"
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                accessibilityLabel="Clear search"
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <Ionicons name="close-circle" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </SafeAreaView>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="small" color="#2563EB" />
        </View>
      ) : (
        <FlatList
          data={filteredConversations}
          keyExtractor={(item) => item.id}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 88, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#2563EB"
            />
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-8 pb-16">
              <View className="w-16 h-16 rounded-full bg-blue-50 items-center justify-center mb-4">
                <Ionicons
                  name={searchQuery.trim() ? 'search-outline' : 'chatbubbles-outline'}
                  size={28}
                  color="#2563EB"
                />
              </View>
              <Text className="text-lg font-bold text-gray-900 text-center">
                {searchQuery.trim() ? 'No matching chats' : 'No conversations yet'}
              </Text>
              <Text className="text-sm text-gray-500 text-center mt-1.5 mb-5">
                {searchQuery.trim()
                  ? `No chats matched "${searchQuery.trim()}".`
                  : 'Discover people on Kasad and send your first message.'}
              </Text>
              {!searchQuery.trim() && (
                <TouchableOpacity
                  onPress={() => router.navigate('/(tabs)/contacts')}
                  className="bg-blue-600 px-5 py-2.5 rounded-full active:bg-blue-700"
                >
                  <Text className="text-white text-sm font-semibold">Start a chat</Text>
                </TouchableOpacity>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/chat/[id]',
                  params: { id: item.id, name: item.other_user?.full_name || 'Chat' },
                })
              }
              className="flex-row items-center px-4 py-3.5 border-b border-gray-100 active:bg-gray-50"
            >
              <UserAvatar
                name={item.other_user?.full_name}
                avatarUrl={item.other_user?.avatar_url}
                isOnline={item.other_user?.is_online}
                size="md"
                tone="primary"
              />
              <View className="flex-1 ml-3">
                <View className="flex-row items-center justify-between mb-0.5">
                  <Text
                    className="text-base font-semibold text-gray-900 flex-1 mr-2"
                    numberOfLines={1}
                  >
                    {item.other_user?.full_name || 'User'}
                  </Text>
                  <Text
                    className={`text-xs font-medium ${
                      item.unread_count && item.unread_count > 0
                        ? 'text-emerald-600 font-semibold'
                        : 'text-gray-400'
                    }`}
                  >
                    {formatConversationTime(item.last_message_at)}
                  </Text>
                </View>
                <View className="flex-row items-center justify-between">
                  <Text
                    className={`text-sm flex-1 mr-2 ${
                      item.unread_count && item.unread_count > 0
                        ? 'text-gray-900 font-medium'
                        : 'text-gray-500'
                    }`}
                    numberOfLines={1}
                  >
                    {item.last_message || 'Say hello!'}
                  </Text>
                  {Boolean(item.unread_count && item.unread_count > 0) && (
                    <View className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 items-center justify-center">
                      <Text className="text-white text-[11px] font-bold">
                        {item.unread_count! > 999 ? '999+' : item.unread_count}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {/* Floating New Chat button */}
      <TouchableOpacity
        onPress={() => router.navigate('/(tabs)/contacts')}
        accessibilityLabel="Start new chat"
        className="absolute bottom-6 right-5 w-14 h-14 rounded-full bg-blue-600 items-center justify-center shadow-lg active:bg-blue-700"
      >
        <Ionicons name="chatbubble-ellipses" size={24} color="#FFFFFF" />
      </TouchableOpacity>

      {/* Overflow menu anchored to three-dots button */}
      <Modal
        transparent
        visible={menuVisible}
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <Pressable className="flex-1" onPress={() => setMenuVisible(false)}>
          <View
            style={{ top: insets.top + 48, right: 16 }}
            className="absolute w-48 bg-white rounded-2xl border border-gray-200 shadow-lg py-1.5"
          >
            <TouchableOpacity
              onPress={() => handleMenuNavigate('/(tabs)/contacts')}
              className="flex-row items-center px-4 py-3 active:bg-gray-50"
            >
              <Ionicons name="chatbubble-ellipses-outline" size={18} color="#111827" />
              <Text className="text-base text-gray-900 font-medium ml-3">New chat</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleMenuNavigate('/(tabs)/profile')}
              className="flex-row items-center px-4 py-3 active:bg-gray-50"
            >
              <Ionicons name="person-outline" size={18} color="#111827" />
              <Text className="text-base text-gray-900 font-medium ml-3">Profile</Text>
            </TouchableOpacity>
            <View className="h-px bg-gray-100 my-1" />
            <TouchableOpacity
              onPress={handleSignOut}
              className="flex-row items-center px-4 py-3 active:bg-red-50"
            >
              <Ionicons name="log-out-outline" size={18} color="#DC2626" />
              <Text className="text-base text-red-600 font-medium ml-3">Log out</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
