import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { usePathname, useSegments } from 'expo-router';
import { PRODUCT_SCREEN_ROUTES } from '@kshetra/shared';
import { startProductAnalyticsSession, trackProductEvent } from './analytics';
import { apiClient } from './api';
import { usePreferencesStore } from '../stores/preferences';

const screens = new Set<string>(PRODUCT_SCREEN_ROUTES);
const idleMs = 30 * 60 * 1000;

export function productScreenPattern(segments: readonly string[]): string | null {
  const route = segments.filter((segment) => !segment.startsWith('('));
  if (route.at(-1) === 'index') route.pop();
  const pattern = '/' + route.join('/');
  return screens.has(pattern) ? pattern : null;
}

export function useProductAnalytics(ready: boolean, accountId?: string) {
  const enabled = usePreferencesStore((state) => state.shareUsageAnalytics);
  const segments = useSegments();
  const pathname = usePathname();
  const pattern = productScreenPattern(segments);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const backgroundAt = useRef<number | null>(null);
  const previous = useRef<{ accountId?: string; lastPath: string } | null>(null);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'background') backgroundAt.current = Date.now();
      if (state === 'background' || state === 'active') setForeground(state === 'active');
    });
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (!enabled) {
      previous.current = null;
      return;
    }
    if (!ready || !foreground || pattern === null) return;
    const newSession = !previous.current || previous.current.accountId !== accountId ||
      (backgroundAt.current !== null && Date.now() - backgroundAt.current >= idleMs);
    backgroundAt.current = null;
    if (newSession) {
      startProductAnalyticsSession();
      void trackProductEvent(apiClient, 'app_session_started', { screen: pattern });
    }
    if (newSession || previous.current?.lastPath !== pathname) {
      void trackProductEvent(apiClient, 'screen_viewed', { screen: pattern });
    }
    previous.current = { accountId, lastPath: pathname };
  }, [accountId, enabled, foreground, pathname, pattern, ready]);
}
