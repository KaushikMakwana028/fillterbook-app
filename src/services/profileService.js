import { API_ENDPOINTS, apiRequest } from '../config/api';
import { saveStoredUser } from './authService';

export async function fetchProfile() {
    const res = await apiRequest(API_ENDPOINTS.GET_PROFILE, {
        method: 'GET',
        auth: true,
    });
    if (res?.data) {
        await saveStoredUser(res.data);
    }
    return res;
}

export async function updateProfile(payload) {
    const res = await apiRequest(API_ENDPOINTS.UPDATE_PROFILE, {
        method: 'POST',
        body: payload,
        auth: true,
    });
    if (res?.data) {
        await saveStoredUser(res.data);
    }
    return res;
}
