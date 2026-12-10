import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API_ENDPOINTS, apiRequest, subscribeToPlanExpired, subscribeToPlanStatus } from '../config/api';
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
        const unsubExpired = subscribeToPlanExpired((payload) => {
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
        const unsubStatus = subscribeToPlanStatus((statusObj) => {
            if (statusObj && typeof statusObj === 'object') {
                setPlanStatus(statusObj);
            }
        });
        return () => {
            unsubExpired();
            unsubStatus();
        };
    }, []);

    // Exact-timestamp local watcher so an already-open session locks right at end_at
    useEffect(() => {
        if (!token || !planStatus || planStatus.is_expired) {
            return undefined;
        }
        const rawEndAt = planStatus.end_at || planStatus?.subscription?.end_at || '';
        if (!rawEndAt) {
            return undefined;
        }
        const parsedEndMs = Date.parse(String(rawEndAt).replace(' ', 'T') + '+05:30');
        if (!Number.isFinite(parsedEndMs)) {
            return undefined;
        }
        const serverTs = Number(planStatus.server_timestamp || 0);
        const clockOffsetMs = serverTs > 0 ? (serverTs * 1000) - Date.now() : 0;
        const msUntilExpiry = Math.max(0, (parsedEndMs - clockOffsetMs) - Date.now()) + 1500;

        if (msUntilExpiry > 7 * 86400 * 1000) {
            return undefined;
        }

        const timerId = setTimeout(() => {
            setPlanStatus((prev) => {
                if (!prev || prev.is_expired) return prev;
                return {
                    ...prev,
                    is_expired: true,
                    days_left: 0,
                    status_label: 'Expired',
                    message: prev.message || 'Your plan has expired. Please purchase a plan to continue.',
                };
            });
            refreshPlanStatus();
        }, msUntilExpiry);

        return () => clearTimeout(timerId);
    }, [token, planStatus, refreshPlanStatus]);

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
