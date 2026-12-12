import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserAvatar } from '../../components/ui/UserAvatar';
import { supabase } from '../../lib/supabase';
import { chatService } from '../../services/chatService';
import { useAuthStore } from '../../store/useAuthStore';
import { Message, Profile } from '../../types';
import {
  formatDateSeparator,
  formatLastSeen,
  formatMessageTime,
  isSameCalendarDay,
} from '../../utils/dateFormat';

type MessageStatus = 'sending' | 'sent' | 'failed';

interface ChatMessage extends Message {
  _status?: MessageStatus;
}

export default function ChatRoomScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { session } = useAuthStore();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [otherUser, setOtherUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [keyboardPadding, setKeyboardPadding] = useState(0);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  const listRef = useRef<ComponentRef<typeof FlatList<ChatMessage>>>(null);
  const baseHeightRef = useRef<number>(0);
  const currentHeightRef = useRef<number>(0);

  // Adaptive keyboard spacing across iOS, Android adjustResize, and Android adjustPan/edge-to-edge
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const kbHeight = e.endCoordinates.height;
      if (Platform.OS === 'ios') {
        setKeyboardPadding(kbHeight);
        return;
      }
      const heightReduced =
        baseHeightRef.current > 0 &&
        currentHeightRef.current > 0 &&
        baseHeightRef.current - currentHeightRef.current > 80;
      setKeyboardPadding(heightReduced ? 0 : kbHeight);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardPadding(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Load conversation metadata + messages and subscribe to real-time updates
  useEffect(() => {
    if (!id || !session?.user) return;
    let cancelled = false;
    const uid = session.user.id;

    const loadRoom = async () => {
      try {
        const [conv, initialMessages] = await Promise.all([
          chatService.getConversationById(id, uid),
          chatService.fetchMessages(id),
        ]);
        if (cancelled) return;
        if (conv?.other_user) {
          setOtherUser(conv.other_user);
        }
        setMessages(initialMessages);
      } catch (err) {
        console.warn('Failed to load chat room:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadRoom();

    const channel = supabase
      .channel(`room:${id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${id}`,
        },
        (payload) => {
          const incoming = payload.new as ChatMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) {
              return prev;
            }
            // Replace matching optimistic message if Realtime arrives before sendMessage resolves
            const optimisticIndex = prev.findIndex(
              (m) =>
                m._status === 'sending' &&
                m.sender_id === incoming.sender_id &&
                m.content === incoming.content
            );
            if (optimisticIndex !== -1) {
              const next = [...prev];
              next[optimisticIndex] = { ...incoming, _status: 'sent' };
              return next;
            }
            return [{ ...incoming, _status: 'sent' }, ...prev];
          });
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [id, session]);

  // Live recipient presence updates
  useEffect(() => {
    const otherId = otherUser?.id;
    if (!otherId) return;

    const profileChannel = supabase
      .channel(`profile:${otherId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${otherId}`,
        },
        (payload) => {
          setOtherUser(payload.new as Profile);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(profileChannel);
    };
  }, [otherUser?.id]);

  const sendText = useCallback(
    async (rawContent: string, retryTempId?: string) => {
      const trimmed = rawContent.trim();
      if (!trimmed || !session?.user || !id) return;

      const tempId = retryTempId ?? `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      if (retryTempId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === retryTempId ? { ...m, _status: 'sending' } : m))
        );
      } else {
        const optimistic: ChatMessage = {
          id: tempId,
          conversation_id: id,
          sender_id: session.user.id,
          content: trimmed,
          is_read: false,
          created_at: new Date().toISOString(),
          _status: 'sending',
        };
        setMessages((prev) => [optimistic, ...prev]);
        setText('');
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
      }

      try {
        const persisted = await chatService.sendMessage(id, session.user.id, trimmed);
        if (!persisted) return;

        setMessages((prev) => {
          const alreadyExists = prev.some((m) => m.id === persisted.id);
          if (alreadyExists) {
            return prev.filter((m) => m.id !== tempId);
          }
          return prev.map((m) =>
            m.id === tempId ? { ...persisted, _status: 'sent' } : m
          );
        });
      } catch {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, _status: 'failed' } : m))
        );
      }
    },
    [id, session]
  );

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = e.nativeEvent.contentOffset.y;
    setShowScrollToBottom(offsetY > 240);
  };

  const displayName = otherUser?.full_name || name || 'Chat';
  const statusText = otherUser
    ? otherUser.is_online
      ? 'Online'
      : formatLastSeen(otherUser.last_seen)
    : 'Kasad';

  const canSend = text.trim().length > 0;
  const bottomInset = keyboardPadding > 0 ? keyboardPadding : insets.bottom;

  return (
    <View
      className="flex-1 bg-slate-50"
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        currentHeightRef.current = h;
        if (keyboardPadding === 0 && h > baseHeightRef.current) {
          baseHeightRef.current = h;
        }
      }}
    >
      {/* Fixed Chat Header */}
      <SafeAreaView edges={['top']} className="bg-white border-b border-gray-100">
        <View className="flex-row items-center px-2 py-2.5">
          <TouchableOpacity
            onPress={() => router.back()}
            accessibilityLabel="Back to chats"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            className="w-10 h-10 rounded-full items-center justify-center active:bg-gray-100 mr-1"
          >
            <Ionicons name="chevron-back" size={24} color="#111827" />
          </TouchableOpacity>

          <UserAvatar
            name={displayName}
            avatarUrl={otherUser?.avatar_url}
            isOnline={otherUser?.is_online}
            size="sm"
            tone="soft"
          />

          <View className="flex-1 ml-3 mr-2">
            <Text className="text-base font-bold text-gray-900" numberOfLines={1}>
              {displayName}
            </Text>
            <Text
              className={`text-xs font-medium ${
                otherUser?.is_online ? 'text-emerald-600' : 'text-gray-500'
              }`}
              numberOfLines={1}
            >
              {statusText}
            </Text>
          </View>
        </View>
      </SafeAreaView>

      {/* Messages List */}
      <View className="flex-1 relative">
        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="small" color="#2563EB" />
          </View>
        ) : messages.length === 0 ? (
          <View className="flex-1 items-center justify-center px-8 py-12">
            <View className="w-16 h-16 rounded-full bg-blue-50 items-center justify-center mb-3">
              <Ionicons name="chatbubble-outline" size={28} color="#2563EB" />
            </View>
            <Text className="text-base font-bold text-gray-900 text-center">
              Start chatting with {displayName}
            </Text>
            <Text className="text-sm text-gray-500 text-center mt-1 mb-4">
              Messages are delivered in real time.
            </Text>
            <TouchableOpacity
              onPress={() => sendText('Hello!')}
              className="bg-white border border-blue-200 px-4 py-2 rounded-full shadow-sm active:bg-blue-50"
            >
              <Text className="text-blue-600 text-sm font-semibold">
                Say &ldquo;Hello!&rdquo;
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            inverted
            keyExtractor={(item) => item.id}
            onScroll={handleScroll}
            scrollEventThrottle={16}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 14,
              paddingVertical: 16,
              flexGrow: 1,
            }}
            renderItem={({ item, index }) => {
              const isMe = item.sender_id === session?.user?.id;
              const olderMsg = messages[index + 1];
              const newerMsg = messages[index - 1];

              const showDatePill =
                !olderMsg || !isSameCalendarDay(item.created_at, olderMsg.created_at);
              const isLastInBurst =
                !newerMsg ||
                newerMsg.sender_id !== item.sender_id ||
                !isSameCalendarDay(item.created_at, newerMsg.created_at);

              const isFailed = item._status === 'failed';
              const isSending = item._status === 'sending';

              return (
                <View>
                  {showDatePill && (
                    <View className="items-center my-3">
                      <View className="bg-gray-200/80 px-3 py-1 rounded-full">
                        <Text className="text-[11px] font-semibold text-gray-600">
                          {formatDateSeparator(item.created_at)}
                        </Text>
                      </View>
                    </View>
                  )}

                  <TouchableOpacity
                    activeOpacity={isFailed ? 0.75 : 1}
                    disabled={!isFailed}
                    onPress={() => isFailed && sendText(item.content, item.id)}
                    className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl ${
                      isLastInBurst ? 'mb-3' : 'mb-1'
                    } ${
                      isMe
                        ? `self-end ${
                            isFailed ? 'bg-red-600' : 'bg-blue-600'
                          } ${isLastInBurst ? 'rounded-br-sm' : ''}`
                        : `self-start bg-white border border-gray-200/80 ${
                            isLastInBurst ? 'rounded-bl-sm' : ''
                          }`
                    }`}
                  >
                    <Text
                      className={`text-[15px] leading-5 ${
                        isMe ? 'text-white' : 'text-gray-900'
                      }`}
                    >
                      {item.content}
                    </Text>

                    <View className="flex-row items-center justify-end mt-1 gap-1">
                      <Text
                        className={`text-[11px] ${
                          isMe
                            ? isFailed
                              ? 'text-red-100'
                              : 'text-blue-100'
                            : 'text-gray-400'
                        }`}
                      >
                        {isFailed ? 'Failed • Tap to retry' : formatMessageTime(item.created_at)}
                      </Text>

                      {isMe && (
                        <Ionicons
                          name={
                            isFailed
                              ? 'alert-circle'
                              : isSending
                              ? 'time-outline'
                              : item.is_read
                              ? 'checkmark-done'
                              : 'checkmark'
                          }
                          size={13}
                          color={
                            isFailed
                              ? '#FEE2E2'
                              : item.is_read
                              ? '#BFDBFE'
                              : '#DBEAFE'
                          }
                        />
                      )}
                    </View>
                  </TouchableOpacity>
                </View>
              );
            }}
          />
        )}

        {showScrollToBottom && (
          <TouchableOpacity
            onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
            accessibilityLabel="Scroll to latest messages"
            className="absolute bottom-4 right-4 w-10 h-10 rounded-full bg-white border border-gray-200 items-center justify-center shadow-md active:bg-gray-50"
          >
            <Ionicons name="chevron-down" size={20} color="#374151" />
          </TouchableOpacity>
        )}
      </View>

      {/* Bottom Message Composer */}
      <View
        style={{ paddingBottom: Math.max(bottomInset, 8) }}
        className="bg-white border-t border-gray-100 px-3 pt-2"
      >
        <View className="flex-row items-end">
          <TextInput
            className="flex-1 bg-gray-100 border border-gray-200/70 rounded-3xl px-4 py-2.5 text-base text-gray-900 mr-2"
            style={{ maxHeight: 112 }}
            placeholder="Message..."
            placeholderTextColor="#9CA3AF"
            multiline
            maxLength={2000}
            value={text}
            onChangeText={setText}
          />
          <TouchableOpacity
            onPress={() => sendText(text)}
            disabled={!canSend}
            accessibilityLabel="Send message"
            className={`w-11 h-11 rounded-full items-center justify-center ${
              canSend ? 'bg-blue-600 active:bg-blue-700' : 'bg-gray-200'
            }`}
          >
            <Ionicons
              name="send"
              size={18}
              color={canSend ? '#FFFFFF' : '#9CA3AF'}
            />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
