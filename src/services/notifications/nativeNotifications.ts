// src/services/notifications/nativeNotifications.ts
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import type { PendingNotificationOpen, PushPermissionState } from '../../store/notifications.store';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

function normalizePermissionStatus(status: Notifications.PermissionStatus | undefined): PushPermissionState {
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  if (status === 'undetermined') return 'undetermined';
  return 'unknown';
}

function pickNotificationData(payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== 'object') return {};
  return payload as Record<string, unknown>;
}

function parsePendingOpenFromData(data: Record<string, unknown>, source: PendingNotificationOpen['source']): PendingNotificationOpen | null {
  const itineraryId = data.itineraryId ? String(data.itineraryId) : null;
  const notificationId = data.notifId ? String(data.notifId) : data.notificationId ? String(data.notificationId) : null;
  const whenMs = data.whenMs ? Number(data.whenMs) : null;

  if (!itineraryId && !notificationId) return null;

  return {
    itineraryId,
    notificationId,
    whenMs: Number.isFinite(Number(whenMs)) ? Number(whenMs) : null,
    source,
  };
}

export async function configureNativeNotificationChannel() {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync('default', {
    name: 'Travel reminders',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 200, 250],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

export async function getCurrentPushPermissionStatus(): Promise<PushPermissionState> {
  try {
    const permission = await Notifications.getPermissionsAsync();
    return normalizePermissionStatus(permission.status);
  } catch {
    return 'unknown';
  }
}

export async function requestNativePushPermissionAndToken(): Promise<
  | { ok: true; permissionStatus: PushPermissionState; token: string; tokenPlatform: string }
  | { ok: false; permissionStatus: PushPermissionState; reason: string; message: string }
> {
  if (!Device.isDevice) {
    return {
      ok: false,
      permissionStatus: 'unsupported',
      reason: 'physical-device-required',
      message: 'Push token registration requires a physical device.',
    };
  }

  await configureNativeNotificationChannel();

  const existing = await Notifications.getPermissionsAsync();
  let permissionStatus = normalizePermissionStatus(existing.status);

  if (permissionStatus !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync();
    permissionStatus = normalizePermissionStatus(requested.status);
  }

  if (permissionStatus !== 'granted') {
    return {
      ok: false,
      permissionStatus,
      reason: permissionStatus === 'denied' ? 'permission-denied' : 'permission-not-granted',
      message:
        permissionStatus === 'denied'
          ? 'Notifications are blocked for this app.'
          : 'Notifications permission was not granted.',
    };
  }

  try {
    const token = await Notifications.getDevicePushTokenAsync();
    const value = String(token?.data || '').trim();

    if (!value) {
      return {
        ok: false,
        permissionStatus,
        reason: 'missing-token',
        message: 'The device did not return a push token.',
      };
    }

    return {
      ok: true,
      permissionStatus,
      token: value,
      tokenPlatform: token?.type || Platform.OS,
    };
  } catch (error) {
    return {
      ok: false,
      permissionStatus,
      reason: 'token-fetch-failed',
      message: error instanceof Error ? error.message : 'Unable to fetch the device push token.',
    };
  }
}

export async function getInitialNotificationOpen(): Promise<PendingNotificationOpen | null> {
  const response = await Notifications.getLastNotificationResponseAsync();
  const data = pickNotificationData(response?.notification?.request?.content?.data);
  return parsePendingOpenFromData(data, 'initial');
}

export function subscribeToNotificationOpens(
  onOpen: (target: PendingNotificationOpen) => void,
  onForeground?: (target: PendingNotificationOpen) => void,
) {
  const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = pickNotificationData(response?.notification?.request?.content?.data);
    const parsed = parsePendingOpenFromData(data, 'tap');
    if (parsed) onOpen(parsed);
  });

  const foregroundSub = Notifications.addNotificationReceivedListener((event) => {
    const data = pickNotificationData(event?.request?.content?.data);
    const parsed = parsePendingOpenFromData(data, 'foreground');
    if (parsed && onForeground) onForeground(parsed);
  });

  return () => {
    responseSub.remove();
    foregroundSub.remove();
  };
}