import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_ENDPOINTS, TOKEN_KEY, USER_KEY, apiRequest, bumpSessionEpoch } from '../config/api';
import {
    getCachedPushToken,
    getDevicePushMetadata,
    getOrCreateDeviceId,
    resetLastSeenNotificationId,
} from './pushNotificationHelper';

export async function getStoredToken() {
    try {
        return await AsyncStorage.getItem(TOKEN_KEY);
    } catch {
        return null;
    }
}

export async function getStoredUser() {
    try {
        const raw = await AsyncStorage.getItem(USER_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

export async function saveAuthSession(token, user) {
    bumpSessionEpoch();
    try {
        if (token) {
            await AsyncStorage.setItem(TOKEN_KEY, token);
        }
        if (user) {
            await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
        }
    } catch {
        // Ignore storage errors silently
    }
}

export async function saveStoredUser(user) {
    try {
        if (user) {
            await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
        }
    } catch {
        // Ignore storage errors silently
    }
}

export async function clearAuthSession() {
    bumpSessionEpoch();
    try {
        const user = await getStoredUser();
        await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);
        await resetLastSeenNotificationId(user?.id);
    } catch {
        // Ignore storage errors silently
    }
}

async function buildAuthPushFields() {
    const pushMeta = await getDevicePushMetadata({ requestPermission: false });
    return {
        ...(pushMeta.fcm_token ? { fcm_token: pushMeta.fcm_token } : {}),
        ...(pushMeta.native_fcm_token ? { native_fcm_token: pushMeta.native_fcm_token } : {}),
        device_id: pushMeta.device_id,
        device_type: pushMeta.device_type,
        device_name: pushMeta.device_name,
        app_version: pushMeta.app_version,
    };
}

export async function loginWithPassword(mobile, password) {
    const pushFields = await buildAuthPushFields();
    const res = await apiRequest(API_ENDPOINTS.LOGIN, {
        method: 'POST',
        body: {
            mobile,
            password,
            ...pushFields,
        },
    });
    await saveAuthSession(res.token, res.data);
    return res;
}

export function sendLoginOtp(mobile) {
    return apiRequest(API_ENDPOINTS.LOGIN_SEND_OTP, {
        method: 'POST',
        body: { mobile },
    });
}

export async function verifyLoginOtp(mobile, otp) {
    const pushFields = await buildAuthPushFields();
    const res = await apiRequest(API_ENDPOINTS.LOGIN_VERIFY_OTP, {
        method: 'POST',
        body: {
            mobile,
            otp,
            ...pushFields,
        },
    });
    await saveAuthSession(res.token, res.data);
    return res;
}

export function sendRegisterOtp({ name, store_name, email, mobile }) {
    return apiRequest(API_ENDPOINTS.REGISTER_SEND_OTP, {
        method: 'POST',
        body: {
            name,
            store_name: store_name || name,
            email,
            mobile,
        },
    });
}

export async function verifyRegisterOtp(mobile, otp) {
    const pushFields = await buildAuthPushFields();
    const res = await apiRequest(API_ENDPOINTS.REGISTER_VERIFY_OTP, {
        method: 'POST',
        body: {
            mobile,
            otp,
            ...pushFields,
        },
    });
    await saveAuthSession(res.token, res.data);
    return res;
}

export async function logoutUser() {
    try {
        const [device_id, fcm_token] = await Promise.all([
            getOrCreateDeviceId(),
            getCachedPushToken(),
        ]);
        await apiRequest(API_ENDPOINTS.LOGOUT, {
            method: 'POST',
            body: {
                device_id,
                ...(fcm_token ? { fcm_token } : {}),
            },
            auth: true,
        });
    } catch {
        // Proceed with clearing local session even if server call fails
    } finally {
        await clearAuthSession();
    }
}

export async function deleteAccount() {
    const res = await apiRequest(API_ENDPOINTS.DELETE_ACCOUNT, {
        method: 'DELETE',
        auth: true,
    });
    await clearAuthSession();
    return res;
}
