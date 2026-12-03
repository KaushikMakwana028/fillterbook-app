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

export function fetchComplaints({ search = '', status = '', page = 1, per_page = 10 } = {}) {
    const query = buildQuery({
        search: search.trim(),
        status,
        page,
        per_page,
    });
    return apiRequest(`${API_ENDPOINTS.COMPLAINT_LIST}${query}`, {
        method: 'GET',
        auth: true,
    });
}

export function fetchComplaintDetails(complaintId) {
    return apiRequest(`${API_ENDPOINTS.COMPLAINT_DETAILS}/${complaintId}`, {
        method: 'GET',
        auth: true,
    });
}

export function addComplaint(payload) {
    return apiRequest(API_ENDPOINTS.COMPLAINT_ADD, {
        method: 'POST',
        body: payload,
        auth: true,
    });
}

export function updateComplaintStatus(complaintId, status) {
    return apiRequest(`${API_ENDPOINTS.COMPLAINT_STATUS}/${complaintId}`, {
        method: 'PUT',
        body: { status },
        auth: true,
    });
}

export function deleteComplaint(complaintId) {
    return apiRequest(`${API_ENDPOINTS.COMPLAINT_DELETE}/${complaintId}`, {
        method: 'DELETE',
        auth: true,
    });
}

export function getComplaintStatusMeta(status, statusLabel) {
    const code = Number(status);
    const label = String(statusLabel || '').toLowerCase();

    if (code === 0 || code === 2 || label.includes('approv') || label.includes('solv') || label.includes('resolv')) {
        return {
            code: 2,
            label: 'Approved',
            color: '#10B981',
            bg: 'rgba(16, 185, 129, 0.12)',
        };
    }
    if (code === 3 || label.includes('reject')) {
        return {
            code: 3,
            label: 'Rejected',
            color: '#EF4444',
            bg: 'rgba(239, 68, 68, 0.12)',
        };
    }
    return {
        code: 1,
        label: 'Pending',
        color: '#F59E0B',
        bg: 'rgba(245, 158, 11, 0.12)',
    };
}
