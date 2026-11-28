import { useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { AuthMerchant } from '../types';

interface AuthState {
  merchant: AuthMerchant | null;
  loading: boolean;
  isAuthenticated: boolean;
}

const AUTH_TIMEOUT_MS = 8_000;

function withAuthTimeout<T>(operation: PromiseLike<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new Error('The authentication service did not respond.')),
      AUTH_TIMEOUT_MS
    );

    Promise.resolve(operation).then(
      (value) => {
        window.clearTimeout(timeout);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timeout);
        reject(error);
      }
    );
  });
}

const DEMO_MERCHANT: AuthMerchant = {
  id: 'demo-merchant',
  email: 'demo@udhaarai.ai',
  name: 'Demo Merchant',
  shopName: 'Aarav Tea Stall',
  category: 'F&B',
  city: 'Jaipur',
  state: 'Rajasthan',
  vpa: 'demo@upi',
  qrProvider: 'PhonePe',
  establishedYear: 2021,
  avatar: '🏪',
  accentColor: '#10b981',
};

function mapRow(row: any): AuthMerchant {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    shopName: row.shop_name,
    category: row.category,
    city: row.city,
    state: row.state,
    vpa: row.vpa,
    qrProvider: row.qr_provider,
    establishedYear: row.established_year,
    avatar: row.avatar,
    accentColor: row.accent_color,
  };
}

export function useAuth() {
  const [state, setState] = useState<AuthState>({ merchant: null, loading: true, isAuthenticated: false });

  const loadProfile = useCallback(async (userId: string) => {
    if (!supabase) {
      setState({ merchant: DEMO_MERCHANT, loading: false, isAuthenticated: true });
      return;
    }
    try {
      const { data, error } = await withAuthTimeout(
        supabase.from('merchants').select('*').eq('id', userId).single()
      );
      if (error || !data) {
        setState({ merchant: null, loading: false, isAuthenticated: false });
        return;
      }
      setState({ merchant: mapRow(data), loading: false, isAuthenticated: true });
    } catch {
      setState({ merchant: null, loading: false, isAuthenticated: false });
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setState({ merchant: DEMO_MERCHANT, loading: false, isAuthenticated: true });
      return;
    }

    withAuthTimeout(supabase.auth.getSession())
      .then(({ data: { session } }) => {
        if (session?.user) void loadProfile(session.user.id);
        else setState({ merchant: null, loading: false, isAuthenticated: false });
      })
      .catch(() => setState({ merchant: null, loading: false, isAuthenticated: false }));

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) void loadProfile(session.user.id);
      else setState({ merchant: null, loading: false, isAuthenticated: false });
    });

    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const signIn = async (email: string, password: string) => {
    if (!isSupabaseConfigured || !supabase) {
      return { success: true };
    }

    try {
      const { error } = await withAuthTimeout(supabase.auth.signInWithPassword({ email, password }));
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch {
      return { success: false, error: 'Could not reach the authentication service. Please try again.' };
    }
  };

  const signUp = async (data: {
    email: string;
    password: string;
    name: string;
    shopName: string;
    category: string;
    city: string;
    state: string;
    vpa: string;
  }) => {
    if (!isSupabaseConfigured || !supabase) {
      return { success: true, merchant: DEMO_MERCHANT };
    }

    try {
      const { error } = await withAuthTimeout(supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: {
          data: {
            name: data.name,
            shop_name: data.shopName,
            category: data.category,
            city: data.city,
            state: data.state,
            vpa: data.vpa,
          },
        },
      }));
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch {
      return { success: false, error: 'Could not reach the authentication service. Please try again.' };
    }
  };

  const updateProfile = async (updates: Partial<Omit<AuthMerchant, 'id' | 'email'>>) => {
    if (!isSupabaseConfigured || !supabase || !state.merchant) {
      return { success: false, error: 'Not signed in.' };
    }
    try {
      const { error } = await withAuthTimeout(
        supabase
          .from('merchants')
          .update({
            name: updates.name,
            shop_name: updates.shopName,
            category: updates.category,
            city: updates.city,
            state: updates.state,
            vpa: updates.vpa,
            qr_provider: updates.qrProvider,
            established_year: updates.establishedYear,
            avatar: updates.avatar,
            accent_color: updates.accentColor,
          })
          .eq('id', state.merchant.id)
      );

      if (error) return { success: false, error: error.message };

      setState((prev) => ({
        ...prev,
        merchant: prev.merchant ? { ...prev.merchant, ...updates } : prev.merchant,
      }));
      return { success: true };
    } catch {
      return { success: false, error: 'Could not reach the authentication service. Please try again.' };
    }
  };

  const signOut = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setState({ merchant: DEMO_MERCHANT, loading: false, isAuthenticated: true });
      return;
    }

    await supabase.auth.signOut();
    setState({ merchant: null, loading: false, isAuthenticated: false });
  };

  return { ...state, signIn, signUp, signOut, updateProfile };
}
