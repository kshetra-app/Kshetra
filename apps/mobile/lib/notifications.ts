import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PUSH_REGISTRATION_KEY = 'poligram-active-push-device';

export async function storedPushRegistration(): Promise<{ userId: string; token: string } | null> {
  try {
    const raw = await AsyncStorage.getItem(PUSH_REGISTRATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.userId === 'string' && typeof parsed?.token === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

export async function savePushRegistration(registration: { userId: string; token: string }) {
  await AsyncStorage.setItem(PUSH_REGISTRATION_KEY, JSON.stringify(registration));
}

export async function forgetPushRegistration() {
  await AsyncStorage.removeItem(PUSH_REGISTRATION_KEY);
}

/** Configure notification handler for foreground */
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch {
  // Notification handler setup may fail in Expo Go
}

export type AlertCategory =
  | 'election_results'
  | 'constituency_updates'
  | 'new_state_added'
  | 'app_updates'
  | 'civic_issue'
  | 'promise_update'
  | 'delimitation_alert'
  | 'analytics_insight'
  | 'community_activity';

/** Request notification permissions */
export async function requestPermissions(): Promise<boolean> {
  if (Platform.OS === 'android') {
    // Android 13 requires a channel before requesting notification permission.
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Poligram Alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#4F8EF7',
    });
  }
  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;

  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    return false;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('civic', {
      name: 'Civic Issues',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    await Notifications.setNotificationChannelAsync('promises', {
      name: 'Promise Tracker',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    await Notifications.setNotificationChannelAsync('delimitation', {
      name: 'Delimitation Updates',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#F59E0B',
    });
  }

  return true;
}

/** Get the Expo push token for remote notifications */
export async function getPushToken(): Promise<string | null> {
  try {
    const token = await Notifications.getExpoPushTokenAsync({
      projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId,
    });
    return token.data;
  } catch (error) {
    console.warn('[Notifications] Device could not register for remote alerts:', error instanceof Error ? error.message : 'native registration failed');
    return null;
  }
}

/** Schedule a local notification */
export async function scheduleLocalNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>,
  delaySeconds = 0,
) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data: data ?? {},
      sound: 'default',
    },
    trigger: delaySeconds > 0
      ? { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: delaySeconds, repeats: false }
      : null,
  });
}

/** Cancel all scheduled notifications */
export async function cancelAllNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
