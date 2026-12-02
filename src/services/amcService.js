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

export function fetchAmcs({ search = '', status = '', page = 1, per_page = 50 } = {}) {
    const query = buildQuery({
        search: search.trim(),
        status,
        page,
        per_page,
    });
    return apiRequest(`${API_ENDPOINTS.AMC_LIST}${query}`, {
        method: 'GET',
        auth: true,
    });
}

export function fetchAmcDetails(amcId) {
    return apiRequest(`${API_ENDPOINTS.AMC_DETAILS}/${amcId}`, {
        method: 'GET',
        auth: true,
    });
}

export function addAmc(payload) {
    return apiRequest(API_ENDPOINTS.AMC_ADD, {
        method: 'POST',
        body: payload,
        auth: true,
    });
}

export function updateAmc(amcId, payload) {
    return apiRequest(`${API_ENDPOINTS.AMC_UPDATE}/${amcId}`, {
        method: 'PUT',
        body: payload,
        auth: true,
    });
}

export function deleteAmc(amcId) {
    return apiRequest(`${API_ENDPOINTS.AMC_DELETE}/${amcId}`, {
        method: 'DELETE',
        auth: true,
    });
}

export function searchCustomersWithProducts(search = '') {
    const query = buildQuery({ search: search.trim() });
    return apiRequest(`${API_ENDPOINTS.GET_CUSTOMER}${query}`, {
        method: 'GET',
        auth: true,
    });
}
