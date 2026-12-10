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
const PRIMARY_ANDROID_CHANNEL_ID = 'filterbook_alerts';
const MANAGED_SCHEDULE_PREFIX = 'fb_sched_';
const EXPO_TOKEN_REGEX = /^(ExponentPushToken|ExpoPushToken)\[[^\s\[\]]+\]$/;
const ANDROID_IMPORTANCE_MAX = Notifications.AndroidImportance?.MAX ?? 7;
const REMOTE_PUSH_GRACE_MS = 4000;
const MAX_DEBUG_LOGS = 40;

let remotePushRegistered = false;
let checkingNotifications = false;
let syncingSchedule = false;
const alertListeners = new Set();
const deliveredRemoteNotifIds = new Set();
const scheduledFallbackNotifIds = new Set();
const pendingFallbackTimers = new Set();
const debugLogBuffer = [];

function maskPushToken(token) {
    const raw = String(token || '').trim();
    if (!raw) return '[empty]';
    const m = raw.match(/^(ExponentPushToken|ExpoPushToken)\[([^\]]+)\]$/);
    if (m) {
        const tail = m[2].length > 4 ? m[2].slice(-4) : '****';
        return `${m[1]}[***${tail}]`;
    }
    return `[invalid:${raw.slice(-4)}]`;
}

function logNotifFlow(stage, message, context = null, isError = false) {
    const entry = {
        ts: new Date().toISOString(),
        stage,
        message,
        context,
        isError: Boolean(isError),
    };
    debugLogBuffer.push(entry);
    if (debugLogBuffer.length > MAX_DEBUG_LOGS) {
        debugLogBuffer.shift();
    }

    const prefix = `[NOTIF_FLOW][${stage}] ${message}`;
    if (isError) {
        if (context !== null) console.warn(prefix, context);
        else console.warn(prefix);
    } else if (typeof __DEV__ !== 'undefined' && __DEV__) {
        if (context !== null) console.log(prefix, context);
        else console.log(prefix);
    }
}

export function getNotificationDebugLogs() {
    return [...debugLogBuffer];
}

export function isRemotePushRegistered() {
    return remotePushRegistered;
}

export function markRemoteNotificationDelivered(data) {
    const notifId = Number(
        typeof data === 'object' && data !== null ? data.notification_id || data.id || 0 : data || 0
    );
    if (notifId > 0) {
        deliveredRemoteNotifIds.add(notifId);
        logNotifFlow('REMOTE_DELIVERED', 'Recorded remote push delivery on device', {
            notificationId: notifId,
        });
    }
}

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
    if (Platform.OS === 'web') {
        logNotifFlow('CAPABILITY', 'Remote push disabled: web platform');
        return false;
    }
    if (!Device.isDevice) {
        logNotifFlow('CAPABILITY', 'Remote push disabled: running on emulator/simulator');
        return false;
    }
    // Expo Go on Android removed remote push notifications in SDK 53+
    if (Platform.OS === 'android' && isRunningInExpoGo()) {
        logNotifFlow('CAPABILITY', 'Remote push disabled: running inside Android Expo Go');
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
    pendingFallbackTimers.forEach((timerId) => clearTimeout(timerId));
    pendingFallbackTimers.clear();
    deliveredRemoteNotifIds.clear();
    scheduledFallbackNotifIds.clear();
    try {
        const keys = [LAST_SEEN_NOTIF_ID_KEY];
        if (Number(storeId) > 0) {
            keys.push(getLastSeenKey(storeId));
        }
        await AsyncStorage.multiRemove(keys);
        if (Platform.OS !== 'web') {
            await clearManagedScheduledNotifications().catch(() => {});
            await Notifications.dismissAllNotificationsAsync().catch(() => {});
        }
    } catch {
        // Ignore storage errors
    }
}

export async function clearManagedScheduledNotifications() {
    if (Platform.OS === 'web' || typeof Notifications.getAllScheduledNotificationsAsync !== 'function') {
        return 0;
    }
    try {
        const existing = await Notifications.getAllScheduledNotificationsAsync();
        if (!Array.isArray(existing) || existing.length === 0) return 0;
        let cleared = 0;
        for (const item of existing) {
            const id = String(item?.identifier || '');
            if (id.startsWith(MANAGED_SCHEDULE_PREFIX)) {
                await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
                cleared += 1;
            }
        }
        return cleared;
    } catch {
        return 0;
    }
}

