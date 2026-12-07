import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_ENDPOINTS, apiRequest } from '../config/api';

const PENDING_PLAN_ORDER_KEY = '@filterbook_pending_plan_order';
let activeReconcilePromise = null;

export function fetchPlans() {
    return apiRequest(API_ENDPOINTS.PLAN_LIST, {
        method: 'GET',
        auth: true,
    });
}

export function checkPlanStatus() {
    return apiRequest(API_ENDPOINTS.PLAN_CHECK, {
        method: 'GET',
        auth: true,
    });
}

export function createPlanOrder(planCode) {
    return apiRequest(API_ENDPOINTS.PLAN_BUY, {
        method: 'POST',
        body: { plan_code: planCode },
        auth: true,
    });
}

export function verifyPlanPayment({
    razorpay_payment_id,
    razorpay_order_id,
    razorpay_signature,
}) {
    return apiRequest(API_ENDPOINTS.PLAN_VERIFY, {
        method: 'POST',
        body: {
            razorpay_payment_id,
            razorpay_order_id,
            razorpay_signature,
        },
        auth: true,
    });
}

export function syncPlanPayment({
    razorpay_order_id = '',
    mark_failed_if_unpaid = false,
    reason = '',
    description = '',
} = {}) {
    return apiRequest(API_ENDPOINTS.PLAN_SYNC, {
        method: 'POST',
        body: {
            razorpay_order_id,
            mark_failed_if_unpaid,
            reason,
            description,
        },
        auth: true,
    });
}

export function recordPlanPaymentFailure({
    razorpay_order_id = '',
    reason = 'payment_cancelled',
    description = '',
} = {}) {
    if (!razorpay_order_id) {
        return Promise.resolve(null);
    }
    return apiRequest(API_ENDPOINTS.PLAN_FAILED, {
        method: 'POST',
        body: {
            razorpay_order_id,
            reason,
            description,
        },
        auth: true,
    }).catch(() => null);
}

export async function savePendingPlanOrder({
    orderId = '',
    planCode = '',
    planName = '',
    priceLabel = '',
} = {}) {
    if (!orderId) return;
    try {
        await AsyncStorage.setItem(
            PENDING_PLAN_ORDER_KEY,
            JSON.stringify({
                orderId: String(orderId),
                planCode: String(planCode || ''),
                planName: String(planName || 'Subscription Plan'),
                priceLabel: String(priceLabel || ''),
                createdAt: Date.now(),
            })
        );
    } catch {
        // Ignore storage write error
    }
}

export async function getPendingPlanOrder() {
    try {
        const raw = await AsyncStorage.getItem(PENDING_PLAN_ORDER_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed?.orderId) return null;
        return parsed;
    } catch {
        return null;
    }
}

export async function clearPendingPlanOrder() {
    try {
        await AsyncStorage.removeItem(PENDING_PLAN_ORDER_KEY);
    } catch {
        // Ignore storage error
    }
}

/**
 * Reconciles a pending Razorpay order persisted before low-RAM process kill.
 * Deduplicated so App boot and PlansScreen focus do not show duplicate alerts.
 */
export async function reconcileStoredPendingPlanOrder() {
    if (activeReconcilePromise) {
        return activeReconcilePromise;
    }

    activeReconcilePromise = (async () => {
        const pending = await getPendingPlanOrder();
        if (!pending?.orderId) {
            return { activated: false, pending: null, syncRes: null };
        }

        // Discard stale entries older than 24 hours
        if (pending.createdAt && Date.now() - Number(pending.createdAt) > 24 * 60 * 60 * 1000) {
            await clearPendingPlanOrder();
            return { activated: false, pending: null, syncRes: null };
        }

        try {
            const syncRes = await syncPlanPayment({
                razorpay_order_id: pending.orderId,
            });
            const activated = Boolean(syncRes?.plan_activated || syncRes?.data?.plan_activated);
            if (activated) {
                await clearPendingPlanOrder();
                return { activated: true, pending, syncRes };
            }
            // Clear pending marker if user returned after cold kill without paying
            await clearPendingPlanOrder();
            return { activated: false, pending, syncRes };
        } catch {
            return { activated: false, pending, syncRes: null };
        }
    })().finally(() => {
        activeReconcilePromise = null;
    });

    return activeReconcilePromise;
}
