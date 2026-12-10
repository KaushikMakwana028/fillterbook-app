import AsyncStorage from '@react-native-async-storage/async-storage';

export const API_BASE_URL = 'https://filterbook.visiontechnolabs.com/api';

export const TOKEN_KEY = '@filterbook_token';
export const USER_KEY = '@filterbook_user';

let sessionEpoch = 0;
const planExpiredListeners = new Set();
const planStatusListeners = new Set();

export function subscribeToPlanExpired(listener) {
    if (typeof listener !== 'function') return () => {};
    planExpiredListeners.add(listener);
    return () => {
        planExpiredListeners.delete(listener);
    };
}

export function subscribeToPlanStatus(listener) {
    if (typeof listener !== 'function') return () => {};
    planStatusListeners.add(listener);
    return () => {
        planStatusListeners.delete(listener);
    };
}

function notifyPlanExpired(data) {
    planExpiredListeners.forEach((listener) => {
        try {
            listener(data);
        } catch {
            // Ignore listener errors
        }
    });
}

function notifyPlanStatus(planStatus) {
    if (!planStatus || typeof planStatus !== 'object') return;
    planStatusListeners.forEach((listener) => {
        try {
            listener(planStatus);
        } catch {
            // Ignore listener errors
        }
    });
}

export function getSessionEpoch() {
    return sessionEpoch;
}

export function bumpSessionEpoch() {
    sessionEpoch += 1;
    return sessionEpoch;
}

export const API_ENDPOINTS = {
    // Auth
    LOGIN: '/login',
    LOGIN_SEND_OTP: '/login/send-otp',
    LOGIN_VERIFY_OTP: '/login/verify-otp',
    REGISTER_SEND_OTP: '/register/send-otp',
    REGISTER_VERIFY_OTP: '/register/verify-otp',
    LOGOUT: '/logout',
    DELETE_ACCOUNT: '/delete_account',

    // Home / Dashboard
    DASHBOARD: '/dashboard',

    // Profile
    GET_PROFILE: '/get_profile',
    UPDATE_PROFILE: '/update_profile',

    // Customers
    CUSTOMER_LIST: '/customer/list',
    CUSTOMER_ADD: '/customer/add',
    CUSTOMER_DETAILS: '/customer/details',
    CUSTOMER_EDIT: '/customer/edit',
    CUSTOMER_DELETE: '/customer/delete',

    // Products & Categories
    PRODUCT_LIST: '/product/list',
    PRODUCT_DETAILS: '/product/details',
    PRODUCT_ADD: '/product/add',
    PRODUCT_EDIT: '/product/edit',
    PRODUCT_DELETE: '/product/delete',
    CATEGORY_LIST: '/category/list',

    // Services
    SERVICE_LIST: '/service/list',
    SERVICE_DETAILS: '/service/details',
    SERVICE_ADD: '/service/add',
    SERVICE_EDIT: '/service/edit',
    SERVICE_UPDATE: '/service/update',

    // AMC
    AMC_LIST: '/amc/list',
    AMC_DETAILS: '/amc/details',
    AMC_ADD: '/amc/add',
    AMC_UPDATE: '/amc/update',
    AMC_DELETE: '/amc/delete',
    GET_CUSTOMER: '/get_customer',

    // Orders
    ORDER_LIST: '/order/list',
    ORDER_DETAILS: '/order/details',
    ORDER_ADD: '/order/add',
    ORDER_EDIT: '/order/edit',
    ORDER_DELETE: '/order/delete',

    // EMI
    EMI_LIST: '/emi/list',
    EMI_DETAILS: '/emi/details',
    EMI_UPDATE: '/emi/update',

    // Complaints
    COMPLAINT_LIST: '/complaint/list',
    COMPLAINT_DETAILS: '/complaint/details',
    COMPLAINT_ADD: '/complaint/add',
    COMPLAINT_STATUS: '/complaint/status',
    COMPLAINT_DELETE: '/complaint/delete',

    // Notifications
    SAVE_DEVICE_TOKEN: '/save_device_token',
    NOTIFICATION_LIST: '/get_notification',
    NOTIFICATION_READ: '/read_notification',
    NOTIFICATION_READ_ALL: '/read_all_notifications',
    NOTIFICATION_DELETE: '/delete_notification',
    TEST_NOTIFICATION: '/test_notification',
    NOTIFICATION_DIAGNOSTICS: '/notification_diagnostics',
    NOTIFICATION_SETTINGS: '/notification_settings',
    NOTIFICATION_SCHEDULE: '/notification_schedule',

    // Plans & Payments
    PLAN_LIST: '/get_plan',
    PLAN_CHECK: '/check_plan',
    PLAN_BUY: '/buy_plan',
    PLAN_VERIFY: '/callback_plan',
    PLAN_SYNC: '/plan/sync-payment',
    PLAN_FAILED: '/plan/failed',
};

export async function apiRequest(endpoint, { method = 'GET', body = null, auth = false } = {}) {
    const headers = {
        Accept: 'application/json',
    };

    const startEpoch = sessionEpoch;
    let startToken = null;

    if (auth) {
        try {
            startToken = await AsyncStorage.getItem(TOKEN_KEY);
            if (startToken) {
                headers.Authorization = `Bearer ${startToken}`;
            }
        } catch {
            // Ignore storage read error
        }
    }

    const options = {
        method,
        headers,
    };

    if (body !== null) {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
    const text = await response.text();

    if (auth) {
        let currentToken = null;
        try {
            currentToken = await AsyncStorage.getItem(TOKEN_KEY);
        } catch {
            // Ignore storage read error
        }
        if (sessionEpoch !== startEpoch || currentToken !== startToken) {
            const staleError = new Error('Session changed while request was in flight.');
            staleError.status = 0;
            staleError.isStaleSession = true;
            throw staleError;
        }
    }

    let data = null;
    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        const trimmed = String(text || '').trim();
        const firstObj = trimmed.indexOf('{');
        const firstArr = trimmed.indexOf('[');
        const startIdx = firstObj >= 0 && firstArr >= 0
            ? Math.min(firstObj, firstArr)
            : Math.max(firstObj, firstArr);
        const endIdx = startIdx >= 0
            ? Math.max(trimmed.lastIndexOf('}'), trimmed.lastIndexOf(']'))
            : -1;
        if (startIdx >= 0 && endIdx > startIdx) {
            try {
                data = JSON.parse(trimmed.slice(startIdx, endIdx + 1));
            } catch {
                data = null;
            }
        }
        if (data === null) {
            throw new Error(
                response.ok
                    ? 'Unexpected server response.'
                    : `Server error (${response.status}). Please try again.`
            );
        }
    }

    if (data?.plan_status && typeof data.plan_status === 'object') {
        notifyPlanStatus(data.plan_status);
    } else if (data?.data?.plan_status && typeof data.data.plan_status === 'object') {
        notifyPlanStatus(data.data.plan_status);
    }

    if (!response.ok || data?.status === false) {
        if (data?.plan_expired === true || response.status === 403) {
            if (data?.plan_expired === true || data?.action === 'buy_plan') {
                notifyPlanExpired(data);
                const planErr = new Error(data?.message || 'Your subscription plan has expired.');
                planErr.status = 403;
                planErr.data = data;
                planErr.isPlanExpired = true;
                throw planErr;
            }
        }
        const message = data?.message || `Request failed (${response.status}).`;
        const error = new Error(message);
        error.status = response.status;
        error.data = data;
        throw error;
    }

    return data;
}
