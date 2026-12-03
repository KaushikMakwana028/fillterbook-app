import AsyncStorage from '@react-native-async-storage/async-storage';

export const API_BASE_URL = 'https://filterbook.visiontechnolabs.com/api';

export const TOKEN_KEY = '@filterbook_token';
export const USER_KEY = '@filterbook_user';

export const API_ENDPOINTS = {
    // Auth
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
};

export async function apiRequest(endpoint, { method = 'GET', body = null, auth = false } = {}) {
    const headers = {
        Accept: 'application/json',
    };

    if (auth) {
        try {
            const token = await AsyncStorage.getItem(TOKEN_KEY);
            if (token) {
                headers.Authorization = `Bearer ${token}`;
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

    let data = null;
    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        throw new Error(
            response.ok
                ? 'Unexpected server response.'
                : `Server error (${response.status}). Please try again.`
        );
    }

    if (!response.ok || data?.status === false) {
        const message = data?.message || `Request failed (${response.status}).`;
        const error = new Error(message);
        error.status = response.status;
        error.data = data;
        throw error;
    }

    return data;
}
