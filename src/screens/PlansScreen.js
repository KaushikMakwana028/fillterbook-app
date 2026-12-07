import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import RazorpayCheckoutModal from '../components/RazorpayCheckoutModal';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import {
    clearPendingPlanOrder,
    createPlanOrder,
    fetchPlans,
    reconcileStoredPendingPlanOrder,
    recordPlanPaymentFailure,
    savePendingPlanOrder,
    syncPlanPayment,
    verifyPlanPayment,
} from '../services/planService';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

const ACCENT_THEMES = {
    monthly: {
        badgeBg: '#DBEAFE',
        badgeText: '#1D4ED8',
        icon: 'flash-outline',
        gradient: ['#1D4ED8', '#2563EB'],
        highlight: false,
    },
    'half-yearly': {
        badgeBg: '#FEF3C7',
        badgeText: '#B45309',
        icon: 'star-outline',
        gradient: ['#0B5CAD', '#1976D2'],
        highlight: true,
    },
    yearly: {
        badgeBg: '#DCFCE7',
        badgeText: '#15803D',
        icon: 'trophy-outline',
        gradient: ['#062F66', '#0B5CAD'],
        highlight: false,
    },
};

function formatPriceWhole(amount) {
    const rounded = Math.round(Number(amount || 0));
    return `₹${rounded.toLocaleString('en-IN')}`;
}

function splitDateAndTime(value) {
    const raw = String(value || '').trim();
    if (!raw || raw === '-') {
        return { datePart: '-', timePart: '' };
    }
    const commaIdx = raw.indexOf(',');
    if (commaIdx > 0) {
        return {
            datePart: raw.slice(0, commaIdx).trim(),
            timePart: raw.slice(commaIdx + 1).trim(),
        };
    }
    return { datePart: raw, timePart: '' };
}

