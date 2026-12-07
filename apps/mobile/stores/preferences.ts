import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { mmkvStorage } from '../lib/storage';

export type ThemeMode = 'dark' | 'light' | 'system';
export type AppLanguage = 'en' | 'hi' | 'te';

interface PreferencesState {
  theme: ThemeMode;
  language: AppLanguage;
  notificationsEnabled: boolean;
  hapticFeedback: boolean;
  broadcastMode: boolean;
  shareUsageAnalytics: boolean;

  setTheme: (theme: ThemeMode) => void;
  setLanguage: (language: AppLanguage) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setHapticFeedback: (enabled: boolean) => void;
  setBroadcastMode: (enabled: boolean) => void;
  setShareUsageAnalytics: (enabled: boolean) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'light',
      language: 'en',
      notificationsEnabled: false,
      hapticFeedback: true,
      broadcastMode: false,
      shareUsageAnalytics: false,

      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setNotificationsEnabled: (enabled) => set({ notificationsEnabled: enabled }),
      setHapticFeedback: (enabled) => set({ hapticFeedback: enabled }),
      setBroadcastMode: (enabled) => set({ broadcastMode: enabled }),
      setShareUsageAnalytics: (enabled) => set({ shareUsageAnalytics: enabled }),
    }),
    {
      name: 'kshetra-preferences',
      storage: createJSONStorage(() => mmkvStorage),
    },
  ),
);
