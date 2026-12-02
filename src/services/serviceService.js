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

export function fetchServices({
    search = '',
    status = '',
    month = 'all',
    year = 'all',
    page = 1,
    per_page = 10,
} = {}) {
    const isAll = (!month || month === 'all') && (!year || year === 'all');
    const query = buildQuery({
        search: search.trim(),
        status,
        month: month || 'all',
        year: year || 'all',
        all: isAll ? 1 : undefined,
        page,
        per_page,
    });
    return apiRequest(`${API_ENDPOINTS.SERVICE_LIST}${query}`, {
        method: 'GET',
        auth: true,
    });
}

export function fetchServiceDetails(serviceId) {
    return apiRequest(`${API_ENDPOINTS.SERVICE_DETAILS}/${serviceId}`, {
        method: 'GET',
        auth: true,
    });
}

export function updateServiceStatus(serviceId, status) {
    return apiRequest(`${API_ENDPOINTS.SERVICE_UPDATE}/${serviceId}`, {
        method: 'PUT',
        body: { status },
        auth: true,
    });
}

export function addCustomService(payload) {
    return apiRequest(API_ENDPOINTS.SERVICE_ADD, {
        method: 'POST',
        body: payload,
        auth: true,
    });
}

export function editCustomService(orderId, payload) {
    return apiRequest(`${API_ENDPOINTS.SERVICE_EDIT}/${orderId}`, {
        method: 'PUT',
        body: payload,
        auth: true,
    });
}