export default function PlansScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession, refreshPlanStatus, setPlanStatus } = useAuth();

    const [currentPlan, setCurrentPlan] = useState(null);
    const [plans, setPlans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');
    const [buyingCode, setBuyingCode] = useState('');
    const [verifying, setVerifying] = useState(false);
    const [checkoutPayload, setCheckoutPayload] = useState(null);

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 380, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, [fadeAnim, slideAnim]);

    const loadPlans = useCallback(async ({ isRefresh = false } = {}) => {
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading((prev) => prev && plans.length === 0);
        }
        setError('');

        try {
            const res = await fetchPlans();
            const data = res?.data || {};
            setCurrentPlan(data.current_plan || null);
            if (data.current_plan) {
                setPlanStatus?.(data.current_plan);
            }
            setPlans(Array.isArray(data.plans) ? data.plans : []);
        } catch (err) {
            if (err?.isStaleSession) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            setError(err?.message || 'Unable to load subscription plans.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [clearSession, plans.length, setPlanStatus]);

    useFocusEffect(
        useCallback(() => {
            let active = true;
            (async () => {
                const recovered = await reconcileStoredPendingPlanOrder();
                if (!active) return;
                if (recovered?.activated) {
                    const syncedStatus = recovered?.syncRes?.data?.plan_status || recovered?.syncRes?.data?.plan_summary || null;
                    if (syncedStatus) {
                        setCurrentPlan(syncedStatus);
                        setPlanStatus?.(syncedStatus);
                    } else {
                        await refreshPlanStatus?.();
                    }
                    await loadPlans({ isRefresh: true });
                    appAlert(
                        'Plan Activated',
                        `Your ${recovered?.pending?.planName || 'Subscription Plan'} payment was confirmed and your plan is now active.`,
                        null,
                        { type: 'success' }
                    );
                    return;
                }
                loadPlans();
            })();
            return () => {
                active = false;
            };
        }, [loadPlans, refreshPlanStatus, setPlanStatus])
    );

    const canPurchase = Boolean(currentPlan ? currentPlan.can_purchase_plan : true);
    const activePlanCode = String(currentPlan?.subscription?.plan_code || '').toLowerCase();

    const logPlanFlow = useCallback((stage, message, context = null, isError = false) => {
        const prefix = `[PLAN_FLOW][${stage}] ${message}`;
        if (isError) {
            if (context !== null) console.warn(prefix, context);
            else console.warn(prefix);
        } else if (typeof __DEV__ !== 'undefined' && __DEV__) {
            if (context !== null) console.log(prefix, context);
            else console.log(prefix);
        }
    }, []);

    const handleBuyPress = async (plan) => {
        if (!plan?.code || buyingCode || verifying) return;

        if (!canPurchase) {
            appAlert(
                'Plan Already Active',
                currentPlan?.purchase_locked_message || 'You already have an active paid plan.',
                null,
                { type: 'info' }
            );
            return;
        }

        setBuyingCode(plan.code);
        try {
            logPlanFlow('BUY_START', 'Creating plan payment order', { planCode: plan.code });
            const res = await createPlanOrder(plan.code);
            const payload = res?.data || null;
            if (!payload?.order?.id || !payload?.razorpay?.key_id) {
                throw new Error('Payment order could not be initialized.');
            }
            await savePendingPlanOrder({
                orderId: payload.order.id,
                planCode: plan.code,
                planName: payload.plan?.name || plan.name,
                priceLabel: payload.plan?.price_label || '',
            });
            logPlanFlow('BUY_ORDER_READY', 'Razorpay order initialized', {
                planCode: plan.code,
                orderId: payload.order.id,
                amount: payload.order.amount,
            });
            setCheckoutPayload(payload);
        } catch (err) {
            if (err?.isStaleSession) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            logPlanFlow('BUY_ERR', 'createPlanOrder failed', { error: err?.message || String(err) }, true);
            appAlert('Unable to Start Payment', err?.message || 'Please try again.', null, { type: 'error' });
        } finally {
            setBuyingCode('');
        }
    };

    const handleRazorpaySuccess = async (rzpResponse) => {
        const orderId = checkoutPayload?.order?.id || rzpResponse?.razorpay_order_id || '';
        const paymentId = rzpResponse?.razorpay_payment_id || '';
        const signature = rzpResponse?.razorpay_signature || '';
        setCheckoutPayload(null);
        setVerifying(true);

        logPlanFlow('RZP_SUCCESS', 'Checkout returned success payload; verifying with backend', {
            orderId,
            paymentId,
            hasSignature: Boolean(signature),
        });

        try {
            const res = await verifyPlanPayment({
                razorpay_payment_id: paymentId,
                razorpay_order_id: orderId,
                razorpay_signature: signature,
            });
            await clearPendingPlanOrder();
            const updatedStatus = res?.data?.plan_status || res?.data?.plan_summary || null;
            if (updatedStatus) {
                setCurrentPlan(updatedStatus);
                setPlanStatus?.(updatedStatus);
            } else {
                await refreshPlanStatus?.();
            }
            await loadPlans({ isRefresh: true });
            logPlanFlow('VERIFY_OK', 'Backend verified payment and activated plan', { orderId, paymentId });
            appAlert(
                'Plan Activated',
                res?.message || 'Your payment was verified and your plan is now active.',
                null,
                { type: 'success' }
            );
        } catch (err) {
            if (err?.isStaleSession) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            logPlanFlow('VERIFY_ERR', 'verifyPlanPayment failed; attempting Razorpay sync fallback', {
                orderId,
                paymentId,
                status: err?.status || null,
                error: err?.message || String(err),
            }, true);

            if (orderId) {
                try {
                    const syncRes = await syncPlanPayment({ razorpay_order_id: orderId });
                    if (syncRes?.plan_activated || syncRes?.data?.plan_activated) {
                        await clearPendingPlanOrder();
                        const syncedStatus = syncRes?.data?.plan_status || syncRes?.data?.plan_summary || null;
                        if (syncedStatus) {
                            setCurrentPlan(syncedStatus);
                            setPlanStatus?.(syncedStatus);
                        } else {
                            await refreshPlanStatus?.();
                        }
                        await loadPlans({ isRefresh: true });
                        logPlanFlow('VERIFY_SYNC_OK', 'Recovered and activated plan via sync_payment', { orderId });
                        appAlert(
                            'Plan Activated',
                            syncRes?.message || 'Your payment was confirmed and your plan is now active.',
                            null,
                            { type: 'success' }
                        );
                        return;
                    }
                } catch {
                    // Fall through to verification pending alert
                }
            }

            appAlert(
                'Verification Pending',
                err?.message || 'Payment verification failed. Contact support if money was debited.',
                null,
                { type: 'warning' }
            );
        } finally {
            setVerifying(false);
        }
    };

    const handleRazorpayCancel = async () => {
        const orderId = checkoutPayload?.order?.id || '';
        setCheckoutPayload(null);
        logPlanFlow('RZP_CANCEL', 'Checkout closed/dismissed; checking Razorpay payment status', { orderId });
        if (!orderId) return;

        setVerifying(true);
        try {
            const syncRes = await syncPlanPayment({
                razorpay_order_id: orderId,
                mark_failed_if_unpaid: true,
                reason: 'payment_cancelled',
                description: 'Checkout dismissed by user',
            });
            await clearPendingPlanOrder();
            if (syncRes?.plan_activated || syncRes?.data?.plan_activated) {
                const updatedStatus = syncRes?.data?.plan_status || syncRes?.data?.plan_summary || null;
                if (updatedStatus) {
                    setCurrentPlan(updatedStatus);
                    setPlanStatus?.(updatedStatus);
                } else {
                    await refreshPlanStatus?.();
                }
                await loadPlans({ isRefresh: true });
                appAlert(
                    'Plan Activated',
                    syncRes?.message || 'Your payment was confirmed and your plan is now active.',
                    null,
                    { type: 'success' }
                );
            }
        } catch {
            recordPlanPaymentFailure({
                razorpay_order_id: orderId,
                reason: 'payment_cancelled',
                description: 'Checkout dismissed by user',
            });
        } finally {
            setVerifying(false);
        }
    };

    const handleRazorpayFailure = async (errInfo) => {
        const orderId = checkoutPayload?.order?.id || '';
        const reason = errInfo?.reason || 'payment_failed';
        const description = errInfo?.description || '';
        setCheckoutPayload(null);
        logPlanFlow('RZP_FAILED', 'Checkout emitted failure; checking Razorpay before marking failed', {
            orderId,
            reason,
            description,
        }, true);

        if (orderId) {
            setVerifying(true);
            try {
                const syncRes = await syncPlanPayment({
                    razorpay_order_id: orderId,
                    mark_failed_if_unpaid: true,
                    reason,
                    description,
                });
                await clearPendingPlanOrder();
                if (syncRes?.plan_activated || syncRes?.data?.plan_activated) {
                    const updatedStatus = syncRes?.data?.plan_status || syncRes?.data?.plan_summary || null;
                    if (updatedStatus) {
                        setCurrentPlan(updatedStatus);
                        setPlanStatus?.(updatedStatus);
                    } else {
                        await refreshPlanStatus?.();
                    }
                    await loadPlans({ isRefresh: true });
                    appAlert(
                        'Plan Activated',
                        syncRes?.message || 'Your payment was confirmed and your plan is now active.',
                        null,
                        { type: 'success' }
                    );
                    return;
                }
            } catch {
                recordPlanPaymentFailure({
                    razorpay_order_id: orderId,
                    reason,
                    description,
                });
            } finally {
                setVerifying(false);
            }
        }

        appAlert(
            'Payment Failed',
            description || 'Your payment could not be completed. Please try again.',
            null,
            { type: 'error' }
        );
    };

    const isExpired = Boolean(currentPlan?.is_expired);
    const isTrial = Boolean(currentPlan?.is_trial);
    const statusLabel = currentPlan?.status_label || (isExpired ? 'Expired' : isTrial ? 'Free Trial' : 'Active');
    const daysLeft = Number(currentPlan?.days_left ?? 0);

    const statusBadgeBg = isExpired
        ? '#FEE2E2'
        : isTrial
            ? '#FEF3C7'
            : '#DCFCE7';
    const statusBadgeText = isExpired
        ? '#B91C1C'
        : isTrial
            ? '#B45309'
            : '#15803D';

    const startFormatted = splitDateAndTime(currentPlan?.start_date);
    const endFormatted = splitDateAndTime(currentPlan?.end_date);

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                <LinearGradient
                    colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 14 }]}
                >
                    <View style={styles.headerTopRow}>
                        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                            <Ionicons name="arrow-back" size={20} color={colors.white} />
                        </TouchableOpacity>

                        <View style={styles.securePill}>
                            <Ionicons name="shield-checkmark-outline" size={14} color={colors.white} />
                            <Text style={styles.securePillText}>Razorpay Secured</Text>
                        </View>
                    </View>

                    <Text style={styles.headerTitle}>Subscription Plans</Text>
                    <Text style={styles.headerSub}>
                        Manage your store subscription or upgrade seamlessly
                    </Text>
                </LinearGradient>
            </Animated.View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadPlans({ isRefresh: true })}
                        tintColor={colors.primary}
                    />
                }
            >
                {currentPlan ? (
                    <Animated.View style={[styles.summaryCard, { opacity: fadeAnim }]}>
                        <View style={styles.summaryTopRow}>
                            <View style={{ flex: 1, marginRight: 10 }}>
                                <Text style={styles.summaryOverline}>CURRENT SUBSCRIPTION</Text>
                                <Text style={styles.summaryPlanName}>
                                    {currentPlan.plan_name || 'Plan'}
                                </Text>
                            </View>
                            <View style={styles.summaryBadgesCol}>
                                <View style={[styles.statusChip, { backgroundColor: statusBadgeBg }]}>
                                    <Text style={[styles.statusChipText, { color: statusBadgeText }]}>
                                        {statusLabel}
                                    </Text>
                                </View>
                                <View style={styles.daysLeftPill}>
                                    <Ionicons name="time-outline" size={12} color={colors.primary} />
                                    <Text style={styles.daysLeftPillText}>
                                        {isExpired ? '0d left' : `${daysLeft}d left`}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        {currentPlan.message ? (
                            <Text style={styles.summaryMessage}>{currentPlan.message}</Text>
                        ) : null}

                        <View style={styles.summaryStatsRow}>
                            <View style={styles.summaryStatBox}>
                                <Text style={styles.summaryStatLabel}>Start Date</Text>
                                <Text style={styles.summaryStatDateValue}>
                                    {startFormatted.datePart}
                                </Text>
                                {startFormatted.timePart ? (
                                    <Text style={styles.summaryStatTimeValue}>
                                        {startFormatted.timePart}
                                    </Text>
                                ) : null}
                            </View>
                            <View style={styles.summaryStatBox}>
                                <Text style={styles.summaryStatLabel}>Valid Until</Text>
                                <Text style={styles.summaryStatDateValue}>
                                    {endFormatted.datePart}
                                </Text>
                                {endFormatted.timePart ? (
                                    <Text style={styles.summaryStatTimeValue}>
                                        {endFormatted.timePart}
                                    </Text>
                                ) : null}
                            </View>
                        </View>

                        {!canPurchase && currentPlan.purchase_locked_message ? (
                            <View style={styles.lockBanner}>
                                <Ionicons name="lock-closed-outline" size={16} color={colors.primary} />
                                <Text style={styles.lockBannerText}>
                                    {currentPlan.purchase_locked_message}
                                </Text>
                            </View>
                        ) : null}
                    </Animated.View>
                ) : null}

                {loading && plans.length === 0 ? (
                    <View style={styles.stateBox}>
                        <ActivityIndicator size="large" color={colors.primary} />
                        <Text style={styles.stateSub}>Loading plans...</Text>
                    </View>
                ) : error && plans.length === 0 ? (
                    <View style={styles.stateBox}>
                        <Ionicons name="cloud-offline-outline" size={34} color={colors.error} />
                        <Text style={styles.stateTitle}>Unable to load plans</Text>
                        <Text style={styles.stateSub}>{error}</Text>
                        <TouchableOpacity style={styles.retryBtn} onPress={() => loadPlans()}>
                            <Text style={styles.retryText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : plans.length === 0 ? (
                    <View style={styles.stateBox}>
                        <Ionicons name="pricetags-outline" size={34} color={colors.primary} />
                        <Text style={styles.stateTitle}>No plans available</Text>
                        <Text style={styles.stateSub}>
                            No active subscription plans were found right now.
                        </Text>
                    </View>
                ) : (
                    <View style={styles.plansSection}>
                        <Text style={styles.sectionHeading}>Choose Your Plan</Text>

                        {plans.map((plan) => {
                            const theme = ACCENT_THEMES[plan.accent] || ACCENT_THEMES.monthly;
                            const isCurrentActive =
                                !isExpired &&
                                !isTrial &&
                                activePlanCode === String(plan.code || '').toLowerCase();
                            const isBuying = buyingCode === plan.code;
                            const disabled = isBuying || verifying || !canPurchase;

                            return (
                                <Animated.View
                                    key={plan.code || String(plan.id)}
                                    style={[
                                        styles.planCard,
                                        theme.highlight && styles.planCardHighlighted,
                                        isCurrentActive && styles.planCardActive,
                                        { opacity: fadeAnim },
                                    ]}
                                >
                                    <View style={styles.planTopRow}>
                                        <View style={styles.planTitleWrap}>
                                            <View style={[styles.planIconWrap, { backgroundColor: theme.badgeBg }]}>
                                                <Ionicons name={theme.icon} size={20} color={theme.badgeText} />
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.planName}>{plan.name}</Text>
                                                <Text style={styles.planDuration}>
                                                    {plan.duration_label || `${plan.duration_days} Days`}
                                                </Text>
                                            </View>
                                        </View>

                                        {isCurrentActive ? (
                                            <View style={[styles.tagPill, { backgroundColor: '#DCFCE7' }]}>
                                                <Text style={[styles.tagPillText, { color: '#15803D' }]}>
                                                    Active
                                                </Text>
                                            </View>
                                        ) : plan.tag ? (
                                            <View style={[styles.tagPill, { backgroundColor: theme.badgeBg }]}>
                                                <Text style={[styles.tagPillText, { color: theme.badgeText }]}>
                                                    {plan.tag}
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>

                                    <View style={styles.priceRow}>
                                        <Text style={styles.priceValue}>
                                            {formatPriceWhole(plan.price)}
                                        </Text>
                                        <Text style={styles.priceSuffix}>
                                            {' '}/ {plan.duration_label || `${plan.duration_days} days`}
                                        </Text>
                                    </View>

                                    {Array.isArray(plan.features) && plan.features.length > 0 ? (
                                        <View style={styles.featureList}>
                                            {plan.features.map((feat, idx) => (
                                                <View key={`${plan.code}-f-${idx}`} style={styles.featureItem}>
                                                    <Ionicons
                                                        name="checkmark-circle"
                                                        size={17}
                                                        color={colors.success}
                                                    />
                                                    <Text style={styles.featureText}>{feat}</Text>
                                                </View>
                                            ))}
                                        </View>
                                    ) : null}

                                    <TouchableOpacity
                                        activeOpacity={0.85}
                                        disabled={disabled}
                                        onPress={() => handleBuyPress(plan)}
                                        style={[
                                            styles.buyBtnWrap,
                                            disabled && !isBuying && styles.buyBtnDisabled,
                                        ]}
                                    >
                                        <LinearGradient
                                            colors={
                                                disabled && !isBuying
                                                    ? ['#94A3B8', '#94A3B8']
                                                    : theme.gradient
                                            }
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.buyBtn}
                                        >
                                            {isBuying ? (
                                                <ActivityIndicator size="small" color={colors.white} />
                                            ) : (
                                                <>
                                                    <Text style={styles.buyBtnText}>
                                                        {isCurrentActive
                                                            ? 'Current Active Plan'
                                                            : !canPurchase
                                                                ? 'Available After Expiry'
                                                                : `Pay ${formatPriceWhole(plan.price)} with Razorpay`}
                                                    </Text>
                                                    {canPurchase ? (
                                                        <Ionicons
                                                            name="arrow-forward"
                                                            size={18}
                                                            color={colors.white}
                                                        />
                                                    ) : null}
                                                </>
                                            )}
                                        </LinearGradient>
                                    </TouchableOpacity>
                                </Animated.View>
                            );
                        })}
                    </View>
                )}
            </ScrollView>

            {verifying ? (
                <View style={styles.verifyingOverlay}>
                    <View style={styles.verifyingCard}>
                        <ActivityIndicator size="large" color={colors.primary} />
                        <Text style={styles.verifyingTitle}>Verifying Payment...</Text>
                        <Text style={styles.verifyingSub}>
                            Activating your FilterBook subscription, please do not close the app.
                        </Text>
                    </View>
                </View>
            ) : null}

            <RazorpayCheckoutModal
                visible={Boolean(checkoutPayload)}
                checkoutPayload={checkoutPayload}
                onSuccess={handleRazorpaySuccess}
                onCancel={handleRazorpayCancel}
                onFailure={handleRazorpayFailure}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
        paddingHorizontal: 20,
        paddingBottom: 24,
        borderBottomLeftRadius: 30,
        borderBottomRightRadius: 30,
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    backBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    securePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.18)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },
    securePillText: {
        color: colors.white,
        fontSize: 12,
        fontFamily: fonts.semiBold,
    },
    headerTitle: {
        color: colors.white,
        fontSize: 25,
        fontFamily: fonts.extraBold,
    },
    headerSub: {
        color: 'rgba(255,255,255,0.85)',
        fontSize: 13,
        fontFamily: fonts.medium,
        marginTop: 4,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 40,
    },
    summaryCard: {
        backgroundColor: colors.white,
        borderRadius: 22,
        padding: 18,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#DCE8FA',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 12,
        elevation: 3,
    },
    summaryTopRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
    },
    summaryBadgesCol: {
        alignItems: 'flex-end',
        gap: 6,
    },
    daysLeftPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#DBEAFE',
    },
    daysLeftPillText: {
        fontSize: 11,
        fontFamily: fonts.bold,
        color: colors.primary,
    },
    summaryOverline: {
        fontSize: 11,
        fontFamily: fonts.bold,
        color: colors.muted,
        letterSpacing: 0.6,
    },
    summaryPlanName: {
        fontSize: 20,
        fontFamily: fonts.extraBold,
        color: colors.text,
        marginTop: 2,
    },
    statusChip: {
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderRadius: 12,
    },
    statusChipText: {
        fontSize: 12,
        fontFamily: fonts.bold,
    },
    summaryMessage: {
        marginTop: 10,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: fonts.regular,
        color: colors.muted,
    },
    summaryStatsRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 14,
    },
    summaryStatBox: {
        flex: 1,
        backgroundColor: '#F4F8FF',
        borderRadius: 14,
        paddingVertical: 11,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: '#E2ECFA',
    },
    summaryStatLabel: {
        fontSize: 11,
        fontFamily: fonts.medium,
        color: colors.muted,
    },
    summaryStatDateValue: {
        fontSize: 14,
        fontFamily: fonts.extraBold,
        color: colors.text,
        marginTop: 4,
    },
    summaryStatTimeValue: {
        fontSize: 11.5,
        fontFamily: fonts.semiBold,
        color: colors.primary,
        marginTop: 2,
    },
    lockBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
        padding: 11,
        borderRadius: 12,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    lockBannerText: {
        flex: 1,
        fontSize: 12,
        lineHeight: 17,
        fontFamily: fonts.semiBold,
        color: colors.primaryDark,
    },
    plansSection: {
        gap: 14,
    },
    sectionHeading: {
        fontSize: 17,
        fontFamily: fonts.bold,
        color: colors.text,
        marginBottom: 2,
    },
    planCard: {
        backgroundColor: colors.white,
        borderRadius: 22,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E6EEF8',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 2,
    },
    planCardHighlighted: {
        borderColor: colors.primaryLight,
        borderWidth: 1.5,
    },
    planCardActive: {
        borderColor: '#22C55E',
        borderWidth: 1.5,
    },
    planTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    planTitleWrap: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    planIconWrap: {
        width: 42,
        height: 42,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    planName: {
        fontSize: 17,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    planDuration: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 2,
    },
    tagPill: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 10,
    },
    tagPillText: {
        fontSize: 11,
        fontFamily: fonts.bold,
    },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        marginTop: 16,
        marginBottom: 14,
    },
    priceValue: {
        fontSize: 30,
        fontFamily: fonts.extraBold,
        color: colors.primaryDark,
    },
    priceSuffix: {
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.muted,
    },
    featureList: {
        gap: 8,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
        marginBottom: 16,
    },
    featureItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
    },
    featureText: {
        flex: 1,
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.text,
    },
    buyBtnWrap: {
        borderRadius: 14,
        overflow: 'hidden',
    },
    buyBtnDisabled: {
        opacity: 0.75,
    },
    buyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        paddingHorizontal: 18,
    },
    buyBtnText: {
        color: colors.white,
        fontSize: 15,
        fontFamily: fonts.bold,
    },
    stateBox: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 54,
        paddingHorizontal: 24,
        gap: 10,
    },
    stateTitle: {
        fontSize: 17,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    stateSub: {
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.muted,
        textAlign: 'center',
    },
    retryBtn: {
        marginTop: 6,
        paddingHorizontal: 22,
        paddingVertical: 10,
        borderRadius: 18,
        backgroundColor: colors.primary,
    },
    retryText: {
        color: colors.white,
        fontSize: 13,
        fontFamily: fonts.bold,
    },
    verifyingOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
    },
    verifyingCard: {
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 24,
        width: '100%',
        maxWidth: 320,
        alignItems: 'center',
        gap: 10,
    },
    verifyingTitle: {
        fontSize: 16,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    verifyingSub: {
        fontSize: 13,
        fontFamily: fonts.regular,
        color: colors.muted,
        textAlign: 'center',
        lineHeight: 19,
    },
});
