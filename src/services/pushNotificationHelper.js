import AsyncStorage from '@react-native-async-storage/async-storage';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { API_ENDPOINTS, TOKEN_KEY, USER_KEY, apiRequest, getSessionEpoch } from '../config/api';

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

async function getActiveStoreId() {
    try {
        const [token, rawUser] = await Promise.all([
            AsyncStorage.getItem(TOKEN_KEY),
            AsyncStorage.getItem(USER_KEY),
        ]);
        if (!token || !rawUser) return 0;
        const parsed = JSON.parse(rawUser);
        return Number(parsed?.id || 0);
    } catch {
        return 0;
    }
}

function getLastSeenKey(storeId) {
    return `${LAST_SEEN_NOTIF_ID_KEY}_${Number(storeId || 0)}`;
}

export async function resetLastSeenNotificationId(storeId = 0) {
    remotePushRegistered = false;
    try {
        const keys = [LAST_SEEN_NOTIF_ID_KEY];
        if (Number(storeId) > 0) {
            keys.push(getLastSeenKey(storeId));
        }
        await AsyncStorage.multiRemove(keys);
        if (Platform.OS !== 'web') {
            await Notifications.dismissAllNotificationsAsync().catch(() => {});
        }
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
        const epochBefore = getSessionEpoch();
        const storeIdBefore = await getActiveStoreId();
        if (!storeIdBefore) {
            remotePushRegistered = false;
            return false;
        }

        const meta = await getDevicePushMetadata();
        if (getSessionEpoch() !== epochBefore) {
            return false;
        }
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
        const storeIdAfter = await getActiveStoreId();
        if (getSessionEpoch() !== epochBefore || storeIdAfter !== storeIdBefore) {
            remotePushRegistered = false;
            return false;
        }
        remotePushRegistered = true;
        return true;
    } catch (err) {
        remotePushRegistered = false;
        if (!err?.isStaleSession) {
            console.warn('Device push token sync skipped:', err?.message || err);
        }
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
        const epochBefore = getSessionEpoch();
        const storeIdBefore = await getActiveStoreId();
        if (!storeIdBefore) {
            return [];
        }

        const res = await apiRequest(`${API_ENDPOINTS.NOTIFICATION_LIST}?status=unread&page=1&per_page=10`, {
            method: 'GET',
            auth: true,
        });

        // Abort if user logged out or switched admin accounts while request was in flight
        const storeIdAfter = await getActiveStoreId();
        if (getSessionEpoch() !== epochBefore || !storeIdAfter || storeIdAfter !== storeIdBefore) {
            return [];
        }

        const list = Array.isArray(res?.data) ? res.data : [];
        const maxIdInList = list.reduce((max, item) => Math.max(max, Number(item?.id || 0)), 0);
        const scopedKey = getLastSeenKey(storeIdAfter);
        const storedRaw = await AsyncStorage.getItem(scopedKey);

        if (storedRaw === null) {
            await AsyncStorage.setItem(scopedKey, String(maxIdInList)).catch(() => {});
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
        await AsyncStorage.setItem(scopedKey, String(nextMaxId)).catch(() => {});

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
    const refId = Number(data.reference_id || 0);

    const complaintId = Number(data.complaint_id || (type === 'complaint' ? refId : 0));
    if (type === 'complaint' && complaintId > 0) {
        return {
            name: 'ComplaintDetails',
            params: { complaintId },
        };
    }

    const serviceId = Number(data.service_id || (type === 'service' ? refId : 0));
    if (type === 'service' && serviceId > 0) {
        return {
            name: 'ServiceDetails',
            params: { serviceId },
        };
    }

    const emiId = Number(data.emi_id || (type === 'emi' ? refId : 0));
    if (type === 'emi' && emiId > 0) {
        return {
            name: 'EmiDetails',
            params: { emiId },
        };
    }

    const orderId = Number(data.order_id || (type === 'order' ? refId : 0));
    if (type === 'order' && orderId > 0) {
        return {
            name: 'OrderDetails',
            params: { orderId },
        };
    }

    const amcId = Number(data.amc_id || (type === 'amc' ? refId : 0));
    if (type === 'amc' && amcId > 0) {
        return {
            name: 'AmcDetails',
            params: { amcId },
        };
    }

    if (type === 'plan' || data.action === 'buy_plan') {
        return { name: 'Plans' };
    }

    return { name: 'Notifications' };
}
