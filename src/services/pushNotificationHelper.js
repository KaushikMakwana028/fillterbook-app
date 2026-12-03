import AsyncStorage from '@react-native-async-storage/async-storage';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { API_ENDPOINTS, apiRequest } from '../config/api';

const DEVICE_ID_KEY = '@filterbook_device_id';
const PUSH_TOKEN_KEY = '@filterbook_expo_push_token';
const LAST_SEEN_NOTIF_ID_KEY = '@filterbook_last_seen_notif_id';
const EXPO_TOKEN_REGEX = /^(ExponentPushToken|ExpoPushToken)\[[^\s\[\]]+\]$/;
const ANDROID_IMPORTANCE_MAX = 7; // Notifications.AndroidImportance.MAX

let remotePushRegistered = false;
let checkingNotifications = false;
const alertListeners = new Set();

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
    }),
});

export function isValidExpoToken(token) {
    return EXPO_TOKEN_REGEX.test(String(token || '').trim());
}

export function canUseRemotePush() {
    if (Platform.OS === 'web' || !Device.isDevice) {
        return false;
    }
    // Expo Go on Android removed remote push notifications in SDK 53+
    if (Platform.OS === 'android' && isRunningInExpoGo()) {
        return false;
    }
    return true;
}

export function subscribeToNewNotificationAlerts(listener) {
    if (typeof listener !== 'function') return () => {};
    alertListeners.add(listener);
    return () => {
        alertListeners.delete(listener);
    };
}

function notifyNewNotificationListeners(items) {
    alertListeners.forEach((listener) => {
        try {
            listener(items);
        } catch {
            // Ignore listener errors
        }
    });
}

