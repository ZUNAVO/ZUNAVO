import React from 'react';
import { Link } from 'react-router-dom';

export default function Landing() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '24px 6vw',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            className="display"
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              background: 'var(--signal)',
              color: 'var(--ink-950)',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 700,
            }}
          >
            Z
          </div>
          <span className="display" style={{ fontSize: 20, fontWeight: 600 }}>
            ZUNAVO
          </span>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link to="/login" className="btn btn-ghost">
            Log in
          </Link>
          <Link to="/register" className="btn btn-primary">
            Create account
          </Link>
        </div>
      </header>

      <section
        style={{
          flex: 1,
          display: 'grid',
          placeItems: 'center',
          padding: '4vh 6vw 8vh',
          textAlign: 'center',
        }}
      >
        <div style={{ maxWidth: 720 }}>
          <div
            className="mono hint-text"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              border: '1px solid var(--ink-600)',
              borderRadius: 999,
              padding: '6px 14px',
              marginBottom: 28,
              fontSize: 12,
              textTransform: 'uppercase',
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: 99, background: 'var(--signal)' }} />
            End-to-end encrypted · your keys never leave your device
          </div>

          <h1 className="display" style={{ fontSize: 'clamp(2.4rem, 6vw, 4rem)', lineHeight: 1.05, marginBottom: 20 }}>
            A private line,
            <br />
            just for two.
          </h1>
          <p style={{ color: 'var(--ink-300)', fontSize: 18, maxWidth: 520, margin: '0 auto 36px' }}>
            Create an account, verify it's really you with a code sent to your email,
            get your own ZUNAVO ID, and share it with exactly one person you want to talk to.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/register" className="btn btn-primary" style={{ padding: '14px 28px', fontSize: 16 }}>
              Get your ZUNAVO ID
            </Link>
            <Link to="/login" className="btn btn-ghost" style={{ padding: '14px 28px', fontSize: 16 }}>
              I already have an account
            </Link>
          </div>
        </div>
      </section>

      <section style={{ padding: '0 6vw 8vh' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 16,
            maxWidth: 960,
            margin: '0 auto',
          }}
        >
          {[
            {
              title: 'Verified by email',
              body: 'A real 6-digit code lands in your inbox before your account can send or receive anything.',
            },
            {
              title: 'Found by ID, not email',
              body: 'Share your ZUNAVO ID like a handle. Your email address is never shown to anyone.',
            },
            {
              title: 'Encrypted on your device',
              body: 'Messages are locked with a key only your browser holds, before they ever reach a server.',
            },
          ].map((f) => (
            <div key={f.title} className="card" style={{ padding: 22 }}>
              <h3 style={{ fontSize: 17, marginBottom: 8 }}>{f.title}</h3>
              <p style={{ color: 'var(--ink-300)', fontSize: 14, lineHeight: 1.5, margin: 0 }}>{f.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
