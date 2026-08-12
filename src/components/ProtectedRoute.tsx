import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function ProtectedRoute({ children }: { children: React.ReactElement }) {
  const { session, isEmailVerified, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh', color: 'var(--ink-300)' }}>
        Loading ZUNAVO…
      </div>
    );
  }

  if (!session) return <Navigate to="/login" replace />;
  if (!isEmailVerified) return <Navigate to="/verify" replace />;

  return children;
}
