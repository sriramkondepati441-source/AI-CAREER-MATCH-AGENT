import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import supabase from '../lib/supabase';
import { api } from '../lib/api';
import type { Profile, ProfileCompletion } from '../lib/types';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  completion: ProfileCompletion | null;
  loading: boolean;
  profileLoading: boolean;
  isAdmin: boolean;
  refreshProfile: () => Promise<void>;
  setProfile: (profile: Profile, completion?: ProfileCompletion) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  session: null,
  profile: null,
  completion: null,
  loading: true,
  profileLoading: false,
  isAdmin: false,
  refreshProfile: async () => {},
  setProfile: () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [completion, setCompletion] = useState<ProfileCompletion | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    try {
      const response = await api.profile.get();
      setProfileState(response.profile);
      setCompletion(response.completion);
    } catch (error) {
      console.error('[auth] could not load profile:', error);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (user) {
      void loadProfile();
    } else {
      setProfileState(null);
      setCompletion(null);
    }
  }, [user, loadProfile]);

  const setProfile = useCallback((nextProfile: Profile, nextCompletion?: ProfileCompletion) => {
    setProfileState(nextProfile);
    if (nextCompletion) setCompletion(nextCompletion);
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfileState(null);
    setCompletion(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      profile,
      completion,
      loading,
      profileLoading,
      isAdmin: Boolean(profile?.is_admin),
      refreshProfile: loadProfile,
      setProfile,
      signOut,
    }),
    [user, session, profile, completion, loading, profileLoading, loadProfile, setProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
