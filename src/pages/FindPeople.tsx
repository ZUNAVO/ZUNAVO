import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useOnlineUsers } from '../contexts/PresenceContext';
import NavShell from '../components/NavShell';
import { fetchProfileByZunavoId, findOrCreateConversation } from '../lib/chat';
import type { Profile } from '../types';

export default function FindPeople() {
  const { user, profile } = useAuth();
  const onlineUsers = useOnlineUsers();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Profile | null | undefined>(undefined);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(undefined);
    const id = query.trim();
    if (!id) return;

    setSearching(true);
    const found = await fetchProfileByZunavoId(id);
    setSearching(false);

    if (!found) {
      setResult(null);
      return;
    }
    if (found.id === user?.id) {
      setError("That's your own ZUNAVO ID.");
      setResult(null);
      return;
    }
    setResult(found);
  }

  async function handleMessage(peer: Profile) {
    if (!user) return;
    setStarting(true);
    try {
      const convo = await findOrCreateConversation(user.id, peer.id);
      navigate(`/chats/${convo.id}`);
    } catch (err: any) {
      setError(err.message ?? 'Could not start a conversation.');
    } finally {
      setStarting(false);
    }
  }

  return (
    <NavShell>
      <div style={{ maxWidth: 480, margin: '0 auto', width: '100%', padding: '48px 20px' }}>
        <h2 style={{ marginBottom: 6 }}>Find people</h2>
        <p className="hint-text" style={{ marginBottom: 24 }}>
          Search for someone using their ZUNAVO ID — never their email.
        </p>

        {profile && (
          <div className="card" style={{ padding: 16, marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="hint-text" style={{ fontSize: 12, marginBottom: 2 }}>
                Your ZUNAVO ID
              </div>
              <div className="mono display" style={{ fontSize: 18 }}>
                {profile.zunavo_id}
              </div>
            </div>
            <button className="btn btn-ghost" onClick={() => navigator.clipboard.writeText(profile.zunavo_id)}>
              Copy
            </button>
          </div>
        )}

        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value.toUpperCase())}
            placeholder="ZNV-XXXXXX"
            className="mono"
          />
          <button className="btn btn-primary" disabled={searching || !query.trim()}>
            {searching ? '…' : 'Search'}
          </button>
        </form>

        {error && <div className="error-text" style={{ marginBottom: 12 }}>{error}</div>}

        {result === null && <p className="hint-text">No ZUNAVO account found with that ID.</p>}

        {result && (
          <div className="card" style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 99,
                background: 'var(--ink-700)',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 600,
              }}
            >
              {result.full_name.slice(0, 2).toUpperCase()}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600 }}>{result.full_name}</div>
              <div className="hint-text">@{result.username}</div>
              <div className="hint-text" style={{ fontSize: 12 }}>
                {onlineUsers.has(result.id) ? <span style={{ color: 'var(--signal)' }}>Online</span> : 'Offline'}
              </div>
            </div>
            <button className="btn btn-primary" onClick={() => handleMessage(result)} disabled={starting}>
              Message
            </button>
          </div>
        )}
      </div>
    </NavShell>
  );
}
