import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useOnlineUsers } from '../contexts/PresenceContext';
import { supabase } from '../lib/supabase';
import NavShell from '../components/NavShell';
import {
  fetchMyConversations,
  fetchProfile,
  fetchMessages,
  getKeyForPeer,
  decryptRow,
  sendEncryptedMessage,
  markConversationRead,
} from '../lib/chat';
import { playIncomingSound, showBrowserNotification } from '../lib/notifications';
import { isSoundEnabled } from '../lib/preferences';
import type { Conversation, DecryptedMessage, MessageRow, Profile, ConversationSummary } from '../types';

export default function Dashboard() {
  const { user, profile } = useAuth();
  const onlineUsers = useOnlineUsers();
  const navigate = useNavigate();
  const { conversationId } = useParams();

  const [summaries, setSummaries] = useState<Record<string, ConversationSummary>>({});
  const [loadingList, setLoadingList] = useState(true);
  const [activeMessages, setActiveMessages] = useState<DecryptedMessage[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const activeConversationRef = useRef<string | undefined>(conversationId);
  activeConversationRef.current = conversationId;

  const activeSummary = conversationId ? summaries[conversationId] : undefined;

  // ---- initial conversation list load ----
  const loadList = useCallback(async () => {
    if (!user) return;
    setLoadingList(true);
    const convos = await fetchMyConversations(user.id);
    const next: Record<string, ConversationSummary> = {};

    await Promise.all(
      convos.map(async (c) => {
        const peerId = c.user_a === user.id ? c.user_b : c.user_a;
        const peer = await fetchProfile(peerId);
        if (!peer) return;
        const msgs = await fetchMessages(c.id);
        const key = await getKeyForPeer(user.id, peer);
        const lastRow = msgs[msgs.length - 1];
        let lastMessage: DecryptedMessage | undefined;
        if (lastRow && key) {
          lastMessage = { ...lastRow, plaintext: await decryptRow(key, lastRow) };
        }
        const unreadCount = msgs.filter((m) => m.sender_id !== user.id && !m.read_at).length;
        next[c.id] = { conversation: c, peer, lastMessage, unreadCount };
      })
    );

    setSummaries(next);
    setLoadingList(false);
  }, [user]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  // ---- load messages for the active conversation ----
  useEffect(() => {
    if (!conversationId || !user || !activeSummary) {
      setActiveMessages([]);
      return;
    }
    let cancelled = false;
    setLoadingMessages(true);

    (async () => {
      const key = await getKeyForPeer(user.id, activeSummary.peer);
      const rows = await fetchMessages(conversationId);
      if (!key) {
        if (!cancelled) setActiveMessages([]);
        return;
      }
      const decrypted = await Promise.all(
        rows.map(async (r) => ({ ...r, plaintext: await decryptRow(key, r) }))
      );
      if (!cancelled) {
        setActiveMessages(decrypted);
        setLoadingMessages(false);
      }
      await markConversationRead(conversationId, user.id);
      setSummaries((prev) =>
        prev[conversationId] ? { ...prev, [conversationId]: { ...prev[conversationId], unreadCount: 0 } } : prev
      );
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, user, activeSummary?.peer.id, activeSummary?.peer.public_key]);

  // ---- realtime: new incoming messages across all my conversations ----
  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('zunavo-messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        async (payload) => {
          const row = payload.new as MessageRow;
          const isMine = row.sender_id === user.id;

          let summary = summaries[row.conversation_id];
          if (!summary) {
            // Message in a conversation we don't have cached yet (e.g. peer just messaged us first time).
            await loadList();
            summary = summaries[row.conversation_id];
          }
          if (!summary) return;

          const key = await getKeyForPeer(user.id, summary.peer);
          if (!key) return;
          const plaintext = await decryptRow(key, row);
          const decrypted: DecryptedMessage = { ...row, plaintext };

          const isViewingThisConvo = activeConversationRef.current === row.conversation_id;

          setSummaries((prev) => {
            const existing = prev[row.conversation_id];
            if (!existing) return prev;
            return {
              ...prev,
              [row.conversation_id]: {
                ...existing,
                lastMessage: decrypted,
                unreadCount: isMine || isViewingThisConvo ? existing.unreadCount : existing.unreadCount + 1,
              },
            };
          });

          if (isViewingThisConvo) {
            setActiveMessages((prev) => [...prev, decrypted]);
            if (!isMine) await markConversationRead(row.conversation_id, user.id);
          }

          if (!isMine && !isViewingThisConvo) {
            if (isSoundEnabled()) playIncomingSound();
            showBrowserNotification(`${summary.peer.full_name} sent you a message`, plaintext);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, summaries, loadList]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !conversationId || !activeSummary || !messageInput.trim()) return;
    setSending(true);
    try {
      const key = await getKeyForPeer(user.id, activeSummary.peer);
      if (!key) throw new Error('This contact has no encryption key published yet. Ask them to log in once.');
      const text = messageInput;
      setMessageInput('');
      await sendEncryptedMessage({ conversationId, senderId: user.id, key, plaintext: text });
    } catch (err: any) {
      alert(err.message ?? 'Could not send message.');
    } finally {
      setSending(false);
    }
  }

  const sortedSummaries = Object.values(summaries).sort((a, b) => {
    const at = a.lastMessage?.created_at ?? a.conversation.created_at;
    const bt = b.lastMessage?.created_at ?? b.conversation.created_at;
    return new Date(bt).getTime() - new Date(at).getTime();
  });

  const showListOnMobile = !conversationId;

  return (
    <NavShell>
      <div style={{ display: 'flex', height: '100%', minHeight: 0 }}>
        {/* Conversation list */}
        <div
          className={showListOnMobile ? 'mobile-show' : 'mobile-hide'}
          style={{
            width: 320,
            flexShrink: 0,
            borderRight: '1px solid var(--ink-700)',
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
          }}
        >
          <div style={{ padding: '20px 20px 12px' }}>
            <h2 style={{ fontSize: 20 }}>Chats</h2>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
            {loadingList && <p className="hint-text" style={{ padding: 20 }}>Loading conversations…</p>}
            {!loadingList && sortedSummaries.length === 0 && (
              <div style={{ padding: 20 }}>
                <p className="hint-text">No conversations yet.</p>
                <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => navigate('/find')}>
                  Find people
                </button>
              </div>
            )}
            {sortedSummaries.map((s) => (
              <ConversationRow
                key={s.conversation.id}
                summary={s}
                active={s.conversation.id === conversationId}
                online={onlineUsers.has(s.peer.id)}
                onClick={() => navigate(`/chats/${s.conversation.id}`)}
              />
            ))}
          </div>
        </div>

        {/* Active chat */}
        <div
          className={showListOnMobile ? 'mobile-hide' : 'mobile-show'}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}
        >
          {!activeSummary && (
            <div style={{ flex: 1, display: 'grid', placeItems: 'center', color: 'var(--ink-300)' }}>
              Select a conversation to start chatting.
            </div>
          )}
          {activeSummary && (
            <>
              <div
                style={{
                  padding: '16px 20px',
                  borderBottom: '1px solid var(--ink-700)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <button className="btn-ghost mobile-back" onClick={() => navigate('/chats')} style={{ border: 'none', padding: 6 }}>
                  ←
                </button>
                <Avatar name={activeSummary.peer.full_name} />
                <div>
                  <div style={{ fontWeight: 600 }}>{activeSummary.peer.full_name}</div>
                  <div className="hint-text" style={{ fontSize: 12 }}>
                    {onlineUsers.has(activeSummary.peer.id) ? (
                      <span style={{ color: 'var(--signal)' }}>Online</span>
                    ) : (
                      'Offline'
                    )}{' '}
                    · <span className="mono">{activeSummary.peer.zunavo_id}</span>
                  </div>
                </div>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {loadingMessages && <p className="hint-text">Decrypting messages…</p>}
                {!loadingMessages && activeMessages.length === 0 && (
                  <p className="hint-text">No messages yet. Say hello 👋</p>
                )}
                {activeMessages.map((m) => (
                  <MessageBubble key={m.id} message={m} mine={m.sender_id === user?.id} />
                ))}
              </div>

              <form onSubmit={handleSend} style={{ display: 'flex', gap: 10, padding: 16, borderTop: '1px solid var(--ink-700)' }}>
                <input
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder="Type an encrypted message…"
                  maxLength={4000}
                />
                <button type="submit" className="btn btn-primary" disabled={sending || !messageInput.trim()}>
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      <style>{`
        .mobile-hide, .mobile-back { }
        .mobile-back { display: none; }
        @media (max-width: 760px) {
          .mobile-hide { display: none !important; }
          .mobile-show { width: 100% !important; }
          .mobile-back { display: inline-flex !important; }
        }
      `}</style>
    </NavShell>
  );
}

function ConversationRow({
  summary,
  active,
  online,
  onClick,
}: {
  summary: ConversationSummary;
  active: boolean;
  online: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 20px',
        background: active ? 'var(--ink-800)' : 'transparent',
        border: 'none',
        borderLeft: active ? '3px solid var(--signal)' : '3px solid transparent',
        textAlign: 'left',
        color: 'inherit',
      }}
    >
      <div style={{ position: 'relative' }}>
        <Avatar name={summary.peer.full_name} />
        {online && (
          <span
            style={{
              position: 'absolute',
              bottom: -1,
              right: -1,
              width: 10,
              height: 10,
              borderRadius: 99,
              background: 'var(--signal)',
              border: '2px solid var(--ink-900)',
            }}
          />
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {summary.peer.full_name}
          </span>
        </div>
        <div
          className="hint-text"
          style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        >
          {summary.lastMessage?.plaintext ?? 'Say hello 👋'}
        </div>
      </div>
      {summary.unreadCount > 0 && (
        <span
          className="mono"
          style={{
            background: 'var(--amber)',
            color: 'var(--ink-950)',
            fontSize: 11,
            fontWeight: 700,
            borderRadius: 99,
            minWidth: 20,
            height: 20,
            display: 'grid',
            placeItems: 'center',
            padding: '0 6px',
          }}
        >
          {summary.unreadCount}
        </span>
      )}
    </button>
  );
}

function MessageBubble({ message, mine }: { message: DecryptedMessage; mine: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
      <div
        style={{
          maxWidth: '70%',
          padding: '10px 14px',
          borderRadius: mine ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
          background: mine ? 'var(--signal)' : 'var(--ink-800)',
          color: mine ? 'var(--ink-950)' : 'var(--ink-100)',
          wordBreak: 'break-word',
        }}
      >
        <div style={{ fontSize: 15, lineHeight: 1.4 }}>{message.plaintext}</div>
        <div
          style={{
            fontSize: 10.5,
            marginTop: 4,
            opacity: 0.7,
            textAlign: 'right',
          }}
        >
          {new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>
    </div>
  );
}

function Avatar({ name }: { name: string }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <div
      style={{
        width: 40,
        height: 40,
        borderRadius: 99,
        background: 'var(--ink-700)',
        display: 'grid',
        placeItems: 'center',
        fontSize: 14,
        fontWeight: 600,
        flexShrink: 0,
      }}
    >
      {initials}
    </div>
  );
}
