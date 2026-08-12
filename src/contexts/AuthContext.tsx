import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { getOrCreateIdentityKeyPair, exportPublicKeyJwk } from '../lib/crypto';
import type { Profile } from '../types';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  isEmailVerified: boolean;
  refreshProfile: () => Promise<void>;
  signUp: (params: {
    fullName: string;
    username: string;
    email: string;
    password: string;
  }) => Promise<{ error: string | null }>;
  verifyOtp: (email: string, token: string) => Promise<{ error: string | null }>;
  resendOtp: (email: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId: string) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
    setProfile(data as Profile | null);
    return data as Profile | null;
  }, []);

  // Ensures this device has an identity keypair and that the public key
  // is published to this user's profile row. Runs after every sign-in.
  const bootstrapDeviceKeys = useCallback(async (userId: string) => {
    const keyPair = await getOrCreateIdentityKeyPair(userId);
    const publicJwk = await exportPublicKeyJwk(keyPair.publicKey);
    await supabase.from('profiles').update({ public_key: publicJwk }).eq('id', userId);
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) {
        await loadProfile(data.session.user.id);
        if (data.session.user.email_confirmed_at) {
          await bootstrapDeviceKeys(data.session.user.id);
        }
      }
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      setSession(newSession);
      if (newSession?.user) {
        await loadProfile(newSession.user.id);
        if (newSession.user.email_confirmed_at) {
          await bootstrapDeviceKeys(newSession.user.id);
        }
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile, bootstrapDeviceKeys]);

  const signUp: AuthContextValue['signUp'] = async ({ fullName, username, email, password }) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, username: username.toLowerCase() },
      },
    });
    if (error) return { error: error.message };
    return { error: null };
  };

  const verifyOtp: AuthContextValue['verifyOtp'] = async (email, token) => {
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'signup',
    });
    if (error) return { error: error.message };
    if (data.user) {
      await bootstrapDeviceKeys(data.user.id);
    }
    return { error: null };
  };

  const resendOtp: AuthContextValue['resendOtp'] = async (email) => {
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    if (error) return { error: error.message };
    return { error: null };
  };

  const signIn: AuthContextValue['signIn'] = async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const refreshProfile = async () => {
    if (session?.user) await loadProfile(session.user.id);
  };

  const value: AuthContextValue = {
    session,
    user: session?.user ?? null,
    profile,
    loading,
    isEmailVerified: !!session?.user?.email_confirmed_at,
    refreshProfile,
    signUp,
    verifyOtp,
    resendOtp,
    signIn,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
