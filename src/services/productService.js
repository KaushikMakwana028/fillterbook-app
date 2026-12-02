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

export function fetchProducts({ search = '', page = 1, per_page = 50 } = {}) {
    const query = buildQuery({ search: search.trim(), page, per_page });
    return apiRequest(`${API_ENDPOINTS.PRODUCT_LIST}${query}`, {
        method: 'GET',
        auth: true,
    });
}

export function fetchProductDetails(productId) {
    return apiRequest(`${API_ENDPOINTS.PRODUCT_DETAILS}/${productId}`, {
        method: 'GET',
        auth: true,
    });
}

export function addProduct(payload) {
    return apiRequest(API_ENDPOINTS.PRODUCT_ADD, {
        method: 'POST',
        body: payload,
        auth: true,
    });
}

export function updateProduct(productId, payload) {
    return apiRequest(`${API_ENDPOINTS.PRODUCT_EDIT}/${productId}`, {
        method: 'PUT',
        body: payload,
        auth: true,
    });
}

export function deleteProduct(productId) {
    return apiRequest(`${API_ENDPOINTS.PRODUCT_DELETE}/${productId}`, {
        method: 'DELETE',
        auth: true,
    });
}

export function fetchCategories({ search = '', page = 1, per_page = 100 } = {}) {
    const query = buildQuery({ search: search.trim(), page, per_page });
    return apiRequest(`${API_ENDPOINTS.CATEGORY_LIST}${query}`, {
        method: 'GET',
        auth: true,
    });
}
