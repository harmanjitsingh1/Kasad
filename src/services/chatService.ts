import { supabase } from '../lib/supabase';
import { Conversation, Message, Profile, ReplyPreview } from '../types';

export interface ConversationWithProfile extends Conversation {
  other_user?: Profile;
}

const REPLY_PREFIX = '__KASAD_REPLY__:';

export function stripReplyEnvelope(rawContent: string): string {
  if (!rawContent.startsWith(REPLY_PREFIX)) return rawContent;
  const newlineIdx = rawContent.indexOf('\n');
  if (newlineIdx === -1) return rawContent;
  return rawContent.slice(newlineIdx + 1);
}

export function parseMessageReply<T extends Message>(msg: T): T {
  if (!msg.content || !msg.content.startsWith(REPLY_PREFIX)) {
    return msg;
  }

  const newlineIdx = msg.content.indexOf('\n');
  if (newlineIdx === -1) {
    return msg;
  }

  const jsonPart = msg.content.slice(REPLY_PREFIX.length, newlineIdx);
  const cleanContent = msg.content.slice(newlineIdx + 1);

  try {
    const parsed = JSON.parse(jsonPart) as ReplyPreview;
    if (parsed && parsed.id && typeof parsed.content === 'string') {
      return {
        ...msg,
        content: cleanContent,
        reply_to_id: msg.reply_to_id ?? parsed.id,
        _replyPreview: parsed,
      };
    }
  } catch {
    // Ignore malformed reply envelope
  }

  return {
    ...msg,
    content: cleanContent,
  };
}

function encodeReplyContent(replyTarget: ReplyPreview, trimmedContent: string): string {
  const safePreview: ReplyPreview = {
    id: replyTarget.id,
    sender_id: replyTarget.sender_id,
    content: replyTarget.content.slice(0, 140),
  };
  return `${REPLY_PREFIX}${JSON.stringify(safePreview)}\n${trimmedContent}`;
}

export const chatService = {
  async getOrCreateConversation(currentUserId: string, otherUserId: string): Promise<string> {
    // Sort IDs so user1_id is always consistent (prevents duplicate chats)
    const [user1, user2] = [currentUserId, otherUserId].sort();

    const { data: existing, error: fetchError } = await supabase
      .from('conversations')
      .select('id')
      .eq('user1_id', user1)
      .eq('user2_id', user2)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (existing) return existing.id;

    const { data: created, error } = await supabase
      .from('conversations')
      .insert({ user1_id: user1, user2_id: user2 })
      .select('id')
      .single();

    if (error) {
      const { data: retryExisting } = await supabase
        .from('conversations')
        .select('id')
        .eq('user1_id', user1)
        .eq('user2_id', user2)
        .maybeSingle();
      if (retryExisting) return retryExisting.id;
      throw error;
    }

    return created.id;
  },

  async getConversationById(
    conversationId: string,
    currentUserId: string
  ): Promise<ConversationWithProfile | null> {
    const { data, error } = await supabase
      .from('conversations')
      .select('*, user1:profiles!user1_id(*), user2:profiles!user2_id(*)')
      .eq('id', conversationId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    const row = data as any;
    return {
      ...row,
      other_user: row.user1_id === currentUserId ? row.user2 : row.user1,
    };
  },

  async fetchMessages(conversationId: string): Promise<Message[]> {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return ((data as Message[]) ?? []).map((m) => parseMessageReply(m));
  },

  async fetchUnreadCounts(
    conversationIds: string[],
    currentUserId: string
  ): Promise<Record<string, number>> {
    if (conversationIds.length === 0) return {};

    const { data, error } = await supabase
      .from('messages')
      .select('conversation_id')
      .in('conversation_id', conversationIds)
      .neq('sender_id', currentUserId)
      .eq('is_read', false);

    if (error || !data) return {};

    const counts: Record<string, number> = {};
    for (const row of data as Array<{ conversation_id: string }>) {
      counts[row.conversation_id] = (counts[row.conversation_id] ?? 0) + 1;
    }
    return counts;
  },

  async sendMessage(
    conversationId: string,
    senderId: string,
    content: string,
    replyTarget?: ReplyPreview | null
  ): Promise<Message | null> {
    const trimmed = content.trim();
    if (!trimmed) return null;

    const payload: Record<string, any> = {
      conversation_id: conversationId,
      sender_id: senderId,
      content: trimmed,
    };
    if (replyTarget?.id) {
      payload.reply_to_id = replyTarget.id;
    }

    let { data: inserted, error: msgError } = await supabase
      .from('messages')
      .insert(payload)
      .select('*')
      .single();

    // If reply_to_id column is not yet migrated on remote DB, persist reply metadata in content
    if (msgError && replyTarget?.id) {
      const encodedContent = encodeReplyContent(replyTarget, trimmed);
      const fallback = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: senderId,
          content: encodedContent,
        })
        .select('*')
        .single();
      inserted = fallback.data;
      msgError = fallback.error;
    }

    if (msgError) throw msgError;

    const { error: convError } = await supabase
      .from('conversations')
      .update({
        last_message: trimmed,
        last_message_at: inserted.created_at ?? new Date().toISOString(),
      })
      .eq('id', conversationId);

    if (convError) {
      console.warn('Failed to update conversation preview:', convError.message);
    }

    return parseMessageReply(inserted as Message);
  },

  async markMessagesAsDelivered(conversationId: string, currentUserId: string): Promise<void> {
    try {
      await supabase
        .from('messages')
        .update({ is_delivered: true })
        .eq('conversation_id', conversationId)
        .neq('sender_id', currentUserId)
        .eq('is_delivered', false);
    } catch {
      // Ignore if is_delivered column is not present yet
    }
  },

  async markMessagesAsRead(conversationId: string, currentUserId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('messages')
        .update({ is_read: true, is_delivered: true })
        .eq('conversation_id', conversationId)
        .neq('sender_id', currentUserId)
        .eq('is_read', false);

      if (error) {
        const { error: fallbackError } = await supabase
          .from('messages')
          .update({ is_read: true })
          .eq('conversation_id', conversationId)
          .neq('sender_id', currentUserId)
          .eq('is_read', false);

        if (fallbackError) {
          console.warn('Failed to mark messages as read:', fallbackError.message);
        }
      }
    } catch {
      // Best-effort read receipt persistence
    }
  },

  async updatePresence(userId: string, isOnline: boolean): Promise<void> {
    try {
      await supabase
        .from('profiles')
        .update({
          is_online: isOnline,
          last_seen: new Date().toISOString(),
        })
        .eq('id', userId);
    } catch {
      // Best-effort presence update
    }
  },
};