export async function ensureAndroidChannel() {
    if (Platform.OS !== 'android') return;
    const channelConfig = {
        importance: ANDROID_IMPORTANCE_MAX,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility?.PUBLIC ?? 1,
        showBadge: true,
        enableLights: true,
        enableVibrate: true,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#0B5CAD',
        sound: 'default',
        bypassDnd: false,
    };
    try {
        await Notifications.setNotificationChannelAsync(PRIMARY_ANDROID_CHANNEL_ID, {
            ...channelConfig,
            name: 'FilterBook Reminders & Alerts',
        });
        await Notifications.setNotificationChannelAsync('default', {
            ...channelConfig,
            name: 'Default Notifications',
        });
    } catch {
        // Ignore channel setup errors on unsupported runtimes
    }
}

export async function syncScheduledLocalNotifications(preloadedSchedule = null) {
    if (Platform.OS === 'web' || syncingSchedule) return 0;
    syncingSchedule = true;

    try {
        const epochBefore = getSessionEpoch();
        const storeIdBefore = await getActiveStoreId();
        if (!storeIdBefore) return 0;

        const granted = await ensureNotificationPermissionsAndChannel({ promptIfMissing: false });
        if (!granted) return 0;

        let schedulePayload = preloadedSchedule;
        if (!schedulePayload || !Array.isArray(schedulePayload.items)) {
            const res = await apiRequest(API_ENDPOINTS.NOTIFICATION_SCHEDULE, {
                method: 'GET',
                auth: true,
            });
            schedulePayload = res?.data || null;
        }

        const storeIdAfter = await getActiveStoreId();
        if (getSessionEpoch() !== epochBefore || !storeIdAfter || storeIdAfter !== storeIdBefore) {
            return 0;
        }

        await clearManagedScheduledNotifications();

        const items = Array.isArray(schedulePayload?.items) ? schedulePayload.items : [];
        if (items.length === 0) return 0;

        const serverTs = Number(schedulePayload?.server_ts || 0);
        const clockOffsetMs = serverTs > 0 ? (serverTs * 1000) - Date.now() : 0;
        const dateTriggerType = Notifications.SchedulableTriggerInputTypes?.DATE ?? 'date';
        const maxPriority = Notifications.AndroidNotificationPriority?.MAX ?? 'max';

        let scheduled = 0;
        for (const item of items) {
            const rawKey = String(item?.key || scheduled).replace(/[^a-zA-Z0-9_-]/g, '_');
            const fireAtMs = Number(item?.fire_at_ms || 0) - clockOffsetMs;
            if (!Number.isFinite(fireAtMs) || fireAtMs <= Date.now() + 2000) {
                continue;
            }
            try {
                await Notifications.scheduleNotificationAsync({
                    identifier: `${MANAGED_SCHEDULE_PREFIX}${storeIdAfter}_${rawKey}`,
                    content: {
                        title: item.title || 'FilterBook Reminder',
                        body: item.message || '',
                        sound: 'default',
                        priority: maxPriority,
                        data: {
                            ...(item.data && typeof item.data === 'object' ? item.data : {}),
                            scheduled_local: true,
                            schedule_key: rawKey,
                        },
                    },
                    trigger: {
                        type: dateTriggerType,
                        date: new Date(fireAtMs),
                        ...(Platform.OS === 'android'
                            ? { channelId: PRIMARY_ANDROID_CHANNEL_ID, delivery: 'bestEffort' }
                            : {}),
                    },
                });
                scheduled += 1;
            } catch (err) {
                logNotifFlow('LOCAL_SCHED_SYNC_ERR', 'Failed to schedule closed-app alarm', {
                    key: rawKey,
                    error: err?.message || String(err),
                }, true);
            }
        }

        logNotifFlow('LOCAL_SCHED_SYNC_OK', 'Synced closed-app notification alarms on device', {
            storeId: storeIdAfter,
            scheduled,
        });
        return scheduled;
    } catch (err) {
        if (!err?.isStaleSession) {
            logNotifFlow('LOCAL_SCHED_ERR', 'syncScheduledLocalNotifications failed', {
                error: err?.message || String(err),
            }, true);
        }
        return 0;
    } finally {
        syncingSchedule = false;
    }
}

