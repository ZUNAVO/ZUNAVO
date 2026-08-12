import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import AuthLayout from '../components/AuthLayout';

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function passwordStrengthOk(pw: string): string | null {
    if (pw.length < 8) return 'Password must be at least 8 characters.';
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Password needs at least one letter and one number.';
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) return setError('Enter your full name.');
    const uname = username.trim().toLowerCase();
    if (!USERNAME_RE.test(uname)) {
      return setError('Username must be 3–20 characters: lowercase letters, numbers, underscores only.');
    }
    if (!EMAIL_RE.test(email.trim())) return setError('Enter a valid email address.');
    const pwError = passwordStrengthOk(password);
    if (pwError) return setError(pwError);
    if (password !== confirmPassword) return setError('Passwords do not match.');

    setSubmitting(true);
    try {
      const { data: available, error: rpcError } = await supabase.rpc('username_available', {
        check_username: uname,
      });
      if (rpcError) throw new Error(rpcError.message);
      if (!available) {
        setSubmitting(false);
        return setError('That username is already taken.');
      }

      const { error: signUpError } = await signUp({
        fullName: fullName.trim(),
        username: uname,
        email: email.trim(),
        password,
      });

      if (signUpError) {
        setSubmitting(false);
        if (/already registered|already exists/i.test(signUpError)) {
          return setError('An account with that email already exists. Try logging in instead.');
        }
        return setError(signUpError);
      }

      navigate('/verify', { state: { email: email.trim() } });
    } catch (err: any) {
      setSubmitting(false);
      setError(err.message ?? 'Something went wrong. Please try again.');
    }
  }

  return (
    <AuthLayout title="Create your ZUNAVO account" subtitle="We'll send a real 6-digit code to verify your email.">
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label="Full name">
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ada Lovelace" autoComplete="name" />
        </Field>
        <Field label="Username">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            placeholder="ada_lovelace"
            autoComplete="username"
          />
        </Field>
        <Field label="Email">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            autoComplete="new-password"
          />
        </Field>
        <Field label="Confirm password">
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your password"
            autoComplete="new-password"
          />
        </Field>

        {error && <div className="error-text">{error}</div>}

        <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: 6 }}>
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="hint-text" style={{ marginTop: 18, textAlign: 'center' }}>
        Already have an account?{' '}
        <Link to="/login" style={{ color: 'var(--signal)' }}>
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--ink-300)' }}>
      {label}
      {children}
    </label>
  );
}
