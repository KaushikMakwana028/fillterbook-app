import React, { useCallback, useEffect, useState } from 'react';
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
        badgeBg: '#EFF6FF',
        badgeBorder: '#BFDBFE',
        badgeText: '#1D4ED8',
        icon: 'flash',
        gradient: ['#1D4ED8', '#2563EB'],
        tint: '#F8FAFF',
        highlight: false,
    },
    'half-yearly': {
        badgeBg: '#FEF3C7',
        badgeBorder: '#FDE68A',
        badgeText: '#B45309',
        icon: 'sparkles',
        gradient: ['#062F66', '#0B5CAD', '#1976D2'],
        tint: '#F4F8FF',
        highlight: true,
    },
    yearly: {
        badgeBg: '#ECFDF5',
        badgeBorder: '#A7F3D0',
        badgeText: '#047857',
        icon: 'trophy',
        gradient: ['#065F46', '#059669'],
        tint: '#F2FCF7',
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

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));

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
    const totalDurationDays = Math.max(daysLeft || 0, Number(currentPlan?.subscription?.duration_days || (isTrial ? 14 : 30)));
    const progressPercent = isExpired
        ? 0
        : Math.max(6, Math.min(100, Math.round((daysLeft / totalDurationDays) * 100)));

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                <LinearGradient
                    colors={[colors.primaryDark, '#0B4994', colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 14 }]}
                >
                    <View style={styles.headerDecorCircleLarge} />
                    <View style={styles.headerDecorCircleSmall} />

                    <View style={styles.headerTopRow}>
                        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                            <Ionicons name="arrow-back" size={20} color={colors.white} />
                        </TouchableOpacity>

                        <View style={styles.securePill}>
                            <Ionicons name="shield-checkmark" size={14} color="#A7F3D0" />
                            <Text style={styles.securePillText}>Razorpay Secured</Text>
                        </View>
                    </View>

                    <Text style={styles.headerTitle}>Subscription Plans</Text>
                    <Text style={styles.headerSub}>
                        Keep your FilterBook store unlocked with automated reminders, billing & customer tracking
                    </Text>

                    <View style={styles.trustRow}>
                        <View style={styles.trustChip}>
                            <Ionicons name="flash" size={12} color="#FDE68A" />
                            <Text style={styles.trustChipText}>Instant Unlock</Text>
                        </View>
                        <View style={styles.trustChip}>
                            <Ionicons name="card-outline" size={12} color="#BAE6FD" />
                            <Text style={styles.trustChipText}>UPI / Cards / Netbanking</Text>
                        </View>
                    </View>
                </LinearGradient>
            </Animated.View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 28 }]}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadPlans({ isRefresh: true })}
                        tintColor={colors.primary}
                    />
                }
            >
                {currentPlan ? (
                    <Animated.View style={[styles.summaryCard, isExpired && styles.summaryCardExpired, { opacity: fadeAnim }]}>
                        <View style={styles.summaryTopRow}>
                            <View style={styles.summaryTitleGroup}>
                                <View style={[styles.summaryEmblem, { backgroundColor: statusBadgeBg }]}>
                                    <Ionicons
                                        name={isExpired ? 'alert-circle' : isTrial ? 'hourglass' : 'shield-checkmark'}
                                        size={20}
                                        color={statusBadgeText}
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.summaryOverline}>CURRENT SUBSCRIPTION</Text>
                                    <Text style={styles.summaryPlanName} numberOfLines={1}>
                                        {currentPlan.plan_name || 'Plan'}
                                    </Text>
                                </View>
                            </View>
                            <View style={styles.summaryBadgesCol}>
                                <View style={[styles.statusChip, { backgroundColor: statusBadgeBg }]}>
                                    <View style={[styles.statusDot, { backgroundColor: statusBadgeText }]} />
                                    <Text style={[styles.statusChipText, { color: statusBadgeText }]}>
                                        {statusLabel}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        <View style={styles.progressWrap}>
                            <View style={styles.progressHeader}>
                                <Text style={styles.progressLabel}>Validity Progress</Text>
                                <Text style={[styles.progressDaysText, isExpired && { color: '#B91C1C' }]}>
                                    {isExpired ? 'Expired (0 days left)' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} remaining`}
                                </Text>
                            </View>
                            <View style={styles.progressTrack}>
                                <LinearGradient
                                    colors={isExpired ? ['#EF4444', '#DC2626'] : isTrial ? ['#F59E0B', '#D97706'] : ['#10B981', '#059669']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={[styles.progressFill, { width: `${progressPercent}%` }]}
                                />
                            </View>
                        </View>

                        {currentPlan.message ? (
                            <Text style={styles.summaryMessage}>{currentPlan.message}</Text>
                        ) : null}

                        <View style={styles.summaryStatsRow}>
                            <View style={styles.summaryStatBox}>
                                <View style={styles.statLabelRow}>
                                    <Ionicons name="calendar-outline" size={13} color={colors.primary} />
                                    <Text style={styles.summaryStatLabel}>Started On</Text>
                                </View>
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
                                <View style={styles.statLabelRow}>
                                    <Ionicons name="checkmark-done-circle-outline" size={13} color={isExpired ? '#DC2626' : '#059669'} />
                                    <Text style={styles.summaryStatLabel}>Valid Until</Text>
                                </View>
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
                                <Ionicons name="lock-closed" size={15} color={colors.primary} />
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
                        <View style={styles.sectionHeaderRow}>
                            <Text style={styles.sectionHeading}>Choose Your Plan</Text>
                            <Text style={styles.sectionHint}>All features included</Text>
                        </View>

                        {plans.map((plan) => {
                            const theme = ACCENT_THEMES[plan.accent] || ACCENT_THEMES.monthly;
                            const isCurrentActive =
                                !isExpired &&
                                !isTrial &&
                                activePlanCode === String(plan.code || '').toLowerCase();
                            const isBuying = buyingCode === plan.code;
                            const disabled = isBuying || verifying || !canPurchase;
                            const days = Number(plan.duration_days || 30);
                            const approxMonths = Math.max(1, Math.round(days / 30));
                            const perMonth = approxMonths > 1 ? Math.round(Number(plan.price || 0) / approxMonths) : 0;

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
                                    {theme.highlight || plan.tag ? (
                                        <View style={[styles.planRibbon, { backgroundColor: isCurrentActive ? '#ECFDF5' : theme.badgeBg }]}>
                                            <Ionicons
                                                name={isCurrentActive ? 'checkmark-circle' : theme.icon}
                                                size={13}
                                                color={isCurrentActive ? '#059669' : theme.badgeText}
                                            />
                                            <Text style={[styles.planRibbonText, { color: isCurrentActive ? '#059669' : theme.badgeText }]}>
                                                {isCurrentActive ? 'CURRENTLY ACTIVE PLAN' : String(plan.tag || 'RECOMMENDED').toUpperCase()}
                                            </Text>
                                        </View>
                                    ) : null}

                                    <View style={styles.planBody}>
                                        <View style={styles.planTopRow}>
                                            <View style={styles.planTitleWrap}>
                                                <LinearGradient
                                                    colors={theme.gradient}
                                                    start={{ x: 0, y: 0 }}
                                                    end={{ x: 1, y: 1 }}
                                                    style={styles.planIconWrap}
                                                >
                                                    <Ionicons name={theme.icon} size={20} color={colors.white} />
                                                </LinearGradient>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.planName}>{plan.name}</Text>
                                                    <Text style={styles.planDuration}>
                                                        {plan.duration_label || `${days} Days Full Access`}
                                                    </Text>
                                                </View>
                                            </View>

                                            {perMonth > 0 ? (
                                                <View style={styles.perMonthPill}>
                                                    <Text style={styles.perMonthText}>
                                                        ~{formatPriceWhole(perMonth)}/mo
                                                    </Text>
                                                </View>
                                            ) : null}
                                        </View>

                                        <View style={[styles.priceCardBox, { backgroundColor: theme.tint }]}>
                                            <View style={styles.priceRow}>
                                                <Text style={styles.priceValue}>
                                                    {formatPriceWhole(plan.price)}
                                                </Text>
                                                <Text style={styles.priceSuffix}>
                                                    {' '}/ {plan.duration_label || `${days} days`}
                                                </Text>
                                            </View>
                                            <Text style={styles.priceSubNote}>One-time payment • No auto-debit</Text>
                                        </View>

                                        {Array.isArray(plan.features) && plan.features.length > 0 ? (
                                            <View style={styles.featureList}>
                                                {plan.features.map((feat, idx) => (
                                                    <View key={`${plan.code}-f-${idx}`} style={styles.featureItem}>
                                                        <View style={styles.featureIconCircle}>
                                                            <Ionicons
                                                                name="checkmark"
                                                                size={12}
                                                                color="#059669"
                                                            />
                                                        </View>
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
                                                !disabled && styles.buyBtnShadow,
                                                disabled && !isBuying && styles.buyBtnDisabled,
                                            ]}
                                        >
                                            <LinearGradient
                                                colors={
                                                    isCurrentActive
                                                        ? ['#059669', '#10B981']
                                                        : disabled && !isBuying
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
                                                        {isCurrentActive ? (
                                                            <Ionicons name="checkmark-circle" size={18} color={colors.white} />
                                                        ) : !canPurchase ? (
                                                            <Ionicons name="lock-closed-outline" size={17} color={colors.white} />
                                                        ) : (
                                                            <Ionicons name="shield-checkmark-outline" size={17} color={colors.white} />
                                                        )}
                                                        <Text style={styles.buyBtnText}>
                                                            {isCurrentActive
                                                                ? 'Current Active Plan'
                                                                : !canPurchase
                                                                    ? 'Available After Expiry'
                                                                    : `Pay ${formatPriceWhole(plan.price)} Securely`}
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
                                    </View>
                                </Animated.View>
                            );
                        })}

                        <View style={styles.footerSecureCard}>
                            <Ionicons name="lock-closed" size={15} color={colors.primary} />
                            <Text style={styles.footerSecureText}>
                                256-bit SSL encrypted checkout powered by Razorpay. Plan activates immediately after payment.
                            </Text>
                        </View>
                    </View>
                )}
            </ScrollView>

            {verifying ? (
                <View style={styles.verifyingOverlay}>
                    <View style={styles.verifyingCard}>
                        <View style={styles.verifyingIconBadge}>
                            <Ionicons name="shield-checkmark" size={26} color={colors.primary} />
                        </View>
                        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 4 }} />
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
        paddingBottom: 26,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
        overflow: 'hidden',
    },
    headerDecorCircleLarge: {
        position: 'absolute',
        width: 210,
        height: 210,
        borderRadius: 105,
        backgroundColor: 'rgba(255,255,255,0.06)',
        top: -70,
        right: -50,
    },
    headerDecorCircleSmall: {
        position: 'absolute',
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: 'rgba(255,255,255,0.05)',
        bottom: -40,
        left: -20,
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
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
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },
    securePillText: {
        color: colors.white,
        fontSize: 12,
        fontFamily: fonts.bold,
    },
    headerTitle: {
        color: colors.white,
        fontSize: 26,
        fontFamily: fonts.extraBold,
        letterSpacing: -0.3,
    },
    headerSub: {
        color: 'rgba(255,255,255,0.88)',
        fontSize: 13,
        lineHeight: 19,
        fontFamily: fonts.medium,
        marginTop: 5,
    },
    trustRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 14,
    },
    trustChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.14)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    trustChipText: {
        color: colors.white,
        fontSize: 11.5,
        fontFamily: fonts.semiBold,
    },
    scrollContent: {
        padding: 18,
    },
    summaryCard: {
        backgroundColor: colors.white,
        borderRadius: 24,
        padding: 18,
        marginBottom: 22,
        borderWidth: 1,
        borderColor: '#DCE8FA',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.08,
        shadowRadius: 14,
        elevation: 4,
    },
    summaryCardExpired: {
        borderColor: '#FECACA',
    },
    summaryTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    summaryTitleGroup: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    summaryEmblem: {
        width: 42,
        height: 42,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    summaryBadgesCol: {
        alignItems: 'flex-end',
    },
    summaryOverline: {
        fontSize: 10.5,
        fontFamily: fonts.bold,
        color: colors.muted,
        letterSpacing: 0.7,
    },
    summaryPlanName: {
        fontSize: 18.5,
        fontFamily: fonts.extraBold,
        color: colors.text,
        marginTop: 1,
    },
    statusChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderRadius: 999,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    statusChipText: {
        fontSize: 11.5,
        fontFamily: fonts.bold,
    },
    progressWrap: {
        marginTop: 15,
        backgroundColor: '#F8FAFF',
        padding: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E5EEFC',
    },
    progressHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 7,
    },
    progressLabel: {
        fontSize: 11.5,
        fontFamily: fonts.semiBold,
        color: colors.muted,
    },
    progressDaysText: {
        fontSize: 12,
        fontFamily: fonts.bold,
        color: colors.primaryDark,
    },
    progressTrack: {
        height: 7,
        borderRadius: 999,
        backgroundColor: '#E2E8F0',
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 999,
    },
    summaryMessage: {
        marginTop: 11,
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
        borderRadius: 15,
        paddingVertical: 11,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: '#E2ECFA',
    },
    statLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    summaryStatLabel: {
        fontSize: 11,
        fontFamily: fonts.semiBold,
        color: colors.muted,
    },
    summaryStatDateValue: {
        fontSize: 14,
        fontFamily: fonts.extraBold,
        color: colors.text,
        marginTop: 5,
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
        borderRadius: 13,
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
        gap: 16,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 2,
    },
    sectionHeading: {
        fontSize: 18,
        fontFamily: fonts.extraBold,
        color: colors.text,
    },
    sectionHint: {
        fontSize: 12,
        fontFamily: fonts.semiBold,
        color: colors.primary,
    },
    planCard: {
        backgroundColor: colors.white,
        borderRadius: 24,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#E2ECFA',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.06,
        shadowRadius: 14,
        elevation: 3,
    },
    planCardHighlighted: {
        borderColor: colors.primaryLight,
        borderWidth: 1.8,
        shadowOpacity: 0.12,
        elevation: 5,
    },
    planCardActive: {
        borderColor: '#10B981',
        borderWidth: 1.8,
    },
    planRibbon: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 7,
        paddingHorizontal: 14,
    },
    planRibbonText: {
        fontSize: 11,
        fontFamily: fonts.extraBold,
        letterSpacing: 0.7,
    },
    planBody: {
        padding: 18,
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
        width: 44,
        height: 44,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    planName: {
        fontSize: 17.5,
        fontFamily: fonts.extraBold,
        color: colors.text,
    },
    planDuration: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 2,
    },
    perMonthPill: {
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#DBEAFE',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 10,
    },
    perMonthText: {
        fontSize: 11.5,
        fontFamily: fonts.bold,
        color: colors.primaryDark,
    },
    priceCardBox: {
        marginTop: 15,
        marginBottom: 14,
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: 'rgba(11, 92, 173, 0.08)',
    },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    priceValue: {
        fontSize: 31,
        fontFamily: fonts.extraBold,
        color: colors.primaryDark,
    },
    priceSuffix: {
        fontSize: 13.5,
        fontFamily: fonts.semiBold,
        color: colors.muted,
    },
    priceSubNote: {
        fontSize: 11,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 3,
    },
    featureList: {
        gap: 9,
        marginBottom: 18,
    },
    featureItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    featureIconCircle: {
        width: 21,
        height: 21,
        borderRadius: 10.5,
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    featureText: {
        flex: 1,
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.text,
        lineHeight: 18,
    },
    buyBtnWrap: {
        borderRadius: 16,
        overflow: 'hidden',
    },
    buyBtnShadow: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.24,
        shadowRadius: 10,
        elevation: 4,
    },
    buyBtnDisabled: {
        opacity: 0.78,
    },
    buyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 15,
        paddingHorizontal: 18,
    },
    buyBtnText: {
        color: colors.white,
        fontSize: 15,
        fontFamily: fonts.bold,
        letterSpacing: 0.2,
    },
    footerSecureCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#EFF6FF',
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#DBEAFE',
        marginTop: 2,
    },
    footerSecureText: {
        flex: 1,
        fontSize: 12,
        lineHeight: 17,
        fontFamily: fonts.medium,
        color: colors.primaryDark,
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
        backgroundColor: 'rgba(15, 23, 42, 0.58)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
    },
    verifyingCard: {
        backgroundColor: colors.white,
        borderRadius: 24,
        padding: 26,
        width: '100%',
        maxWidth: 320,
        alignItems: 'center',
        gap: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.2,
        shadowRadius: 20,
        elevation: 8,
    },
    verifyingIconBadge: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    verifyingTitle: {
        fontSize: 17,
        fontFamily: fonts.extraBold,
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
