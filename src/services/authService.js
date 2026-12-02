import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_ENDPOINTS, TOKEN_KEY, USER_KEY, apiRequest } from '../config/api';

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
    try {
        await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);
    } catch {
        // Ignore storage errors silently
    }
}

export function sendLoginOtp(mobile) {
    return apiRequest(API_ENDPOINTS.LOGIN_SEND_OTP, {
        method: 'POST',
        body: { mobile },
    });
}

export async function verifyLoginOtp(mobile, otp) {
    const res = await apiRequest(API_ENDPOINTS.LOGIN_VERIFY_OTP, {
        method: 'POST',
        body: { mobile, otp },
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
    const res = await apiRequest(API_ENDPOINTS.REGISTER_VERIFY_OTP, {
        method: 'POST',
        body: { mobile, otp },
    });
    await saveAuthSession(res.token, res.data);
    return res;
}

export async function logoutUser() {
    try {
        await apiRequest(API_ENDPOINTS.LOGOUT, {
            method: 'POST',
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
