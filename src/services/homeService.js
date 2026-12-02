import { API_ENDPOINTS, apiRequest } from '../config/api';

export function fetchDashboard() {
    return apiRequest(API_ENDPOINTS.DASHBOARD, {
        method: 'GET',
        auth: true,
    });
}
