import { API_ENDPOINTS, apiRequest } from '../config/api';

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
