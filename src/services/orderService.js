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

export function fetchOrders({ search = '', customer_id = '', page = 1, per_page = 50 } = {}) {
    const query = buildQuery({
        search: search.trim(),
        customer_id,
        page,
        per_page,
    });
    return apiRequest(`${API_ENDPOINTS.ORDER_LIST}${query}`, {
        method: 'GET',
        auth: true,
    });
}

export function fetchOrderDetails(orderId) {
    return apiRequest(`${API_ENDPOINTS.ORDER_DETAILS}/${orderId}`, {
        method: 'GET',
        auth: true,
    });
}

export function addOrder(payload) {
    return apiRequest(API_ENDPOINTS.ORDER_ADD, {
        method: 'POST',
        body: payload,
        auth: true,
    });
}

export function updateOrder(orderId, payload) {
    return apiRequest(`${API_ENDPOINTS.ORDER_EDIT}/${orderId}`, {
        method: 'PUT',
        body: payload,
        auth: true,
    });
}

export function deleteOrder(orderId) {
    return apiRequest(`${API_ENDPOINTS.ORDER_DELETE}/${orderId}`, {
        method: 'DELETE',
        auth: true,
    });
}
