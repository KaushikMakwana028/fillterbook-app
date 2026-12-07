import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API_ENDPOINTS, apiRequest, subscribeToPlanExpired } from '../config/api';
import {
    clearAuthSession,
    deleteAccount as deleteAccountRequest,
    getStoredToken,
    getStoredUser,
    loginWithPassword as loginWithPasswordRequest,
    logoutUser as logoutRequest,
    saveStoredUser,
    sendLoginOtp as sendLoginOtpRequest,
    sendRegisterOtp as sendRegisterOtpRequest,
    verifyLoginOtp as verifyLoginOtpRequest,
    verifyRegisterOtp as verifyRegisterOtpRequest,
} from '../services/authService';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [token, setToken] = useState(null);
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [planStatus, setPlanStatus] = useState(null);
    const [planLoading, setPlanLoading] = useState(false);

    const refreshPlanStatus = useCallback(async () => {
        setPlanLoading(true);
        try {
            const res = await apiRequest(API_ENDPOINTS.PLAN_CHECK, {
                method: 'GET',
                auth: true,
            });
            const statusObj = res?.plan_status || null;
            if (statusObj) {
                setPlanStatus(statusObj);
            }
            return statusObj;
        } catch (err) {
            if (!err?.isStaleSession && err?.status === 401) {
                await clearAuthSession();
                setToken(null);
                setUser(null);
                setPlanStatus(null);
            }
            return null;
        } finally {
            setPlanLoading(false);
        }
    }, []);

    useEffect(() => {
        const unsub = subscribeToPlanExpired((payload) => {
            if (payload?.plan_status) {
                setPlanStatus(payload.plan_status);
            } else {
                setPlanStatus((prev) => ({
                    ...(prev || {}),
                    is_expired: true,
                    days_left: 0,
                    status_label: 'Expired',
                    message: payload?.message || prev?.message || 'Your plan has expired. Please renew to continue.',
                }));
            }
        });
        return unsub;
    }, []);

    useEffect(() => {
        let active = true;

        Promise.all([getStoredToken(), getStoredUser()])
            .then(async ([storedToken, storedUser]) => {
                if (!active) return;
                setToken(storedToken || null);
                setUser(storedUser || null);
                if (storedToken) {
                    if (storedUser?.plan_status) {
                        setPlanStatus(storedUser.plan_status);
                    }
                    await refreshPlanStatus();
                }
            })
            .finally(() => {
                if (active) setAuthLoading(false);
            });

        return () => {
            active = false;
        };
    }, [refreshPlanStatus]);

    const applyLoginResult = useCallback(async (res) => {
        setToken(res?.token || null);
        setUser(res?.data || null);
        if (res?.data?.plan_status) {
            setPlanStatus(res.data.plan_status);
        } else {
            await refreshPlanStatus();
        }
        return res;
    }, [refreshPlanStatus]);

    const loginWithPassword = useCallback(async (mobile, password) => {
        const res = await loginWithPasswordRequest(mobile, password);
        return applyLoginResult(res);
    }, [applyLoginResult]);

    const sendLoginOtp = useCallback((mobile) => sendLoginOtpRequest(mobile), []);

    const verifyLoginOtp = useCallback(async (mobile, otp) => {
        const res = await verifyLoginOtpRequest(mobile, otp);
        return applyLoginResult(res);
    }, [applyLoginResult]);

    const sendRegisterOtp = useCallback((payload) => sendRegisterOtpRequest(payload), []);

    const verifyRegisterOtp = useCallback(async (mobile, otp) => {
        const res = await verifyRegisterOtpRequest(mobile, otp);
        return applyLoginResult(res);
    }, [applyLoginResult]);

    const logout = useCallback(async () => {
        await logoutRequest();
        setToken(null);
        setUser(null);
        setPlanStatus(null);
    }, []);

    const deleteAccount = useCallback(async () => {
        const res = await deleteAccountRequest();
        setToken(null);
        setUser(null);
        setPlanStatus(null);
        return res;
    }, []);

    const updateUser = useCallback(async (nextUser) => {
        if (!nextUser) return;
        setUser((prev) => {
            if (prev) {
                const keys = Object.keys(nextUser);
                const unchanged = keys.every((k) => prev[k] === nextUser[k]);
                if (unchanged) return prev;
            }
            const merged = prev ? { ...prev, ...nextUser } : nextUser;
            saveStoredUser(merged);
            return merged;
        });
    }, []);

    const clearSession = useCallback(async () => {
        await clearAuthSession();
        setToken(null);
        setUser(null);
        setPlanStatus(null);
    }, []);

    const planExpired = Boolean(planStatus?.is_expired);

    return (
        <AuthContext.Provider
            value={{
                token,
                user,
                isAuthenticated: Boolean(token),
                authLoading,
                planStatus,
                planExpired,
                planLoading,
                setPlanStatus,
                refreshPlanStatus,
                loginWithPassword,
                sendLoginOtp,
                verifyLoginOtp,
                sendRegisterOtp,
                verifyRegisterOtp,
                logout,
                deleteAccount,
                updateUser,
                clearSession,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