export async function ensureNotificationPermissionsAndChannel({ promptIfMissing = true } = {}) {
    if (Platform.OS === 'web') return false;
    try {
        await ensureAndroidChannel();
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;
        if (existingStatus !== 'granted' && promptIfMissing) {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }
        logNotifFlow('PERMISSION', 'Notification permission checked', {
            os: Platform.OS,
            existingStatus,
            finalStatus,
            promptIfMissing,
            granted: finalStatus === 'granted',
        }, finalStatus !== 'granted');
        return finalStatus === 'granted';
    } catch (err) {
        logNotifFlow('PERMISSION_ERR', 'Permission/channel setup failed', { error: err?.message || String(err) }, true);
        return false;
    }
}

export async function getDevicePushMetadata({ requestPermission = true } = {}) {
    const device_id = await getOrCreateDeviceId();
    const device_type = Platform.OS === 'ios' ? 'ios' : 'android';
    const device_name = Device.modelName || Device.deviceName || Platform.OS;
    const app_version = Constants?.expoConfig?.version || '1.0.0';
    let native_fcm_token = '';
    let native_token_error = '';
    let expo_token_error = '';

    if (!canUseRemotePush()) {
        return {
            fcm_token: '',
            native_fcm_token: '',
            native_token_error: 'Remote push disabled on this runtime',
            expo_token_error: 'Remote push disabled on this runtime',
            device_id,
            device_type,
            device_name,
            app_version,
        };
    }

    try {
        const granted = await ensureNotificationPermissionsAndChannel({ promptIfMissing: requestPermission });
        if (!granted) {
            return {
                fcm_token: '',
                native_fcm_token: '',
                native_token_error: 'Notification permission not granted',
                expo_token_error: 'Notification permission not granted',
                device_id,
                device_type,
                device_name,
                app_version,
            };
        }

        const projectId =
            Constants?.expoConfig?.extra?.eas?.projectId ||
            Constants?.easConfig?.projectId;

        if (typeof Notifications.getDevicePushTokenAsync === 'function') {
            try {
                const nativeTokenRes = await Notifications.getDevicePushTokenAsync();
                native_fcm_token = String(nativeTokenRes?.data || '').trim();
                logNotifFlow('NATIVE_TOKEN', 'Native device push token inspected', {
                    type: nativeTokenRes?.type || Platform.OS,
                    hasToken: Boolean(native_fcm_token),
                    tail: native_fcm_token ? native_fcm_token.slice(-6) : null,
                }, !native_fcm_token);
            } catch (nativeErr) {
                native_token_error = nativeErr?.message || String(nativeErr);
                logNotifFlow('NATIVE_TOKEN_ERR', 'Native FCM/APNs token lookup failed (check google-services.json / Firebase init)', {
                    error: native_token_error,
                }, true);
            }
        }

        logNotifFlow('EXPO_TOKEN_REQ', 'Requesting Expo push token', {
            projectId: projectId || null,
            deviceId: device_id,
            deviceName: device_name,
        });

        const tokenRes = projectId
            ? await Notifications.getExpoPushTokenAsync({ projectId })
            : await Notifications.getExpoPushTokenAsync();

        const token = String(tokenRes?.data || '').trim();
        if (isValidExpoToken(token)) {
            await AsyncStorage.setItem(PUSH_TOKEN_KEY, token).catch(() => {});
            logNotifFlow('EXPO_TOKEN_OK', 'Obtained valid Expo push token', {
                token: maskPushToken(token),
                projectId: projectId || null,
            });
            return {
                fcm_token: token,
                native_fcm_token,
                native_token_error,
                expo_token_error: '',
                device_id,
                device_type,
                device_name,
                app_version,
            };
        }
        expo_token_error = 'Invalid or empty Expo push token';
        logNotifFlow('EXPO_TOKEN_INVALID', 'getExpoPushTokenAsync returned invalid/empty token', {
            token: maskPushToken(token),
        }, true);
    } catch (err) {
        expo_token_error = err?.message || String(err);
        logNotifFlow('EXPO_TOKEN_ERR', 'Expo push token lookup failed', {
            error: expo_token_error,
        }, true);
    }

    return {
        fcm_token: '',
        native_fcm_token,
        native_token_error,
        expo_token_error,
        device_id,
        device_type,
        device_name,
        app_version,
    };
}

