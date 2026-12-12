export interface Profile {
  id: string;
  email: string;
  full_name: string;
  username?: string | null;
  avatar_url?: string | null;
  is_online: boolean;
  last_seen: string;
  push_token?: string | null;
}

export interface Conversation {
  id: string;
  user1_id: string;
  user2_id: string;
  last_message: string | null;
  last_message_at: string;
  other_user?: Profile; // Joined on client
  unread_count?: number;
}

export interface ReplyPreview {
  id: string;
  sender_id: string;
  content: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  is_delivered?: boolean;
  reply_to_id?: string | null;
  _replyPreview?: ReplyPreview | null;
  created_at: string;
}