import { supabase } from './supabase';
import {
  getOrCreateIdentityKeyPair,
  importPublicKeyJwk,
  deriveConversationKey,
  encryptMessage,
  decryptMessage,
} from './crypto';
import type { Conversation, MessageRow, Profile } from '../types';

const derivedKeyCache = new Map<string, CryptoKey>();

/** Derives (and caches) the AES-GCM key shared with a specific peer, keyed to their current public key. */
export async function getKeyForPeer(myUserId: string, peer: Profile): Promise<CryptoKey | null> {
  if (!peer.public_key) return null;
  const cacheKey = `${peer.id}:${peer.public_key}`;
  const cached = derivedKeyCache.get(cacheKey);
  if (cached) return cached;

  const { privateKey } = await getOrCreateIdentityKeyPair(myUserId);
  const peerPublicKey = await importPublicKeyJwk(peer.public_key);
  const key = await deriveConversationKey(privateKey, peerPublicKey);
  derivedKeyCache.set(cacheKey, key);
  return key;
}

export async function findOrCreateConversation(myId: string, peerId: string): Promise<Conversation> {
  const [userA, userB] = [myId, peerId].sort();

  const { data: existing } = await supabase
    .from('conversations')
    .select('*')
    .eq('user_a', userA)
    .eq('user_b', userB)
    .maybeSingle();

  if (existing) return existing as Conversation;

  const { data: created, error } = await supabase
    .from('conversations')
    .insert({ user_a: userA, user_b: userB })
    .select('*')
    .single();

  if (error) throw error;
  return created as Conversation;
}

export async function fetchProfileByZunavoId(zunavoId: string): Promise<Profile | null> {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('zunavo_id', zunavoId.trim().toUpperCase())
    .maybeSingle();
  return (data as Profile) ?? null;
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  return (data as Profile) ?? null;
}

export async function fetchMyConversations(myId: string): Promise<Conversation[]> {
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .or(`user_a.eq.${myId},user_b.eq.${myId}`)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data as Conversation[]) ?? [];
}

export async function fetchMessages(conversationId: string): Promise<MessageRow[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data as MessageRow[]) ?? [];
}

export async function sendEncryptedMessage(params: {
  conversationId: string;
  senderId: string;
  key: CryptoKey;
  plaintext: string;
}): Promise<void> {
  const trimmed = params.plaintext.trim();
  if (!trimmed) return;
  if (trimmed.length > 4000) throw new Error('Message is too long (4000 character limit).');

  const { ciphertext, iv } = await encryptMessage(params.key, trimmed);
  const { error } = await supabase.from('messages').insert({
    conversation_id: params.conversationId,
    sender_id: params.senderId,
    ciphertext,
    iv,
  });
  if (error) throw error;
}

export async function decryptRow(key: CryptoKey, row: MessageRow): Promise<string> {
  try {
    return await decryptMessage(key, { ciphertext: row.ciphertext, iv: row.iv });
  } catch {
    return '[Unable to decrypt this message on this device]';
  }
}

export async function markConversationRead(conversationId: string, myId: string): Promise<void> {
  await supabase
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .is('read_at', null)
    .neq('sender_id', myId);
}