export async function registerDevicePushToken(explicitToken = '', { requestPermission = true } = {}) {
    try {
        const epochBefore = getSessionEpoch();
        const storeIdBefore = await getActiveStoreId();
        if (!storeIdBefore) {
            remotePushRegistered = false;
            return false;
        }

        const meta = await getDevicePushMetadata({ requestPermission });
        if (getSessionEpoch() !== epochBefore) {
            return false;
        }
        const token = isValidExpoToken(explicitToken) ? explicitToken.trim() : meta.fcm_token;
        const hasValidExpo = isValidExpoToken(token);
        const hasNativeFcm = Boolean(meta.native_fcm_token);

        if (!hasValidExpo && !hasNativeFcm) {
            remotePushRegistered = false;
            logNotifFlow('REGISTER_SKIP', 'No valid Expo or native FCM token to register with backend', {
                storeId: storeIdBefore,
                deviceId: meta.device_id,
                token: maskPushToken(token),
            }, true);
            return false;
        }

        if (hasValidExpo) {
            await AsyncStorage.setItem(PUSH_TOKEN_KEY, token).catch(() => {});
        }

        logNotifFlow('REGISTER_API', 'Sending device token to /save_device_token', {
            storeId: storeIdBefore,
            deviceId: meta.device_id,
            token: maskPushToken(token),
            hasNativeFcm,
        });

        await apiRequest(API_ENDPOINTS.SAVE_DEVICE_TOKEN, {
            method: 'POST',
            body: {
                device_id: meta.device_id,
                ...(hasValidExpo ? { fcm_token: token } : {}),
                ...(hasNativeFcm ? { native_fcm_token: meta.native_fcm_token } : {}),
                device_type: meta.device_type,
                device_name: meta.device_name,
                app_version: meta.app_version,
            },
            auth: true,
        });
        const storeIdAfter = await getActiveStoreId();
        if (getSessionEpoch() !== epochBefore || storeIdAfter !== storeIdBefore) {
            remotePushRegistered = false;
            logNotifFlow('REGISTER_STALE', 'Session changed during token registration', {
                storeIdBefore,
                storeIdAfter,
            });
            return false;
        }
        remotePushRegistered = true;
        logNotifFlow('REGISTER_OK', 'Device push token saved on backend', {
            storeId: storeIdAfter,
            token: maskPushToken(token),
        });
        return true;
    } catch (err) {
        remotePushRegistered = false;
        if (!err?.isStaleSession) {
            logNotifFlow('REGISTER_ERR', 'Device push token sync failed', {
                status: err?.status || null,
                error: err?.message || String(err),
            }, true);
        }
        return false;
    }
}

/**
 * Runs a full live push check: local permission, native FCM token, Expo token,
 * backend token registration, test push send, and Expo receipt verification.
 */
