import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import NavShell from '../components/NavShell';
import { supabase } from '../lib/supabase';
import { isSoundEnabled, setSoundEnabled } from '../lib/preferences';
import { requestNotificationPermission, canRequestBrowserNotifications } from '../lib/notifications';

export default function SettingsPage() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();

  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    canRequestBrowserNotifications() ? Notification.permission : 'unsupported'
  );
  const [newPassword, setNewPassword] = useState('');
  const [pwStatus, setPwStatus] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  async function toggleOnlineStatus(next: boolean) {
    if (!user) return;
    await supabase.from('profiles').update({ show_online_status: next }).eq('id', user.id);
    await refreshProfile();
  }

  function toggleSound(next: boolean) {
    setSoundOn(next);
    setSoundEnabled(next);
  }

  async function handleEnableNotifications() {
    const perm = await requestNotificationPermission();
    setNotifPermission(perm);
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwStatus(null);
    setPwError(null);
    if (newPassword.length < 8) return setPwError('New password must be at least 8 characters.');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return setPwError(error.message);
    setPwStatus('Password updated.');
    setNewPassword('');
  }

  async function handleLogout() {
    await signOut();
    navigate('/login');
  }

  return (
    <NavShell>
      <div style={{ maxWidth: 520, margin: '0 auto', width: '100%', padding: '48px 20px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <h2>Settings</h2>

        <Section title="Account">
          <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--ink-300)' }}>
              Change password
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password"
                autoComplete="new-password"
              />
            </label>
            {pwError && <div className="error-text">{pwError}</div>}
            {pwStatus && <div className="hint-text" style={{ color: 'var(--signal)' }}>{pwStatus}</div>}
            <button className="btn btn-ghost" type="submit" style={{ alignSelf: 'flex-start' }}>
              Update password
            </button>
          </form>
          <button className="btn btn-danger" style={{ marginTop: 14 }} onClick={handleLogout}>
            Log out
          </button>
        </Section>

        <Section title="Privacy">
          <ToggleRow
            label="Show my online status"
            description="When off, others see you as offline and you won't broadcast presence."
            checked={profile?.show_online_status ?? true}
            onChange={toggleOnlineStatus}
          />
        </Section>

        <Section title="Notifications">
          <ToggleRow label="Notification sound" description="Play a sound for incoming messages." checked={soundOn} onChange={toggleSound} />
          <div style={{ marginTop: 16 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Browser notifications</div>
            {notifPermission === 'unsupported' && <p className="hint-text">Not supported in this browser.</p>}
            {notifPermission === 'granted' && <p className="hint-text" style={{ color: 'var(--signal)' }}>Enabled</p>}
            {notifPermission === 'denied' && (
              <p className="hint-text">Blocked — enable notifications for this site in your browser settings.</p>
            )}
            {notifPermission === 'default' && (
              <button className="btn btn-ghost" onClick={handleEnableNotifications}>
                Enable browser notifications
              </button>
            )}
          </div>
        </Section>
      </div>
    </NavShell>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card" style={{ padding: 22 }}>
      <h3 style={{ fontSize: 16, marginBottom: 16 }}>{title}</h3>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
      <div>
        <div style={{ fontWeight: 600 }}>{label}</div>
        {description && (
          <div className="hint-text" style={{ fontSize: 12.5 }}>
            {description}
          </div>
        )}
      </div>
      <button
        onClick={() => onChange(!checked)}
        style={{
          width: 44,
          height: 26,
          borderRadius: 99,
          border: 'none',
          background: checked ? 'var(--signal)' : 'var(--ink-600)',
          position: 'relative',
          flexShrink: 0,
        }}
        aria-pressed={checked}
      >
        <span
          style={{
            position: 'absolute',
            top: 3,
            left: checked ? 21 : 3,
            width: 20,
            height: 20,
            borderRadius: 99,
            background: '#fff',
            transition: 'left 0.15s ease',
          }}
        />
      </button>
    </div>
  );
}
