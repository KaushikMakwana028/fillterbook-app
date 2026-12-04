import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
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

    useEffect(() => {
        let active = true;

        Promise.all([getStoredToken(), getStoredUser()])
            .then(([storedToken, storedUser]) => {
                if (!active) return;
                setToken(storedToken || null);
                setUser(storedUser || null);
            })
            .finally(() => {
                if (active) setAuthLoading(false);
            });

        return () => {
            active = false;
        };
    }, []);

    const loginWithPassword = useCallback(async (mobile, password) => {
        const res = await loginWithPasswordRequest(mobile, password);
        setToken(res?.token || null);
        setUser(res?.data || null);
        return res;
    }, []);

    const sendLoginOtp = useCallback((mobile) => sendLoginOtpRequest(mobile), []);

    const verifyLoginOtp = useCallback(async (mobile, otp) => {
        const res = await verifyLoginOtpRequest(mobile, otp);
        setToken(res?.token || null);
        setUser(res?.data || null);
        return res;
    }, []);

    const sendRegisterOtp = useCallback((payload) => sendRegisterOtpRequest(payload), []);

    const verifyRegisterOtp = useCallback(async (mobile, otp) => {
        const res = await verifyRegisterOtpRequest(mobile, otp);
        setToken(res?.token || null);
        setUser(res?.data || null);
        return res;
    }, []);

    const logout = useCallback(async () => {
        await logoutRequest();
        setToken(null);
        setUser(null);
    }, []);

    const deleteAccount = useCallback(async () => {
        const res = await deleteAccountRequest();
        setToken(null);
        setUser(null);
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
    }, []);

    return (
        <AuthContext.Provider
            value={{
                token,
                user,
                isAuthenticated: Boolean(token),
                authLoading,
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