export async function runPushDiagnosticsAndSelfTest() {
    const lines = [];
    let hasBlockingIssue = false;

    const granted = await ensureNotificationPermissionsAndChannel({ promptIfMissing: true });
    lines.push(`1. Notification Permission: ${granted ? 'Granted' : 'Denied'}`);
    if (!granted) hasBlockingIssue = true;

    const remoteSupported = canUseRemotePush();
    lines.push(`2. Remote Push Supported: ${remoteSupported ? 'Yes (Built Device)' : 'No (Web/Emulator/Expo Go)'}`);
    if (!remoteSupported) hasBlockingIssue = true;

    const meta = await getDevicePushMetadata({ requestPermission: false });
    lines.push(
        meta.native_fcm_token
            ? `3. Firebase Native FCM Token: OK (...${meta.native_fcm_token.slice(-6)})`
            : `3. Firebase Native FCM Token: FAILED (${meta.native_token_error || 'missing'})`
    );
    if (!meta.native_fcm_token) hasBlockingIssue = true;

    lines.push(
        isValidExpoToken(meta.fcm_token)
            ? `4. Expo Push Token: OK (${maskPushToken(meta.fcm_token)})`
            : `4. Expo Push Token: FAILED (${meta.expo_token_error || 'missing'})`
    );
    if (!isValidExpoToken(meta.fcm_token)) hasBlockingIssue = true;

    let saveOk = false;
    let saveError = '';
    if (isValidExpoToken(meta.fcm_token) || meta.native_fcm_token) {
        try {
            await apiRequest(API_ENDPOINTS.SAVE_DEVICE_TOKEN, {
                method: 'POST',
                body: {
                    device_id: meta.device_id,
                    ...(isValidExpoToken(meta.fcm_token) ? { fcm_token: meta.fcm_token } : {}),
                    ...(meta.native_fcm_token ? { native_fcm_token: meta.native_fcm_token } : {}),
                    device_type: meta.device_type,
                    device_name: meta.device_name,
                    app_version: meta.app_version,
                },
                auth: true,
            });
            remotePushRegistered = true;
            saveOk = true;
        } catch (err) {
            saveError = err?.message || String(err);
        }
    }
    lines.push(saveOk ? '5. Server Token Sync: Saved' : `5. Server Token Sync: Failed (${saveError || 'no token'})`);
    if (!saveOk) hasBlockingIssue = true;

    let testMsg = 'Not run';
    let directFcmLine = 'Direct FCM v1: Not checked';
    if (saveOk) {
        try {
            const testRes = await apiRequest(API_ENDPOINTS.TEST_NOTIFICATION, { method: 'POST', auth: true });
            const sentCount = Number(testRes?.response?.sent_count ?? 0);
            const directFcm = testRes?.response?.direct_fcm;
            testMsg = testRes?.status ? `Sent (tickets ok: ${sentCount})` : (testRes?.message || 'Failed');
            if (directFcm && typeof directFcm === 'object') {
                if (directFcm.firebase_configured === false) {
                    hasBlockingIssue = true;
                    directFcmLine = 'Direct FCM v1: MISSING firebase-service-account.json on server';
                } else {
                    const directSent = Number(directFcm.sent_count ?? 0);
                    const directErr = Array.isArray(directFcm.errors) && directFcm.errors[0] ? directFcm.errors[0] : '';
                    if (directSent > 0) {
                        directFcmLine = `Direct FCM v1: OK (${directSent} sent)`;
                    } else {
                        hasBlockingIssue = true;
                        directFcmLine = `Direct FCM v1: Failed (${directErr || `tokens=${Number(directFcm.token_count ?? 0)}`})`;
                    }
                }
            }
        } catch (err) {
            testMsg = `Failed (${err?.message || 'error'})`;
            hasBlockingIssue = true;
        }

        // Wait briefly for Expo to process FCM delivery receipt
        await new Promise((r) => setTimeout(r, 2500));
        try {
            const diagRes = await apiRequest(API_ENDPOINTS.NOTIFICATION_DIAGNOSTICS, { method: 'GET', auth: true });
            const diagData = diagRes?.data || {};
            const devicesCount = Array.isArray(diagData.devices) ? diagData.devices.length : 0;
            const fbConfigured = diagData.firebase_service_account_configured === true;
            const nativeCount = Number(diagData.native_fcm_tokens_count ?? 0);
            const serverTime = diagData.server_time ? `${diagData.server_time} (${diagData.server_timezone || 'IST'})` : 'unknown';

            lines.push(`6. Test Push Ticket: ${testMsg} | Devices: ${devicesCount}`);
            lines.push(`7. Server Firebase Key: ${fbConfigured ? 'Configured' : 'MISSING on server'} | Native Tokens: ${nativeCount}`);
            lines.push(`8. ${directFcmLine}`);
            lines.push(`9. Server Time: ${serverTime}`);
            if (!fbConfigured || nativeCount === 0) {
                hasBlockingIssue = true;
            }

            const rcMap = diagData?.fcm_receipts?.response?.data;
            if (rcMap && typeof rcMap === 'object') {
                const entries = Object.values(rcMap);
                const firstErr = entries.find((item) => item?.status === 'error');
                if (firstErr) {
                    const errCode = firstErr?.details?.error || firstErr?.message || 'Error';
                    lines.push(`10. Expo Receipt: ERROR (${errCode})`);
                } else if (entries.length > 0) {
                    lines.push('10. Expo Receipt: Delivered OK to Firebase');
                }
            } else {
                lines.push('10. Expo Receipt: Pending');
            }
        } catch (diagErr) {
            lines.push(`6. Test Push Ticket: ${testMsg}`);
            lines.push(`7. ${directFcmLine}`);
            lines.push(`8. Diagnostics Endpoint: Unavailable (${diagErr?.message || 'upload latest Auth.php'})`);
        }
    }

    return {
        ok: !hasBlockingIssue,
        summary: lines.join('\n'),
    };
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
        ...(type === 'customer' && refId > 0 ? { customer_id: refId } : {}),
        ...(type === 'product' && refId > 0 ? { product_id: refId } : {}),
        ...(type === 'plan' ? { action: 'buy_plan', ...(refId > 0 ? { subscription_id: refId } : {}) } : {}),
    };
}

