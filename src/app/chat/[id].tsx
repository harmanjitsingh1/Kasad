import {
  ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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
import type { RealtimeChannel } from '@supabase/supabase-js';
import { SwipeableMessageRow } from '../../components/chat/SwipeableMessageRow';
import { UserAvatar } from '../../components/ui/UserAvatar';
import { supabase } from '../../lib/supabase';
import { chatService, parseMessageReply } from '../../services/chatService';
import { useAuthStore } from '../../store/useAuthStore';
import { Message, Profile, ReplyPreview } from '../../types';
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

  // Real-time typing, presence, unread divider & quoted reply state
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const [isOtherPresentInRoom, setIsOtherPresentInRoom] = useState(false);
  const [firstUnreadId, setFirstUnreadId] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);

  const listRef = useRef<ComponentRef<typeof FlatList<ChatMessage>>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const roomChannelRef = useRef<RealtimeChannel | null>(null);

  const baseHeightRef = useRef<number>(0);
  const currentHeightRef = useRef<number>(0);
  const activeKeyboardHeightRef = useRef<number>(0);

  const lastTypingSentAtRef = useRef<number>(0);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unreadDismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Adaptive keyboard spacing across iOS, Android adjustResize, and Android pan/edge-to-edge
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const kbHeight = e.endCoordinates.height;
      activeKeyboardHeightRef.current = kbHeight;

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
      activeKeyboardHeightRef.current = 0;
      setKeyboardPadding(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const broadcastTyping = useCallback(
    (isTyping: boolean) => {
      if (!roomChannelRef.current || !session?.user?.id) return;
      roomChannelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: session.user.id, isTyping },
      });
    },
    [session?.user?.id]
  );

  const broadcastReceipt = useCallback(
    (type: 'delivered' | 'read') => {
      if (!roomChannelRef.current || !session?.user?.id) return;
      roomChannelRef.current.send({
        type: 'broadcast',
        event: 'receipt',
        payload: { userId: session.user.id, type },
      });
    },
    [session?.user?.id]
  );

  // Load conversation metadata + messages and subscribe to real-time updates
  useEffect(() => {
    if (!id || !session?.user) return;
    let cancelled = false;
    const uid = session.user.id;

    const channel = supabase.channel(`room:${id}`, {
      config: { presence: { key: uid } },
    });
    roomChannelRef.current = channel;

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

        // Capture oldest unread incoming message before marking as read
        const unreadIncoming = initialMessages.filter(
          (m) => m.sender_id !== uid && !m.is_read
        );
        if (unreadIncoming.length > 0) {
          const oldestUnread = unreadIncoming[unreadIncoming.length - 1];
          setFirstUnreadId(oldestUnread.id);
          setUnreadCount(unreadIncoming.length);

          if (unreadDismissTimerRef.current) clearTimeout(unreadDismissTimerRef.current);
          unreadDismissTimerRef.current = setTimeout(() => {
            setFirstUnreadId(null);
            setUnreadCount(0);
          }, 3500);
        } else {
          setFirstUnreadId(null);
          setUnreadCount(0);
        }

        setMessages(initialMessages);

        if (unreadIncoming.length > 0) {
          await chatService.markMessagesAsRead(id, uid);
          broadcastReceipt('read');
        }
      } catch (err) {
        console.warn('Failed to load chat room:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    channel
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${id}`,
        },
        (payload) => {
          const incoming = parseMessageReply(payload.new as ChatMessage);
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) {
              return prev;
            }
            const optimisticIndex = prev.findIndex(
              (m) =>
                m._status === 'sending' &&
                m.sender_id === incoming.sender_id &&
                m.content === incoming.content
            );
            if (optimisticIndex !== -1) {
              const next = [...prev];
              next[optimisticIndex] = {
                ...incoming,
                _replyPreview: incoming._replyPreview ?? next[optimisticIndex]._replyPreview,
                _status: 'sent',
              };
              return next;
            }
            return [{ ...incoming, _status: 'sent' }, ...prev];
          });

          if (incoming.sender_id !== uid) {
            setIsOtherTyping(false);
            chatService.markMessagesAsRead(id, uid);
            broadcastReceipt('read');
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${id}`,
        },
        (payload) => {
          const updated = payload.new as Message;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === updated.id
                ? {
                    ...m,
                    is_read: updated.is_read,
                    is_delivered: updated.is_delivered ?? m.is_delivered,
                  }
                : m
            )
          );
        }
      )
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (!payload || payload.userId === uid) return;
        const typingNow = Boolean(payload.isTyping);
        setIsOtherTyping(typingNow);

        if (remoteTypingTimeoutRef.current) {
          clearTimeout(remoteTypingTimeoutRef.current);
          remoteTypingTimeoutRef.current = null;
        }
        if (typingNow) {
          remoteTypingTimeoutRef.current = setTimeout(() => {
            setIsOtherTyping(false);
          }, 4000);
        }
      })
      .on('broadcast', { event: 'receipt' }, ({ payload }) => {
        if (!payload || payload.userId === uid) return;
        if (payload.type === 'read') {
          setMessages((prev) =>
            prev.map((m) =>
              m.sender_id === uid
                ? { ...m, is_delivered: true, is_read: true }
                : m
            )
          );
        } else if (payload.type === 'delivered') {
          setMessages((prev) =>
            prev.map((m) =>
              m.sender_id === uid ? { ...m, is_delivered: true } : m
            )
          );
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const othersPresent = Object.keys(state).some((key) => key !== uid);
        setIsOtherPresentInRoom(othersPresent);
        if (othersPresent) {
          setMessages((prev) =>
            prev.map((m) =>
              m.sender_id === uid ? { ...m, is_delivered: true } : m
            )
          );
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ online_at: new Date().toISOString() });
        }
      });

    loadRoom();

    return () => {
      cancelled = true;
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      if (remoteTypingTimeoutRef.current) clearTimeout(remoteTypingTimeoutRef.current);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      if (unreadDismissTimerRef.current) clearTimeout(unreadDismissTimerRef.current);
      broadcastTyping(false);
      roomChannelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [id, session, broadcastReceipt, broadcastTyping]);

  // Live recipient profile presence updates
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
          const updatedProfile = payload.new as Profile;
          setOtherUser(updatedProfile);
          if (updatedProfile.is_online) {
            setMessages((prev) =>
              prev.map((m) =>
                m.sender_id === session?.user?.id
                  ? { ...m, is_delivered: true }
                  : m
              )
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(profileChannel);
    };
  }, [otherUser?.id, session?.user?.id]);

  const handleTextChange = (value: string) => {
    setText(value);

    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
    }

    if (value.trim().length > 0) {
      const now = Date.now();
      if (now - lastTypingSentAtRef.current > 1500) {
        lastTypingSentAtRef.current = now;
        broadcastTyping(true);
      }
      typingStopTimerRef.current = setTimeout(() => {
        broadcastTyping(false);
        lastTypingSentAtRef.current = 0;
      }, 2500);
    } else {
      lastTypingSentAtRef.current = 0;
      broadcastTyping(false);
    }
  };

  const handleTriggerReply = useCallback((target: ChatMessage) => {
    if (target._status === 'failed') return;
    setReplyingTo(target);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
  }, []);

  const sendText = useCallback(
    async (rawContent: string, retryMessage?: ChatMessage) => {
      const trimmed = rawContent.trim();
      if (!trimmed || !session?.user || !id) return;

      const replyTarget = retryMessage
        ? retryMessage._replyPreview ?? null
        : replyingTo
        ? {
            id: replyingTo.id,
            sender_id: replyingTo.sender_id,
            content: replyingTo.content,
          }
        : null;

      const tempId =
        retryMessage?.id ??
        `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
      }
      lastTypingSentAtRef.current = 0;
      broadcastTyping(false);

      if (retryMessage) {
        setMessages((prev) =>
          prev.map((m) => (m.id === retryMessage.id ? { ...m, _status: 'sending' } : m))
        );
      } else {
        const optimistic: ChatMessage = {
          id: tempId,
          conversation_id: id,
          sender_id: session.user.id,
          content: trimmed,
          is_read: false,
          is_delivered: Boolean(otherUser?.is_online || isOtherPresentInRoom),
          reply_to_id: replyTarget?.id ?? null,
          _replyPreview: replyTarget,
          created_at: new Date().toISOString(),
          _status: 'sending',
        };
        setMessages((prev) => [optimistic, ...prev]);
        setText('');
        setReplyingTo(null);
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
      }

      try {
        const persisted = await chatService.sendMessage(
          id,
          session.user.id,
          trimmed,
          replyTarget
        );
        if (!persisted) return;

        const isRecipientActive = Boolean(otherUser?.is_online || isOtherPresentInRoom);
        setMessages((prev) => {
          const alreadyExists = prev.some((m) => m.id === persisted.id);
          if (alreadyExists) {
            return prev.filter((m) => m.id !== tempId);
          }
          return prev.map((m) =>
            m.id === tempId
              ? {
                  ...persisted,
                  is_delivered: persisted.is_delivered ?? isRecipientActive,
                  _replyPreview: persisted._replyPreview ?? replyTarget,
                  _status: 'sent',
                }
              : m
          );
        });
      } catch {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, _status: 'failed' } : m))
        );
      }
    },
    [
      id,
      session,
      replyingTo,
      otherUser?.is_online,
      isOtherPresentInRoom,
      broadcastTyping,
    ]
  );

  const messagesById = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const m of messages) {
      map.set(m.id, m);
    }
    return map;
  }, [messages]);

  const scrollToQuotedMessage = useCallback(
    (targetId: string) => {
      const idx = messages.findIndex((m) => m.id === targetId);
      if (idx === -1) return;

      listRef.current?.scrollToIndex({
        index: idx,
        animated: true,
        viewPosition: 0.5,
      });

      setHighlightedMessageId(targetId);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedMessageId(null);
      }, 1200);
    },
    [messages]
  );

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = e.nativeEvent.contentOffset.y;
    setShowScrollToBottom(offsetY > 240);
  };

  const displayName = otherUser?.full_name || name || 'Chat';
  const isOnlineNow = Boolean(otherUser?.is_online || isOtherPresentInRoom);
  const statusText = isOtherTyping
    ? 'Typing...'
    : otherUser
    ? isOnlineNow
      ? 'Online'
      : formatLastSeen(otherUser.last_seen)
    : isOnlineNow
    ? 'Online'
    : 'Kasad';

  const canSend = text.trim().length > 0;
  const composerBottomPadding =
    keyboardPadding > 0 ? keyboardPadding + 8 : Math.max(insets.bottom, 12);

  return (
    <View
      className="flex-1 bg-slate-50"
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        currentHeightRef.current = h;
        if (activeKeyboardHeightRef.current === 0 && h > baseHeightRef.current) {
          baseHeightRef.current = h;
        } else if (
          Platform.OS === 'android' &&
          activeKeyboardHeightRef.current > 0 &&
          baseHeightRef.current - h > 80
        ) {
          setKeyboardPadding(0);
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
            isOnline={isOnlineNow}
            size="sm"
            tone="soft"
          />

          <View className="flex-1 ml-3 mr-2">
            <Text className="text-base font-bold text-gray-900" numberOfLines={1}>
              {displayName}
            </Text>
            <Text
              className={`text-xs font-medium ${
                isOtherTyping
                  ? 'text-blue-600 font-semibold'
                  : isOnlineNow
                  ? 'text-emerald-600'
                  : 'text-gray-500'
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
            onScrollToIndexFailed={({ index }) => {
              listRef.current?.scrollToOffset({
                offset: index * 72,
                animated: true,
              });
            }}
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
              const showUnreadDivider = item.id === firstUnreadId && unreadCount > 0;
              const isLastInBurst =
                !newerMsg ||
                newerMsg.sender_id !== item.sender_id ||
                !isSameCalendarDay(item.created_at, newerMsg.created_at);

              const isFailed = item._status === 'failed';
              const isSending = item._status === 'sending';
              const isRead = Boolean(item.is_read);
              const isDelivered = Boolean(
                item.is_delivered || isRead || isOtherPresentInRoom || otherUser?.is_online
              );

              const quotedTarget = item.reply_to_id
                ? messagesById.get(item.reply_to_id) ?? item._replyPreview ?? null
                : item._replyPreview ?? null;

              const isHighlighted = highlightedMessageId === item.id;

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

                  {showUnreadDivider && (
                    <View className="flex-row items-center my-3">
                      <View className="flex-1 h-px bg-blue-200" />
                      <View className="mx-3 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
                        <Text className="text-[11px] font-semibold text-blue-700">
                          {unreadCount} unread {unreadCount === 1 ? 'message' : 'messages'}
                        </Text>
                      </View>
                      <View className="flex-1 h-px bg-blue-200" />
                    </View>
                  )}

                  <SwipeableMessageRow
                    enabled={!isFailed}
                    onReply={() => handleTriggerReply(item)}
                  >
                    <TouchableOpacity
                      activeOpacity={isFailed ? 0.75 : 0.9}
                      onPress={() => isFailed && sendText(item.content, item)}
                      onLongPress={() => !isFailed && handleTriggerReply(item)}
                      delayLongPress={260}
                      className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl ${
                        isLastInBurst ? 'mb-3' : 'mb-1'
                      } ${
                        isMe
                          ? `self-end ${
                              isFailed
                                ? 'bg-red-50 border border-red-200'
                                : isHighlighted
                                ? 'bg-blue-200 border border-blue-400'
                                : 'bg-blue-100 border border-blue-200/80'
                            } ${isLastInBurst ? 'rounded-br-sm' : ''}`
                          : `self-start ${
                              isHighlighted
                                ? 'bg-blue-50 border border-blue-300'
                                : 'bg-white border border-gray-200/80'
                            } ${isLastInBurst ? 'rounded-bl-sm' : ''}`
                      }`}
                    >
                      {quotedTarget && (
                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => scrollToQuotedMessage(quotedTarget.id)}
                          className={`mb-2 rounded-xl px-2.5 py-1.5 border-l-4 border-blue-600 ${
                            isMe ? 'bg-white/75' : 'bg-gray-100'
                          }`}
                        >
                          <Text
                            className="text-[11px] font-bold text-blue-600"
                            numberOfLines={1}
                          >
                            {quotedTarget.sender_id === session?.user?.id
                              ? 'You'
                              : displayName}
                          </Text>
                          <Text
                            className="text-xs text-gray-600 mt-0.5"
                            numberOfLines={2}
                          >
                            {quotedTarget.content}
                          </Text>
                        </TouchableOpacity>
                      )}

                      <Text
                        className={`text-[15px] leading-5 ${
                          isFailed ? 'text-red-900' : 'text-gray-900'
                        }`}
                      >
                        {item.content}
                      </Text>

                      <View className="flex-row items-center justify-end mt-1 gap-1">
                        <Text
                          className={`text-[11px] ${
                            isFailed
                              ? 'text-red-600 font-medium'
                              : isMe
                              ? 'text-gray-500'
                              : 'text-gray-400'
                          }`}
                        >
                          {isFailed
                            ? 'Failed • Tap to retry'
                            : formatMessageTime(item.created_at)}
                        </Text>

                        {isMe && (
                          <Ionicons
                            name={
                              isFailed
                                ? 'alert-circle'
                                : isSending
                                ? 'time-outline'
                                : isRead || isDelivered
                                ? 'checkmark-done'
                                : 'checkmark'
                            }
                            size={14}
                            color={
                              isFailed
                                ? '#DC2626'
                                : isRead
                                ? '#2563EB'
                                : '#6B7280'
                            }
                          />
                        )}
                      </View>
                    </TouchableOpacity>
                  </SwipeableMessageRow>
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
        style={{ paddingBottom: composerBottomPadding }}
        className="bg-white border-t border-gray-100 px-3.5 pt-2.5"
      >
        {replyingTo && (
          <View className="flex-row items-center bg-gray-50 border border-gray-200/80 rounded-2xl px-3 py-2 mb-2">
            <View className="w-1 self-stretch bg-blue-600 rounded-full mr-2.5" />
            <View className="flex-1 mr-2">
              <Text className="text-xs font-bold text-blue-600" numberOfLines={1}>
                Replying to{' '}
                {replyingTo.sender_id === session?.user?.id ? 'You' : displayName}
              </Text>
              <Text className="text-xs text-gray-600 mt-0.5" numberOfLines={1}>
                {replyingTo.content}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setReplyingTo(null)}
              accessibilityLabel="Cancel reply"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="w-6 h-6 rounded-full bg-gray-200/80 items-center justify-center"
            >
              <Ionicons name="close" size={14} color="#4B5563" />
            </TouchableOpacity>
          </View>
        )}

        <View className="flex-row items-end gap-2.5">
          <TextInput
            ref={inputRef}
            className="flex-1 bg-gray-100 border border-gray-200/70 rounded-3xl px-4 py-2.5 text-base text-gray-900"
            style={{ minHeight: 44, maxHeight: 112, textAlignVertical: 'center' }}
            placeholder="Message..."
            placeholderTextColor="#9CA3AF"
            multiline
            maxLength={2000}
            value={text}
            onChangeText={handleTextChange}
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
