import { API_ENDPOINTS, apiRequest } from '../config/api';

function buildQuery(params = {}) {
    const entries = Object.entries(params).filter(
        ([, val]) => val !== undefined && val !== null && String(val).trim() !== ''
    );
    if (entries.length === 0) return '';
    const searchParams = entries
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&');
    return `?${searchParams}`;
}

export function fetchCustomers({ search = '', page = 1, per_page = 50 } = {}) {
    const query = buildQuery({ search: search.trim(), page, per_page });
    return apiRequest(`${API_ENDPOINTS.CUSTOMER_LIST}${query}`, {
        method: 'GET',
        auth: true,
    });
}

export function fetchCustomerDetails(customerId, { page = 1, per_page = 50 } = {}) {
    const query = buildQuery({ page, per_page });
    return apiRequest(`${API_ENDPOINTS.CUSTOMER_DETAILS}/${customerId}${query}`, {
        method: 'GET',
        auth: true,
    });
}

export function addCustomer(payload) {
    return apiRequest(API_ENDPOINTS.CUSTOMER_ADD, {
        method: 'POST',
        body: payload,
        auth: true,
    });
}

export function updateCustomer(customerId, payload) {
    return apiRequest(`${API_ENDPOINTS.CUSTOMER_EDIT}/${customerId}`, {
        method: 'PUT',
        body: payload,
        auth: true,
    });
}

export function deleteCustomer(customerId) {
    return apiRequest(`${API_ENDPOINTS.CUSTOMER_DELETE}/${customerId}`, {
        method: 'DELETE',
        auth: true,
    });
}