async function collectPresentedRemoteNotificationIds() {
    if (Platform.OS === 'web' || typeof Notifications.getPresentedNotificationsAsync !== 'function') {
        return;
    }
    try {
        const presented = await Notifications.getPresentedNotificationsAsync();
        if (!Array.isArray(presented)) return;
        for (const notif of presented) {
            const data = notif?.request?.content?.data;
            const notifId = Number(data?.notification_id || 0);
            if (notifId > 0) {
                deliveredRemoteNotifIds.add(notifId);
            }
        }
    } catch {
        // Ignore unsupported runtime errors
    }
}

async function scheduleLocalNotificationsForItems(items, sourceStage = 'POLL_LOCAL_FALLBACK', isFallbackWarning = false) {
    const candidates = (Array.isArray(items) ? items : []).filter((item) => {
        const id = Number(item?.id || 0);
        if (id > 0 && (deliveredRemoteNotifIds.has(id) || scheduledFallbackNotifIds.has(id))) {
            return false;
        }
        return true;
    });

    if (candidates.length === 0) {
        return 0;
    }

    const granted = await ensureNotificationPermissionsAndChannel({ promptIfMissing: false });
    logNotifFlow(sourceStage, 'Scheduling local notifications', {
        count: candidates.length,
        ids: candidates.map((i) => i.id),
        granted,
        remotePushRegistered,
    }, isFallbackWarning || !granted);

    if (!granted) {
        return 0;
    }

    let scheduledCount = 0;
    for (const item of candidates) {
        const id = Number(item?.id || 0);
        if (id > 0) {
            scheduledFallbackNotifIds.add(id);
        }
        try {
            await Notifications.scheduleNotificationAsync({
                content: {
                    title: item.title || 'New Notification',
                    body: item.message || '',
                    sound: 'default',
                    priority: Notifications.AndroidNotificationPriority?.MAX ?? 'max',
                    data: buildPushDataFromNotification(item),
                },
                trigger: Platform.OS === 'android' ? { channelId: PRIMARY_ANDROID_CHANNEL_ID } : null,
            });
            scheduledCount += 1;
        } catch (err) {
            if (id > 0) {
                scheduledFallbackNotifIds.delete(id);
            }
            logNotifFlow('LOCAL_SCHEDULE_ERR', 'scheduleNotificationAsync failed', {
                id,
                error: err?.message || String(err),
            }, true);
        }
    }

    return scheduledCount;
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

        if (notifyIfNew) {
            await collectPresentedRemoteNotificationIds();

            if (!remotePushRegistered) {
                await scheduleLocalNotificationsForItems(newItems, 'POLL_LOCAL_FALLBACK', false);
            } else {
                const pendingItems = newItems.filter((item) => {
                    const id = Number(item?.id || 0);
                    return !(id > 0 && (deliveredRemoteNotifIds.has(id) || scheduledFallbackNotifIds.has(id)));
                });

                logNotifFlow('POLL_NEW_ITEMS', 'New unread notifications detected via poll (remote push active)', {
                    count: newItems.length,
                    pendingRemoteCount: pendingItems.length,
                    ids: newItems.map((i) => i.id),
                });

                if (pendingItems.length > 0) {
                    const timerId = setTimeout(async () => {
                        pendingFallbackTimers.delete(timerId);
                        try {
                            const activeAfterWait = await getActiveStoreId();
                            if (getSessionEpoch() !== epochBefore || activeAfterWait !== storeIdAfter) {
                                return;
                            }
                            await collectPresentedRemoteNotificationIds();
                            await scheduleLocalNotificationsForItems(
                                pendingItems,
                                'REMOTE_TIMEOUT_LOCAL_FALLBACK',
                                true
                            );
                        } catch {
                            // Never throw from fallback timer
                        }
                    }, REMOTE_PUSH_GRACE_MS);
                    pendingFallbackTimers.add(timerId);
                }
            }
        }

        notifyNewNotificationListeners(newItems);
        return newItems;
    } catch (err) {
        logNotifFlow('POLL_ERR', 'checkForNewNotifications failed', { error: err?.message || String(err) }, true);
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

    const customerId = Number(data.customer_id || (type === 'customer' ? refId : 0));
    if (type === 'customer' && customerId > 0) {
        return {
            name: 'CustomerDetails',
            params: { customerId },
        };
    }

    const productId = Number(data.product_id || (type === 'product' ? refId : 0));
    if (type === 'product' && productId > 0) {
        return {
            name: 'ProductDetails',
            params: { productId },
        };
    }

    if (type === 'plan' || data.action === 'buy_plan') {
        return { name: 'Plans' };
    }

    return { name: 'Notifications' };
}
