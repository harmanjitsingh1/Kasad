import { supabase } from '../lib/supabase';
import { Conversation, Message, Profile } from '../types';

export interface ConversationWithProfile extends Conversation {
  other_user?: Profile;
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
      // Recover cleanly if a concurrent insert created the pair first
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
    return (data as Message[]) ?? [];
  },

  async sendMessage(
    conversationId: string,
    senderId: string,
    content: string
  ): Promise<Message | null> {
    const trimmed = content.trim();
    if (!trimmed) return null;

    const { data: inserted, error: msgError } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: senderId,
        content: trimmed,
      })
      .select('*')
      .single();

    if (msgError) throw msgError;

    const { error: convError } = await supabase
      .from('conversations')
      .update({
        last_message: trimmed,
        last_message_at: inserted.created_at ?? new Date().toISOString(),
      })
      .eq('id', conversationId);

    if (convError) {
      // Message was persisted; conversation summary update failure should not fail send
      console.warn('Failed to update conversation preview:', convError.message);
    }

    return inserted as Message;
  },
};