export async function getOrCreateDeviceId() {
    try {
        const existing = await AsyncStorage.getItem(DEVICE_ID_KEY);
        if (existing && existing.trim()) {
            return existing.trim();
        }
        const generated = `${Platform.OS}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
        await AsyncStorage.setItem(DEVICE_ID_KEY, generated);
        return generated;
    } catch {
        return `${Platform.OS}_fallback_device`;
    }
}

export async function getCachedPushToken() {
    try {
        const cached = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
        return isValidExpoToken(cached) ? cached.trim() : '';
    } catch {
        return '';
    }
}

export async function resetLastSeenNotificationId() {
    remotePushRegistered = false;
    try {
        await AsyncStorage.removeItem(LAST_SEEN_NOTIF_ID_KEY);
    } catch {
        // Ignore storage errors
    }
}

async function ensureAndroidChannel() {
    if (Platform.OS !== 'android') return;
    try {
        await Notifications.setNotificationChannelAsync('default', {
            name: 'Default Notifications',
            importance: ANDROID_IMPORTANCE_MAX,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#0B5CAD',
            sound: 'default',
        });
    } catch {
        // Ignore channel setup errors on unsupported runtimes
    }
}

export async function ensureNotificationPermissionsAndChannel() {
    if (Platform.OS === 'web') return false;
    try {
        await ensureAndroidChannel();
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;
        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }
        return finalStatus === 'granted';
    } catch {
        return false;
    }
}

export async function getDevicePushMetadata() {
    const device_id = await getOrCreateDeviceId();
    const device_type = Platform.OS === 'ios' ? 'ios' : 'android';
    const device_name = Device.modelName || Device.deviceName || Platform.OS;
    const app_version = Constants?.expoConfig?.version || '1.0.0';

    if (!canUseRemotePush()) {
        return {
            fcm_token: '',
            device_id,
            device_type,
            device_name,
            app_version,
        };
    }

    try {
        const granted = await ensureNotificationPermissionsAndChannel();
        if (!granted) {
            return {
                fcm_token: '',
                device_id,
                device_type,
                device_name,
                app_version,
            };
        }

        const projectId =
            Constants?.expoConfig?.extra?.eas?.projectId ||
            Constants?.easConfig?.projectId;

        const tokenRes = projectId
            ? await Notifications.getExpoPushTokenAsync({ projectId })
            : await Notifications.getExpoPushTokenAsync();

        const token = String(tokenRes?.data || '').trim();
        if (isValidExpoToken(token)) {
            await AsyncStorage.setItem(PUSH_TOKEN_KEY, token).catch(() => {});
            return {
                fcm_token: token,
                device_id,
                device_type,
                device_name,
                app_version,
            };
        }
    } catch (err) {
        console.warn('Expo push token lookup skipped:', err?.message || err);
    }

    return {
        fcm_token: '',
        device_id,
        device_type,
        device_name,
        app_version,
    };
}

export async function registerDevicePushToken(explicitToken = '') {
    try {
        const meta = await getDevicePushMetadata();
        const token = isValidExpoToken(explicitToken) ? explicitToken.trim() : meta.fcm_token;

        if (!isValidExpoToken(token)) {
            remotePushRegistered = false;
            return false;
        }

        await AsyncStorage.setItem(PUSH_TOKEN_KEY, token).catch(() => {});

        await apiRequest(API_ENDPOINTS.SAVE_DEVICE_TOKEN, {
            method: 'POST',
            body: {
                device_id: meta.device_id,
                fcm_token: token,
                device_type: meta.device_type,
                device_name: meta.device_name,
                app_version: meta.app_version,
            },
            auth: true,
        });
        remotePushRegistered = true;
        return true;
    } catch (err) {
        remotePushRegistered = false;
        console.warn('Device push token sync skipped:', err?.message || err);
        return false;
    }
}

export function buildPushDataFromNotification(n) {
    const id = Number(n?.id || 0);
    const refId = Number(n?.reference_id || 0);
    const type = String(n?.type || '').trim().toLowerCase();

    return {
        type,
        notification_id: id,
        ...(type === 'complaint' && refId > 0 ? { complaint_id: refId } : {}),
        ...(type === 'service' && refId > 0 ? { service_id: refId } : {}),
        ...(type === 'emi' && refId > 0 ? { emi_id: refId } : {}),
        ...(type === 'order' && refId > 0 ? { order_id: refId } : {}),
        ...(type === 'amc' && refId > 0 ? { amc_id: refId } : {}),
    };
}

export async function checkForNewNotifications({ notifyIfNew = true } = {}) {
    if (checkingNotifications) return [];
    checkingNotifications = true;

    try {
        const res = await apiRequest(`${API_ENDPOINTS.NOTIFICATION_LIST}?status=unread&page=1&per_page=10`, {
            method: 'GET',
            auth: true,
        });

        const list = Array.isArray(res?.data) ? res.data : [];
        const maxIdInList = list.reduce((max, item) => Math.max(max, Number(item?.id || 0)), 0);
        const storedRaw = await AsyncStorage.getItem(LAST_SEEN_NOTIF_ID_KEY);

        if (storedRaw === null) {
            await AsyncStorage.setItem(LAST_SEEN_NOTIF_ID_KEY, String(maxIdInList)).catch(() => {});
            return [];
        }

        const lastSeenId = Number(storedRaw || 0);
        const newItems = list
            .filter((item) => Number(item?.is_read) === 0 && Number(item?.id || 0) > lastSeenId)
            .sort((a, b) => Number(a.id) - Number(b.id));

        if (newItems.length === 0) {
            return [];
        }

        const nextMaxId = Math.max(lastSeenId, ...newItems.map((item) => Number(item?.id || 0)));
        await AsyncStorage.setItem(LAST_SEEN_NOTIF_ID_KEY, String(nextMaxId)).catch(() => {});

        if (notifyIfNew && !remotePushRegistered) {
            const granted = await ensureNotificationPermissionsAndChannel();
            if (granted) {
                for (const item of newItems) {
                    await Notifications.scheduleNotificationAsync({
                        content: {
                            title: item.title || 'New Notification',
                            body: item.message || '',
                            sound: 'default',
                            data: buildPushDataFromNotification(item),
                        },
                        trigger: null,
                    }).catch(() => {});
                }
            }
        }

        notifyNewNotificationListeners(newItems);
        return newItems;
    } catch {
        return [];
    } finally {
        checkingNotifications = false;
    }
}

export function resolveRouteFromPushData(data) {
    if (!data || typeof data !== 'object') {
        return { name: 'Notifications' };
    }

    const type = String(data.type || '').trim().toLowerCase();

    if (type === 'complaint' && Number(data.complaint_id) > 0) {
        return {
            name: 'ComplaintDetails',
            params: { complaintId: Number(data.complaint_id) },
        };
    }
    if (type === 'service' && Number(data.service_id) > 0) {
        return {
            name: 'ServiceDetails',
            params: { serviceId: Number(data.service_id) },
        };
    }
    if (type === 'emi' && Number(data.emi_id) > 0) {
        return {
            name: 'EmiDetails',
            params: { emiId: Number(data.emi_id) },
        };
    }
    if (type === 'order' && Number(data.order_id) > 0) {
        return {
            name: 'OrderDetails',
            params: { orderId: Number(data.order_id) },
        };
    }
    if (type === 'amc' && Number(data.amc_id) > 0) {
        return {
            name: 'AmcDetails',
            params: { amcId: Number(data.amc_id) },
        };
    }

    return { name: 'Notifications' };
}
