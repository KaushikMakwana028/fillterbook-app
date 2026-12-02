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

export function fetchEmis({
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
    return apiRequest(`${API_ENDPOINTS.EMI_LIST}${query}`, {
        method: 'GET',
        auth: true,
    });
}

export function fetchEmiDetails(emiId) {
    return apiRequest(`${API_ENDPOINTS.EMI_DETAILS}/${emiId}`, {
        method: 'GET',
        auth: true,
    });
}

export function updateEmiStatus(emiId, status) {
    return apiRequest(`${API_ENDPOINTS.EMI_UPDATE}/${emiId}`, {
        method: 'PUT',
        body: { status },
        auth: true,
    });
}
