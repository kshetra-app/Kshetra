import { bindHomeAccount } from '../lib/accountHome';
import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { bootstrapSupabase, teardownSupabase } from '../lib/supabaseBootstrap';
import { apiClient } from '../lib/api';
import { forgetPushRegistration, storedPushRegistration } from '../lib/notifications';
import { trackProductEvent } from '../lib/analytics';
import { useNotificationsStore } from './notifications';
import { useUserProfileStore } from './userProfile';
import { useContributorVerificationStore, clearLegacyContributorVerificationCache } from './contributorVerification';
import { purgeLegacyKycSubmissions } from '../lib/offlineSync';

interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
  initialized: boolean;

  initialize: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<{ error: string | null }>;
  signUpWithEmail: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  session: null,
  user: null,
  loading: false,
  initialized: false,

  initialize: async () => {
    await Promise.all([clearLegacyContributorVerificationCache(), Promise.resolve(purgeLegacyKycSubmissions())]);
    if (!useNotificationsStore.persist.hasHydrated()) {
      await useNotificationsStore.persist.rehydrate();
    }
    if (!useUserProfileStore.persist.hasHydrated()) {
      await useUserProfileStore.persist.rehydrate();
    }

    if (!isSupabaseConfigured) {
      useContributorVerificationStore.getState().setOwnerUserId(null);
      useUserProfileStore.getState().clearProfile();
      set({ initialized: true });
      return;
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      bindHomeAccount(session?.user.id ?? null);
      set({
        session,
        user: session?.user ?? null,
        initialized: true,
      });
      const cachedProfile = useUserProfileStore.getState().profile;
      if (!session || (cachedProfile && cachedProfile.id !== session.user.id)) {
        useUserProfileStore.getState().clearProfile();
      }
      useNotificationsStore.getState().setOwnerUserId(session?.user.id ?? null);
      useContributorVerificationStore.getState().setOwnerUserId(session?.user.id ?? null);

      // Bootstrap backend connection if session exists
      if (session) {
        bootstrapSupabase();
      }

      // Listen for auth state changes
      supabase.auth.onAuthStateChange((_event, session) => {
        bindHomeAccount(session?.user.id ?? null);
        set({
          session,
          user: session?.user ?? null,
        });
        const cachedProfile = useUserProfileStore.getState().profile;
        if (!session || (cachedProfile && cachedProfile.id !== session.user.id)) {
          useUserProfileStore.getState().clearProfile();
        }
        useNotificationsStore.getState().setOwnerUserId(session?.user.id ?? null);
        useContributorVerificationStore.getState().setOwnerUserId(session?.user.id ?? null);
        if (session) {
          bootstrapSupabase();
        } else {
          teardownSupabase();
        }
      });
    } catch {
      set({ initialized: true });
    }
  },

  signInWithEmail: async (email, password) => {
    set({ loading: true });
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    set({ loading: false });
    return { error: error?.message ?? null };
  },

  signUpWithEmail: async (email, password) => {
    set({ loading: true });
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });
    set({ loading: false });
    if (!error && data.session) {
      void trackProductEvent(apiClient, 'signup_completed', { screen: '/auth/sign-up' });
    }
    return { error: error?.message ?? null };
  },

  signOut: async () => {
    set({ loading: true });
    try {
      const registration = await storedPushRegistration();
      if (registration && registration.userId === get().user?.id) {
        await apiClient.notifications.unregisterToken(registration.token);
        await forgetPushRegistration();
      }
    } catch {
      // The next device registration rebinds the token if sign-out occurs offline.
    }
    teardownSupabase();
    await supabase.auth.signOut();
    bindHomeAccount(null);
    set({ session: null, user: null, loading: false });
  },
}));
