import { API_ENDPOINTS, apiRequest } from '../config/api';

function buildQuery(params = {}) {
    const entries = Object.entries(params).filter(
        ([, val]) => val !== undefined && val !== null && String(val).trim() !== ''
    );
    if (entries.length === 0) return '';
    const query = entries
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&');
    return `?${query}`;
}

export function fetchNotifications({ status = '', page = 1, per_page = 10 } = {}) {
    const query = buildQuery({ status, page, per_page });
    return apiRequest(`${API_ENDPOINTS.NOTIFICATION_LIST}${query}`, {
        method: 'GET',
        auth: true,
    });
}

export function markNotificationRead(notificationId) {
    return apiRequest(`${API_ENDPOINTS.NOTIFICATION_READ}/${notificationId}`, {
        method: 'GET',
        auth: true,
    });
}

export function markAllNotificationsRead() {
    return apiRequest(API_ENDPOINTS.NOTIFICATION_READ_ALL, {
        method: 'POST',
        auth: true,
    });
}

export function deleteNotification(notificationId) {
    return apiRequest(`${API_ENDPOINTS.NOTIFICATION_DELETE}/${notificationId}`, {
        method: 'DELETE',
        auth: true,
    });
}

export function fetchNotificationSettings() {
    return apiRequest(API_ENDPOINTS.NOTIFICATION_SETTINGS, {
        method: 'GET',
        auth: true,
    });
}

export function saveNotificationSettings(payload) {
    return apiRequest(API_ENDPOINTS.NOTIFICATION_SETTINGS, {
        method: 'POST',
        body: payload,
        auth: true,
    });
}

const TYPE_META_MAP = {
    service: {
        label: 'Service',
        icon: 'construct-outline',
        color: '#10B981',
        bg: '#ECFDF5',
        routeName: 'ServiceDetails',
        paramKey: 'serviceId',
        actionLabel: 'View Service Details',
    },
    emi: {
        label: 'EMI',
        icon: 'card-outline',
        color: '#8B5CF6',
        bg: '#F5F3FF',
        routeName: 'EmiDetails',
        paramKey: 'emiId',
        actionLabel: 'View EMI Details',
    },
    order: {
        label: 'Order',
        icon: 'cart-outline',
        color: '#3B82F6',
        bg: '#EFF6FF',
        routeName: 'OrderDetails',
        paramKey: 'orderId',
        actionLabel: 'View Order Details',
    },
    amc: {
        label: 'AMC',
        icon: 'shield-checkmark-outline',
        color: '#0EA5E9',
        bg: '#F0F9FF',
        routeName: 'AmcDetails',
        paramKey: 'amcId',
        actionLabel: 'View AMC Details',
    },
    complaint: {
        label: 'Complaint',
        icon: 'warning-outline',
        color: '#F59E0B',
        bg: '#FEF3C7',
        routeName: 'ComplaintDetails',
        paramKey: 'complaintId',
        actionLabel: 'View Complaint Details',
    },
    plan: {
        label: 'Plan',
        icon: 'sparkles-outline',
        color: '#D97706',
        bg: '#FEF3C7',
        routeName: 'Plans',
        paramKey: null,
        actionLabel: 'View Plans & Renew',
    },
    customer: {
        label: 'Customer',
        icon: 'person-outline',
        color: '#0284C7',
        bg: '#E0F2FE',
        routeName: 'CustomerDetails',
        paramKey: 'customerId',
        actionLabel: 'View Customer Details',
    },
    product: {
        label: 'Product',
        icon: 'cube-outline',
        color: '#059669',
        bg: '#D1FAE5',
        routeName: 'ProductDetails',
        paramKey: 'productId',
        actionLabel: 'View Product Details',
    },
    default: {
        label: 'Alert',
        icon: 'notifications-outline',
        color: '#2563EB',
        bg: '#EFF6FF',
        routeName: null,
        paramKey: null,
        actionLabel: null,
    },
};

export function getNotificationTypeMeta(type) {
    const key = String(type || '').trim().toLowerCase();
    return TYPE_META_MAP[key] || TYPE_META_MAP.default;
}

export function parseNotificationDate(dateStr) {
    if (!dateStr) return null;
    const raw = String(dateStr).trim();
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (match) {
        const [, y, m, d, hh, mm, ss] = match;
        return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss || 0));
    }
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatNotificationRelativeTime(dateStr) {
    const date = parseNotificationDate(dateStr);
    if (!date) return dateStr ? String(dateStr) : '';

    const diffMs = Date.now() - date.getTime();
    if (diffMs < 60000) return 'Just now';

    const mins = Math.floor(diffMs / 60000);
    if (mins < 60) return `${mins}m ago`;

    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;

    const days = Math.floor(hours / 24);
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days}d ago`;

    return date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

export function formatNotificationFullDate(dateStr) {
    const date = parseNotificationDate(dateStr);
    if (!date) return dateStr ? String(dateStr) : 'Just now';

    const datePart = date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
    const timePart = date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
    return `${datePart}, ${timePart}`;
}
