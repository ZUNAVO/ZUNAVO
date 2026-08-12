import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import NavShell from '../components/NavShell';
import { supabase } from '../lib/supabase';

export default function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setSaved(false);
    setError(null);
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ full_name: fullName.trim(), avatar_url: avatarUrl.trim() || null })
      .eq('id', user.id);
    setSaving(false);
    if (updateError) return setError(updateError.message);
    await refreshProfile();
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  if (!profile || !user) return null;

  return (
    <NavShell>
      <div style={{ maxWidth: 480, margin: '0 auto', width: '100%', padding: '48px 20px' }}>
        <h2 style={{ marginBottom: 24 }}>Profile</h2>

        <div className="card" style={{ padding: 24, marginBottom: 20 }}>
          <Row label="ZUNAVO ID" value={<span className="mono">{profile.zunavo_id}</span>} />
          <Row label="Username" value={`@${profile.username}`} />
          <Row label="Email (private — never shown to other users)" value={user.email ?? ''} />
        </div>

        <form onSubmit={handleSave} className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--ink-300)' }}>
            Full name
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--ink-300)' }}>
            Avatar URL (optional)
            <input value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://…" />
          </label>
          {error && <div className="error-text">{error}</div>}
          <button className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save changes'}
          </button>
        </form>
      </div>
    </NavShell>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div className="hint-text" style={{ fontSize: 12, marginBottom: 2 }}>
        {label}
      </div>
      <div>{value}</div>
    </div>
  );
}
