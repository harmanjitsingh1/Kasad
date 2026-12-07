import { supabase } from '../lib/supabase';

export const chatService = {
  async getOrCreateConversation(currentUserId: string, otherUserId: string): Promise<string> {
    // Sort IDs so user1_id is always consistent (prevents duplicate chats)
    const [user1, user2] = [currentUserId, otherUserId].sort();

    const { data: existing } = await supabase
      .from('conversations')
      .select('id')
      .eq('user1_id', user1)
      .eq('user2_id', user2)
      .single();

    if (existing) return existing.id;

    const { data: created, error } = await supabase
      .from('conversations')
      .insert({ user1_id: user1, user2_id: user2 })
      .select('id')
      .single();

    if (error) throw error;
    return created.id;
  },

  async sendMessage(conversationId: string, senderId: string, content: string) {
    const trimmed = content.trim();
    if (!trimmed) return;

    const { error: msgError } = await supabase.from('messages').insert({
      conversation_id: conversationId,
      sender_id: senderId,
      content: trimmed,
    });
    if (msgError) throw msgError;

    await supabase
      .from('conversations')
      .update({
        last_message: trimmed,
        last_message_at: new Date().toISOString(),
      })
      .eq('id', conversationId);
  },
};