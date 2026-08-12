import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import AuthLayout from '../components/AuthLayout';

const RESEND_COOLDOWN_SECONDS = 60;

export default function VerifyOtp() {
  const { verifyOtp, resendOtp, session, isEmailVerified } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState<string>(
    (location.state as { email?: string })?.email || session?.user?.email || ''
  );
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (isEmailVerified) navigate('/chats', { replace: true });
  }, [isEmailVerified, navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!email.trim()) return setError('Enter the email you registered with.');
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code from your email.');

    setSubmitting(true);
    const { error: verifyError } = await verifyOtp(email.trim(), code);
    setSubmitting(false);

    if (verifyError) {
      if (/expired/i.test(verifyError)) return setError('That code has expired. Request a new one below.');
      if (/invalid/i.test(verifyError)) return setError('Incorrect code. Check your email and try again.');
      return setError(verifyError);
    }
    navigate('/chats', { replace: true });
  }

  async function handleResend() {
    setError(null);
    setInfo(null);
    if (!email.trim()) return setError('Enter your email first.');
    setSubmitting(true);
    const { error: resendError } = await resendOtp(email.trim());
    setSubmitting(false);
    if (resendError) return setError(resendError);
    setInfo('A new code is on its way to your inbox.');
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Please verify your email before continuing. Enter the 6-digit code we sent you."
    >
      <form onSubmit={handleVerify} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--ink-300)' }}>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--ink-300)' }}>
          6-digit code
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            inputMode="numeric"
            className="mono"
            style={{ fontSize: 22, textAlign: 'center', letterSpacing: '0.4em' }}
          />
        </label>

        {error && <div className="error-text">{error}</div>}
        {info && <div className="hint-text" style={{ color: 'var(--signal)' }}>{info}</div>}

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Verifying…' : 'Verify email'}
        </button>
        <button
          type="button"
          onClick={handleResend}
          className="btn btn-ghost"
          disabled={submitting || cooldown > 0}
        >
          {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend verification code'}
        </button>
      </form>
    </AuthLayout>
  );
}
