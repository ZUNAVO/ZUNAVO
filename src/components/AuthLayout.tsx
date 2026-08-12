import React from 'react';
import { Link } from 'react-router-dom';

export default function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '5vh 20px' }}>
      <div style={{ width: '100%', maxWidth: 420 }}>
        <Link
          to="/"
          className="display"
          style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 32, justifyContent: 'center' }}
        >
          <div
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              background: 'var(--signal)',
              color: 'var(--ink-950)',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 700,
              fontSize: 15,
            }}
          >
            Z
          </div>
          <span style={{ fontSize: 18, fontWeight: 600 }}>ZUNAVO</span>
        </Link>
        <div className="card" style={{ padding: 32 }}>
          <h2 style={{ fontSize: 22, marginBottom: subtitle ? 8 : 22, textAlign: 'center' }}>{title}</h2>
          {subtitle && (
            <p className="hint-text" style={{ textAlign: 'center', marginBottom: 24 }}>
              {subtitle}
            </p>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
