export interface Profile {
  id: string;
  full_name: string;
  username: string;
  zunavo_id: string;
  public_key: string | null;
  avatar_url: string | null;
  show_online_status: boolean;
  last_seen: string;
  created_at: string;
}

export interface Conversation {
  id: string;
  user_a: string;
  user_b: string;
  created_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  ciphertext: string;
  iv: string;
  created_at: string;
  read_at: string | null;
}

export interface DecryptedMessage extends MessageRow {
  plaintext: string;
}

export interface ConversationSummary {
  conversation: Conversation;
  peer: Profile;
  lastMessage?: DecryptedMessage;
  unreadCount: number;
}
