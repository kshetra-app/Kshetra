import { useEffect, lazy, Suspense } from 'react';
import { AppState } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TourHost } from '../components/ControlTour';
import { ShareCardProvider } from '../components/ShareCardPreview';
import * as SplashScreen from 'expo-splash-screen';
import { useAuthStore } from '../stores/auth';
import ErrorBoundary from '../components/ErrorBoundary';
import { useTheme } from '../lib/useTheme';
import { usePushNotifications } from '../lib/usePushNotifications';
import { useNetworkStore } from '../lib/networkStatus';
import OfflineBanner from '../components/OfflineBanner';
import { useContributorVerificationStore } from '../stores/contributorVerification';
import { CONTRIBUTOR_STATUS_REFRESH_MS, hydrateContributorKYC } from '../lib/contributorKycService';
import { bootstrapSupabase, refreshSupabaseDataOnForeground } from '../lib/supabaseBootstrap';
import { useProductAnalytics } from '../lib/useProductAnalytics';
import { useCaptureInitialLink } from '../lib/navigation';
import { startupProfiler } from '../lib/startupProfiler';
import '../i18n';

const KYCVerificationSheet = lazy(() => import('../components/KYCVerificationSheet'));

export const unstable_settings = { initialRouteName: '(tabs)' };

export default function RootLayout() {
  const initializeAuth = useAuthStore((s) => s.initialize);
  const userId = useAuthStore((s) => s.user?.id);
  const authReady = useAuthStore((s) => s.initialized);
  const { colors, isDark } = useTheme();
  usePushNotifications();
  useCaptureInitialLink();
  const startNetworkMonitoring = useNetworkStore((s) => s.startMonitoring);
  const showKYCSheet = useContributorVerificationStore((s) => s.showKYCSheet);
  useProductAnalytics(authReady, userId);

  useEffect(() => {
    let stopNetwork: (() => void) | undefined;
    const stopConnectivityRefresh = useNetworkStore.subscribe((state, previousState) => {
      const onlineNow = state.isConnected && state.isInternetReachable !== false;
      const wasOnline = previousState.isConnected && previousState.isInternetReachable !== false;
      if (onlineNow && !wasOnline) {
        void refreshSupabaseDataOnForeground();
      }
    });
    const appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        void refreshSupabaseDataOnForeground();
      }
    });
    try {
      stopNetwork = startNetworkMonitoring();
    } catch {}

    startupProfiler.mark('phase1_instant_start');
    // Phase 1: Initialize Auth and dismiss Splash Screen immediately
    initializeAuth()
      .catch(() => {})
      .finally(() => {
        startupProfiler.mark('auth_initialized');
        SplashScreen.hideAsync().catch(() => {});
        startupProfiler.mark('splash_hidden');

        // Phase 2: Deferred non-blocking background network bootstrap
        const runDeferredBootstrap = () => {
          startupProfiler.mark('phase2_deferred_start');
          bootstrapSupabase()
            .then(() => {
              startupProfiler.mark('time_to_interactive');
            })
            .catch((err) => {
              console.warn('[RootLayout] Supabase bootstrap warning:', err);
            });
        };

        if (typeof requestIdleCallback === 'function') {
          requestIdleCallback(runDeferredBootstrap);
        } else {
          setTimeout(runDeferredBootstrap, 50);
        }
      });

    return () => {
      stopConnectivityRefresh();
      appStateSubscription.remove();
      if (typeof stopNetwork === 'function') {
        try { stopNetwork(); } catch {}
      }
    };
  }, [initializeAuth, startNetworkMonitoring]);

  useEffect(() => {
    if (!authReady || !userId) return;
    const timer = setInterval(() => {
      const { isConnected, isInternetReachable } = useNetworkStore.getState();
      if (AppState.currentState === 'active' && isConnected && isInternetReachable !== false) {
        void hydrateContributorKYC(userId, { background: true });
      }
    }, CONTRIBUTOR_STATUS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [authReady, userId]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <TourHost><ShareCardProvider>
          <StatusBar style={colors.statusBar === 'light-content' ? 'light' : 'dark'} />
          <OfflineBanner />
          {showKYCSheet && (
            <Suspense fallback={null}>
              <KYCVerificationSheet key={userId} />
            </Suspense>
          )}
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'fade',
              contentStyle: { backgroundColor: colors.background },
              headerStyle: { backgroundColor: colors.surface },
              headerTintColor: colors.primary,
              headerTitleStyle: { color: colors.text, fontWeight: '700' },
              headerShadowVisible: false,
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="constituency/[id]"
              options={{
                headerShown: true,
                headerStyle: { backgroundColor: colors.surface },
                headerTintColor: colors.primary,
                headerShadowVisible: false,
                animation: 'slide_from_right',
              }}
            />
        <Stack.Screen
          name="auth/sign-in"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            animation: 'slide_from_bottom',
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="notifications"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="search"
          options={{
            headerShown: false,
            animation: 'fade',
          }}
        />
        <Stack.Screen
          name="ai-chat"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            animation: 'slide_from_bottom',
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="parliament/index"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="delimitation/index"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="delimitation/my-impact"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="delimitation/simulator"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="delimitation/state/[code]"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="candidate-xray/[id]"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="issue/[id]"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            headerShadowVisible: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="notification-settings"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="edit-profile"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="onboarding"
          options={{
            headerShown: false,
            animation: 'fade',
          }}
        />
        <Stack.Screen
          name="leadership-academy"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="legislator/[id]"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            headerShadowVisible: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="journalist/index"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="politician-portal/index"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="campaign-manager/index"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="civic-metrics/index"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="live-election/index"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="hierarchy/[id]"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="local-bodies/index"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            headerShadowVisible: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="representative/[id]"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            headerShadowVisible: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="representative/edit/[id]"
          options={{
            headerShown: true,
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.primary,
            headerShadowVisible: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="reader"
          options={{
            headerShown: false,
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen
          name="user/[userId]"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="moderation/index"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
      </Stack>
          </ShareCardProvider></TourHost>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
