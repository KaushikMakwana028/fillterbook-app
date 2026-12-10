import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    AppState,
    View,
    Text,
    ScrollView,
    StyleSheet,
    Animated,
    TouchableOpacity,
    Dimensions,
    RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { useAuth } from '../context/AuthContext';
import { appAlert } from '../context/AlertContext';
import { fetchDashboard } from '../services/homeService';
import {
    canUseRemotePush,
    ensureNotificationPermissionsAndChannel,
    isRemotePushRegistered,
    registerDevicePushToken,
    subscribeToNewNotificationAlerts,
    syncScheduledLocalNotifications,
} from '../services/pushNotificationHelper';

const { width } = Dimensions.get('window');
const CARD_MARGIN = 10;
// Calculate card width for 2 columns
const CARD_WIDTH = (width - 40 - CARD_MARGIN) / 2;

// Fixed height for the chart bars area
const CHART_HEIGHT = 160;

const QUICK_ACTIONS = [
    { id: '1', label: 'Add customer', icon: 'person-add-outline', route: 'Customers', color: '#3B82F6', bg: '#EFF6FF' },
    { id: '2', label: 'New order', icon: 'cart-outline', route: 'OrderForm', color: '#10B981', bg: '#ECFDF5' },
    { id: '3', label: 'Log complaint', icon: 'warning-outline', route: 'ComplaintForm', color: '#F59E0B', bg: '#FFFBEB' },
    { id: '4', label: 'Schedule service', icon: 'calendar-outline', route: 'Services', color: '#8B5CF6', bg: '#F5F3FF' },
];

const DEFAULT_MONTHS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
};

const formatRupeeShort = (value) => {
    const num = Math.round(Number(value) || 0);
    if (num >= 100000) return `₹${(num / 100000).toFixed(1).replace(/\.0$/, '')}L`;
    if (num >= 1000) return `₹${Math.round(num / 1000)}k`;
    return `₹${num}`;
};

const getSixMonthChart = (monthlyChart) => {
    const list = Array.isArray(monthlyChart) ? monthlyChart : [];
    if (list.length === 0) {
        const year = new Date().getFullYear();
        return DEFAULT_MONTHS.map((m, idx) => ({
            month: m,
            year_month: `${year}-${String(idx + 7).padStart(2, '0')}`,
            orders: 0,
            revenue: 0,
        }));
    }

    const normalized = list.map((item) => ({
        month: item.month || '',
        year_month: item.year_month || '',
        orders: Number(item.orders) || 0,
        revenue: Number(item.revenue) || 0,
    }));

    if (normalized.length <= 6) {
        return normalized;
    }

    const currentYm = new Date().toISOString().slice(0, 7);
    const currentIdx = normalized.findIndex((m) => m.year_month === currentYm);
    if (currentIdx >= 0) {
        const start = Math.max(0, Math.min(currentIdx - 5, normalized.length - 6));
        return normalized.slice(start, start + 6);
    }

    return normalized.slice(-6);
};

const getComplaintStatusColor = (status, label) => {
    const text = String(label || '').toLowerCase();
    if (status === 0 || status === 2 || text.includes('resolved') || text.includes('solved') || text.includes('completed')) {
        return '#10B981';
    }
    if (status === 3 || text.includes('reject')) {
        return '#EF4444';
    }
    return '#F59E0B';
};

export default function HomeScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { user: authUser, clearSession, planExpired, planStatus, refreshPlanStatus, logout } = useAuth();
    const [selectedBar, setSelectedBar] = useState(0);
    const [dashboard, setDashboard] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const requestedPermissionUserRef = useRef(0);
    const hasLoadedDashboardRef = useRef(false);
    const dashboardInFlightRef = useRef(false);

    // Animation values
    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));
    const [staggerAnims] = useState(() => Array.from({ length: 10 }, () => new Animated.Value(0)));

    // Chart bar animations (6 visible bars)
    const [barAnims] = useState(() => Array.from({ length: 6 }, () => new Animated.Value(0)));

    const animateBars = useCallback(() => {
        barAnims.forEach((anim) => anim.setValue(0));
        Animated.stagger(
            100,
            barAnims.map((anim) =>
                Animated.spring(anim, { toValue: 1, friction: 6, tension: 40, useNativeDriver: false })
            )
        ).start();
    }, [barAnims]);

    useEffect(() => {
        // 1. Initial fade and slide
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();

        // 2. Stagger the cards
        Animated.stagger(
            60,
            staggerAnims.map((anim) =>
                Animated.spring(anim, { toValue: 1, friction: 7, tension: 50, useNativeDriver: true })
            )
        ).start();

        // 3. Animate the chart bars growing up (must be native driver: false for height)
        animateBars();
    }, []);

    const loadDashboard = useCallback(async (isRefresh = false) => {
        if (!isRefresh && dashboardInFlightRef.current) {
            return;
        }
        dashboardInFlightRef.current = true;
        if (isRefresh) setRefreshing(true);

        try {
            const res = await fetchDashboard();
            const data = res?.data || null;
            if (data) {
                const isFirstLoad = !hasLoadedDashboardRef.current;
                hasLoadedDashboardRef.current = true;
                setDashboard(data);
                syncScheduledLocalNotifications().catch(() => {});

                if (isFirstLoad || isRefresh) {
                    const sixMonths = getSixMonthChart(data.monthly_chart);
                    let bestIdx = sixMonths.length - 1;
                    let maxRev = -1;
                    sixMonths.forEach((item, idx) => {
                        if (item.revenue > maxRev) {
                            maxRev = item.revenue;
                            bestIdx = idx;
                        }
                    });
                    if (bestIdx >= 0) setSelectedBar(bestIdx);
                    animateBars();
                }
            }
        } catch (err) {
            if (err?.isStaleSession) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            console.warn('Dashboard load error:', err?.message || err);
        } finally {
            dashboardInFlightRef.current = false;
            if (isRefresh) setRefreshing(false);
        }
    }, [animateBars, clearSession]);

    useFocusEffect(
        useCallback(() => {
            loadDashboard(false);
            refreshPlanStatus?.();

            const autoPollTimer = setInterval(() => {
                if (AppState.currentState === 'active') {
                    loadDashboard(false);
                    refreshPlanStatus?.();
                }
            }, 12000);

            const appStateSub = AppState.addEventListener('change', (nextState) => {
                if (nextState === 'active') {
                    loadDashboard(false);
                    refreshPlanStatus?.();
                }
            });

            const currentUserId = Number(authUser?.id || 0);
            let cancelled = false;
            let timerId = null;

            if (currentUserId) {
                if (requestedPermissionUserRef.current === currentUserId) {
                    if (canUseRemotePush() && !isRemotePushRegistered()) {
                        registerDevicePushToken('', { requestPermission: false });
                    }
                } else {
                    timerId = setTimeout(async () => {
                        if (cancelled) return;
                        requestedPermissionUserRef.current = currentUserId;
                        try {
                            const granted = await ensureNotificationPermissionsAndChannel({ promptIfMissing: true });
                            if (!cancelled && granted) {
                                if (canUseRemotePush()) {
                                    await registerDevicePushToken('', { requestPermission: false });
                                }
                                syncScheduledLocalNotifications().catch(() => {});
                            }
                        } catch {
                            // Never crash HomeScreen on permission prompt failure
                        }
                    }, 300);
                }
            }

            return () => {
                cancelled = true;
                if (timerId) clearTimeout(timerId);
                clearInterval(autoPollTimer);
                appStateSub?.remove();
            };
        }, [authUser?.id, loadDashboard, refreshPlanStatus])
    );

    useEffect(() => {
        const sub = Notifications.addNotificationReceivedListener(() => {
            loadDashboard(false);
        });
        const unsubAlerts = subscribeToNewNotificationAlerts(() => {
            loadDashboard(false);
        });
        return () => {
            sub.remove();
            unsubAlerts();
        };
    }, [loadDashboard]);

    const guardedNavigate = useCallback(
        (routeName, params) => {
            if (!routeName) return;
            if (planExpired && routeName !== 'Plans') {
                appAlert(
                    'Plan Expired',
                    'Your subscription plan has expired. Please buy a plan to access this section and view notifications.',
                    [
                        { text: 'Later', style: 'cancel' },
                        { text: 'Buy Plan', onPress: () => navigation.navigate('Plans') },
                    ],
                    { type: 'warning' }
                );
                return;
            }
            if (params !== undefined) {
                navigation.navigate(routeName, params);
            } else {
                navigation.navigate(routeName);
            }
        },
        [navigation, planExpired]
    );

    const handleExpiredLogout = useCallback(() => {
        appAlert(
            'Log Out',
            'Are you sure you want to log out of FilterBook?',
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Log Out', style: 'destructive', onPress: () => logout() },
            ]
        );
    }, [logout]);

    const summary = dashboard?.summary || {};
    const userName = dashboard?.user?.name || authUser?.name || 'User';
    const todayServices = Number(summary.today_services ?? 0);
    const pendingServices = Number(summary.this_month_pending_services ?? 0);
    const unreadNotifications = Number(summary.unread_notifications ?? 0);

    const stats = [
        {
            id: '1',
            label: 'Total customers',
            value: String(summary.customers ?? 0),
            sub: `${summary.this_month_customers ?? 0} added this month`,
            icon: 'people-outline',
            color: '#3B82F6',
        },
        {
            id: '2',
            label: 'Total complaints',
            value: String(summary.total_complaints ?? 0),
            sub: `${summary.complaints ?? 0} open • ${summary.resolved_complaints ?? 0} resolved`,
            icon: 'warning-outline',
            color: '#F59E0B',
        },
        {
            id: '3',
            label: 'Total orders',
            value: String(summary.orders ?? 0),
            sub: `${summary.this_month_orders ?? 0} placed this month`,
            icon: 'cart-outline',
            color: '#10B981',
        },
        {
            id: '4',
            label: 'AMC contracts',
            value: String(summary.amc ?? 0),
            sub: `${summary.active_amc ?? 0} active • ${summary.amc_renewals_due ?? 0} renewals due`,
            icon: 'shield-checkmark-outline',
            color: '#8B5CF6',
        },
    ];

    const chartData = getSixMonthChart(dashboard?.monthly_chart);
    const safeSelectedBar = Math.min(Math.max(selectedBar, 0), Math.max(0, chartData.length - 1));
    const activeBar = chartData[safeSelectedBar] || { month: '', year_month: '', revenue: 0, orders: 0 };
    const maxRevenue = Math.max(...chartData.map((d) => d.revenue), 0);
    const chartScaleMax = maxRevenue > 0 ? maxRevenue : 20000;
    const activeYear = (activeBar.year_month || '').slice(0, 4) || String(new Date().getFullYear());

    const recentComplaints = (Array.isArray(dashboard?.latest_complaints) ? dashboard.latest_complaints : []).map((item) => ({
        rawId: Number(item.id || 0),
        id: `#${item.id}`,
        customer: item.name || 'Customer',
        phone: item.mobile || '-',
        product: item.product_name || 'Product',
        issue: item.issue || item.complain_details || '-',
        status: item.status_label || 'Pending',
        statusColor: getComplaintStatusColor(item.status, item.status_label),
    }));

    const totalComplaintsCount = Number(summary.total_complaints ?? 0);
    const openComplaintsCount = Number(summary.complaints ?? 0);
    const resolvedComplaintsCount = Number(summary.resolved_complaints ?? 0);
    const resolvedRate = totalComplaintsCount > 0
        ? Math.round((resolvedComplaintsCount / totalComplaintsCount) * 100)
        : 0;
    const amcActiveRate = Math.min(100, Math.max(0, Number(summary.amc_active_rate ?? 0)));
    const activeAmcCount = Number(summary.active_amc ?? 0);

    const complaintRingStyle = (() => {
        if (totalComplaintsCount === 0) {
            return { borderColor: colors.border };
        }
        if (openComplaintsCount === 0) {
            return { borderColor: '#10B981' };
        }
        if (resolvedComplaintsCount === 0) {
            return { borderColor: '#EF4444' };
        }
        return {
            borderColor: '#10B981',
            borderTopColor: '#EF4444',
            borderRightColor: openComplaintsCount >= resolvedComplaintsCount ? '#EF4444' : '#10B981',
        };
    })();

    // Helper for staggered cards
    const getStaggerStyle = (index) => ({
        opacity: staggerAnims[index],
        transform: [
            {
                translateY: staggerAnims[index].interpolate({
                    inputRange: [0, 1],
                    outputRange: [20, 0],
                }),
            },
        ],
    });

    return (
        <View style={styles.container}>
            <StatusBar style="light" />
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 40 }}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadDashboard(true)}
                        tintColor={colors.white}
                    />
                }
            >
                {/* --- HEADER --- */}
                <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                    <LinearGradient
                        colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.banner, { paddingTop: insets.top + 20 }]}
                    >
                        <View style={styles.headerRow}>
                            <View style={styles.headerGreetingWrap}>
                                <Text style={styles.helloGreeting} numberOfLines={1}>
                                    {getGreeting()}
                                </Text>
                                <Text
                                    style={styles.hello}
                                    numberOfLines={1}
                                    ellipsizeMode="tail"
                                >
                                    {userName}
                                </Text>
                            </View>
                            <View style={styles.headerActions}>
                                {planExpired ? (
                                    <TouchableOpacity
                                        style={styles.headerIconBtn}
                                        onPress={handleExpiredLogout}
                                    >
                                        <Ionicons name="log-out-outline" size={20} color={colors.white} />
                                    </TouchableOpacity>
                                ) : null}
                                <TouchableOpacity
                                    style={styles.headerIconBtn}
                                    onPress={() => guardedNavigate('Notifications')}
                                >
                                    <Ionicons name="notifications-outline" size={21} color={colors.white} />
                                    {unreadNotifications > 0 ? (
                                        <View style={styles.notificationBadge}>
                                            <Text style={styles.notificationBadgeText}>
                                                {unreadNotifications > 99 ? '99+' : unreadNotifications}
                                            </Text>
                                        </View>
                                    ) : null}
                                </TouchableOpacity>
                            </View>
                        </View>
                        <Text style={styles.helloSub} numberOfLines={2}>
                            {todayServices} service jobs today · {pendingServices} pending services
                        </Text>
                    </LinearGradient>
                </Animated.View>

                {/* --- STATS 2x2 GRID --- */}
                <View style={styles.statsGrid}>
                    {stats.map((s, i) => (
                        <Animated.View key={s.id} style={[styles.statCard, getStaggerStyle(i)]}>
                            <View style={styles.statHeader}>
                                <View style={[styles.statIconWrap, { backgroundColor: s.color + '15' }]}>
                                    <Ionicons name={s.icon} size={18} color={s.color} />
                                </View>
                                <Text style={styles.statLabel} numberOfLines={1}>{s.label}</Text>
                            </View>
                            <Text style={styles.statValue}>{s.value}</Text>
                            <Text style={styles.statSub} numberOfLines={1}>{s.sub}</Text>
                        </Animated.View>
                    ))}
                </View>

                {planExpired ? (
                    <View style={styles.expiredBannerCard}>
                        <View style={styles.expiredBannerRow}>
                            <View style={styles.expiredIconCircle}>
                                <Ionicons name="lock-closed-outline" size={20} color="#B45309" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.expiredTitle}>
                                    {planStatus?.plan_name ? `${planStatus.plan_name} Expired` : 'Subscription Plan Expired'}
                                </Text>
                                <Text style={styles.expiredSub}>
                                    Only Home and Plans are available. Buy a plan to unlock Services, EMI, AMC, Orders & Notifications.
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            activeOpacity={0.85}
                            style={styles.expiredBuyBtn}
                            onPress={() => navigation.navigate('Plans')}
                        >
                            <Ionicons name="sparkles-outline" size={16} color={colors.white} />
                            <Text style={styles.expiredBuyText}>Buy Plan to Unlock</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}

                {/* --- ORDERS & REVENUE CHART --- */}
                <Animated.View style={[styles.card, getStaggerStyle(4)]}>
                    <View style={styles.cardHeader}>
                        <View>
                            <Text style={styles.cardTitle}>Orders & revenue</Text>
                            <Text style={styles.cardSub}>Tap a bar to view details</Text>
                        </View>
                    </View>

                    <View style={styles.chartArea}>
                        {/* Y-Axis Labels */}
                        <View style={styles.chartYAxis}>
                            <Text style={styles.chartAxisText}>{formatRupeeShort(chartScaleMax)}</Text>
                            <Text style={styles.chartAxisText}>{formatRupeeShort((chartScaleMax * 2) / 3)}</Text>
                            <Text style={styles.chartAxisText}>{formatRupeeShort(chartScaleMax / 3)}</Text>
                            <Text style={styles.chartAxisText}>₹0</Text>
                        </View>

                        {/* Animated Bars */}
                        <View style={styles.chartBars}>
                            {chartData.map((data, i) => {
                                const isSelected = safeSelectedBar === i;
                                const targetHeight = chartScaleMax > 0
                                    ? Math.min(CHART_HEIGHT, (data.revenue / chartScaleMax) * CHART_HEIGHT)
                                    : 0;
                                const barAnim = barAnims[i] || barAnims[0];

                                return (
                                    <TouchableOpacity
                                        key={data.year_month || i}
                                        style={styles.barWrap}
                                        activeOpacity={0.8}
                                        onPress={() => setSelectedBar(i)}
                                    >
                                        <Animated.View
                                            style={[
                                                styles.bar,
                                                {
                                                    height: barAnim.interpolate({
                                                        inputRange: [0, 1],
                                                        outputRange: [0, targetHeight] // Animating pixel height
                                                    }),
                                                    backgroundColor: isSelected ? colors.primary : '#DBEAFE'
                                                }
                                            ]}
                                        />
                                        <Text style={[styles.barLabel, isSelected && styles.barLabelActive]}>
                                            {data.month}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    {/* Interactive Info Box (Updates based on selected bar) */}
                    <View style={styles.chartInfoBox}>
                        <View style={styles.chartInfoItem}>
                            <Text style={styles.chartInfoLabel}>Revenue</Text>
                            <Text style={styles.chartInfoValue}>₹{Math.round(activeBar.revenue || 0).toLocaleString('en-IN')}</Text>
                        </View>
                        <View style={styles.chartInfoDivider} />
                        <View style={styles.chartInfoItem}>
                            <Text style={styles.chartInfoLabel}>Orders</Text>
                            <Text style={styles.chartInfoValue}>{activeBar.orders}</Text>
                        </View>
                        <View style={styles.chartInfoDivider} />
                        <View style={styles.chartInfoItem}>
                            <Text style={styles.chartInfoLabel}>Month</Text>
                            <Text style={styles.chartInfoValue}>{activeBar.month} {activeYear}</Text>
                        </View>
                    </View>
                </Animated.View>

                {/* --- COMPLAINTS OVERVIEW --- */}
                <Animated.View style={[styles.card, getStaggerStyle(5)]}>
                    <TouchableOpacity activeOpacity={0.85} onPress={() => guardedNavigate('Complaints')}>
                        <View style={styles.complaintsHeaderRow}>
                            <View>
                                <Text style={styles.cardTitle}>Complaints</Text>
                                <Text style={styles.cardSub}>Resolution status overview</Text>
                            </View>
                            <View style={styles.resolvedRatePill}>
                                <Text style={styles.resolvedRateText}>{resolvedRate}% resolved</Text>
                            </View>
                        </View>

                        <View style={styles.complaintsBody}>
                            <View style={[styles.donut, complaintRingStyle]}>
                                <Text style={styles.donutValue}>{totalComplaintsCount}</Text>
                                <Text style={styles.donutLabel}>total</Text>
                            </View>

                            <View style={styles.complaintsStatsCol}>
                                <View style={[styles.complaintMetricPill, { backgroundColor: '#FEF2F2' }]}>
                                    <View style={styles.metricLeft}>
                                        <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
                                        <Text style={styles.metricLabel}>Open</Text>
                                    </View>
                                    <Text style={[styles.metricValue, { color: '#DC2626' }]}>{openComplaintsCount}</Text>
                                </View>

                                <View style={[styles.complaintMetricPill, { backgroundColor: '#ECFDF5' }]}>
                                    <View style={styles.metricLeft}>
                                        <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
                                        <Text style={styles.metricLabel}>Resolved</Text>
                                    </View>
                                    <Text style={[styles.metricValue, { color: '#059669' }]}>{resolvedComplaintsCount}</Text>
                                </View>
                            </View>
                        </View>
                    </TouchableOpacity>
                </Animated.View>

                {/* --- QUICK ACTIONS --- */}
                <Animated.View style={[styles.card, getStaggerStyle(6)]}>
                    <View style={[styles.cardHeader, { marginBottom: 14 }]}>
                        <View>
                            <Text style={styles.cardTitle}>Quick actions</Text>
                            <Text style={styles.cardSub}>Shortcuts to everyday tasks</Text>
                        </View>
                    </View>

                    <View style={styles.actionsRows}>
                        {[QUICK_ACTIONS.slice(0, 2), QUICK_ACTIONS.slice(2, 4)].map((pair, rowIdx) => (
                            <View key={rowIdx} style={styles.actionRow}>
                                {pair.map((act) => (
                                    <TouchableOpacity
                                        key={act.id}
                                        activeOpacity={0.78}
                                        style={styles.actionTile}
                                        onPress={() => act.route && guardedNavigate(act.route)}
                                    >
                                        <View style={[styles.actionIconBox, { backgroundColor: act.bg }]}>
                                            <Ionicons name={act.icon} size={20} color={act.color} />
                                        </View>
                                        <Text style={styles.actionText} numberOfLines={2}>
                                            {act.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        ))}
                    </View>
                </Animated.View>

                {/* --- RECENT COMPLAINTS --- */}
                <Animated.View style={[styles.card, getStaggerStyle(7)]}>
                    <View style={[styles.cardHeader, { marginBottom: 10 }]}>
                        <Text style={styles.cardTitle}>Recent complaints</Text>
                        <TouchableOpacity onPress={() => guardedNavigate('Complaints')}>
                            <Text style={styles.linkText}>View all</Text>
                        </TouchableOpacity>
                    </View>
                    {recentComplaints.length === 0 ? (
                        <View style={[styles.complaintRow, { borderBottomWidth: 0 }]}>
                            <Text style={styles.complaintSub}>No recent complaints</Text>
                        </View>
                    ) : (
                        recentComplaints.map((item, i) => (
                            <TouchableOpacity
                                key={item.id || i}
                                activeOpacity={0.7}
                                style={[styles.complaintRow, i === recentComplaints.length - 1 && { borderBottomWidth: 0 }]}
                                onPress={() => item.rawId && guardedNavigate('ComplaintDetails', { complaintId: item.rawId })}
                            >
                                <View style={styles.complaintInfo}>
                                    <Text style={styles.complaintId}>{item.id} <Text style={styles.complaintCustomer}>{item.customer}</Text></Text>
                                    <Text style={styles.complaintSub}>{item.phone}</Text>
                                </View>
                                <View style={styles.complaintDetails}>
                                    <Text style={styles.complaintProduct}>{item.product}</Text>
                                    <Text style={styles.complaintSub}>{item.issue}</Text>
                                </View>
                                <View style={[styles.statusBadge, { backgroundColor: item.statusColor + '20' }]}>
                                    <Text style={[styles.statusText, { color: item.statusColor }]}>{item.status}</Text>
                                </View>
                            </TouchableOpacity>
                        ))
                    )}
                </Animated.View>

                {/* --- AMC HEALTH --- */}
                <Animated.View style={[styles.card, getStaggerStyle(8)]}>
                    <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle}>AMC health</Text>
                    </View>
                    <Text style={styles.healthValue}>{amcActiveRate}% <Text style={styles.healthLabel}>active contract rate</Text></Text>
                    <View style={styles.progressBarBg}>
                        <View style={[styles.progressBarFill, { width: `${amcActiveRate}%` }]} />
                    </View>
                    <View style={styles.healthRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <View style={[styles.legendDot, { backgroundColor: '#10B981', marginRight: 8 }]} />
                            <Text style={styles.legendText}>Active contracts</Text>
                        </View>
                        <Text style={styles.healthValueSmall}>{activeAmcCount}</Text>
                    </View>
                </Animated.View>

            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header
    banner: {
        paddingHorizontal: 20,
        paddingBottom: 50,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    headerGreetingWrap: {
        flex: 1,
        minWidth: 0,
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    helloGreeting: {
        color: 'rgba(255,255,255,0.82)',
        fontSize: 13,
        fontFamily: fonts.semiBold,
        letterSpacing: 0.2,
    },
    hello: {
        color: colors.white,
        fontSize: 23,
        fontFamily: fonts.extraBold,
        marginTop: 2,
    },
    helloSub: {
        color: 'rgba(255,255,255,0.84)',
        marginTop: 8,
        fontSize: 13,
        fontFamily: fonts.medium,
        lineHeight: 18,
    },
    headerIconBtn: {
        width: 42, height: 42, borderRadius: 21,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center', justifyContent: 'center',
    },

    // Stats Grid (2x2)
    statsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: 15,
        marginTop: -36,
        justifyContent: 'space-between',
    },
    statCard: {
        width: CARD_WIDTH,
        backgroundColor: colors.white,
        borderRadius: 16,
        padding: 14,
        marginHorizontal: CARD_MARGIN / 2,
        marginBottom: 10,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        elevation: 3,
    },
    statHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    statIconWrap: { padding: 6, borderRadius: 8, marginRight: 8 },
    statLabel: { fontSize: 11, fontFamily: fonts.semiBold, color: colors.muted, flex: 1 },
    statValue: { fontSize: 24, fontFamily: fonts.extraBold, color: colors.text },
    statSub: { fontSize: 10, fontFamily: fonts.medium, color: colors.muted, marginTop: 4 },

    // Generic Card
    card: {
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 16,
        marginHorizontal: 20,
        marginTop: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
    cardTitle: { fontSize: 16, fontFamily: fonts.bold, color: colors.text },
    cardSub: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted, marginTop: 2 },
    linkText: { fontSize: 12, fontFamily: fonts.bold, color: colors.primary },

    // Chart Area (Fully Fixed)
    chartArea: {
        flexDirection: 'row',
        height: CHART_HEIGHT + 40, // Fixed container height
        marginTop: 10,
        marginBottom: 10,
    },
    chartYAxis: {
        justifyContent: 'space-between',
        paddingRight: 10,
        paddingBottom: 25, // Offset for bottom labels
    },
    chartAxisText: { fontSize: 10, fontFamily: fonts.medium, color: colors.muted },
    chartBars: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        paddingBottom: 25, // Leave room for month labels
    },
    barWrap: {
        alignItems: 'center',
        flex: 1,
        height: '100%',
        justifyContent: 'flex-end'
    },
    bar: {
        width: 24, // Explicit width prevents collapse
        borderTopLeftRadius: 6,
        borderTopRightRadius: 6,
    },
    barLabel: {
        fontSize: 11,
        fontFamily: fonts.medium,
        color: colors.muted,
        position: 'absolute',
        bottom: 0, // Anchored to the bottom of barWrap
    },
    barLabelActive: {
        fontFamily: fonts.bold,
        color: colors.primary,
    },

    // Chart Info Box
    chartInfoBox: {
        flexDirection: 'row',
        backgroundColor: colors.background,
        borderRadius: 12,
        padding: 12,
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    chartInfoItem: { flex: 1, alignItems: 'center' },
    chartInfoLabel: { fontSize: 10, fontFamily: fonts.medium, color: colors.muted, marginBottom: 4 },
    chartInfoValue: { fontSize: 13, fontFamily: fonts.extraBold, color: colors.text },
    chartInfoDivider: { width: 1, height: '70%', backgroundColor: colors.border },

    // Complaints Overview
    complaintsHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    resolvedRatePill: {
        backgroundColor: '#ECFDF5',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
    },
    resolvedRateText: {
        fontSize: 11,
        fontFamily: fonts.bold,
        color: '#059669',
    },
    complaintsBody: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 18,
    },
    donut: {
        width: 86,
        height: 86,
        borderRadius: 43,
        borderWidth: 9,
        borderColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#F8FAFC',
    },
    donutValue: { fontSize: 22, fontFamily: fonts.extraBold, color: colors.text },
    donutLabel: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted },
    complaintsStatsCol: {
        flex: 1,
        gap: 10,
    },
    complaintMetricPill: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderRadius: 12,
    },
    metricLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    metricLabel: {
        fontSize: 13,
        fontFamily: fonts.semiBold,
        color: colors.text,
    },
    metricValue: {
        fontSize: 15,
        fontFamily: fonts.extraBold,
    },
    legendDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
    legendText: { flex: 1, fontSize: 12, fontFamily: fonts.medium, color: colors.muted },

    // Quick Actions Grid (2x2 clean horizontal tiles)
    actionsRows: { gap: 10 },
    actionRow: { flexDirection: 'row', gap: 10 },
    actionTile: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.inputBg,
        borderWidth: 1,
        borderColor: '#E2ECF7',
        borderRadius: 14,
        paddingVertical: 11,
        paddingHorizontal: 11,
        gap: 10,
    },
    actionIconBox: {
        width: 36,
        height: 36,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionText: {
        flex: 1,
        fontSize: 12.5,
        fontFamily: fonts.bold,
        color: colors.text,
        lineHeight: 16,
    },

    // Recent Complaints
    complaintRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 12 },
    complaintInfo: { flex: 1.2 },
    complaintId: { fontSize: 12, fontFamily: fonts.bold, color: colors.text },
    complaintCustomer: { fontFamily: fonts.medium, color: colors.muted },
    complaintSub: { fontSize: 10, fontFamily: fonts.regular, color: colors.muted, marginTop: 2 },
    complaintDetails: { flex: 1.5 },
    complaintProduct: { fontSize: 12, fontFamily: fonts.semiBold, color: colors.text },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
    statusText: { fontSize: 10, fontFamily: fonts.bold },

    // AMC Health
    healthValue: { fontSize: 22, fontFamily: fonts.extraBold, color: colors.text, marginBottom: 12 },
    healthLabel: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted },
    progressBarBg: { height: 8, backgroundColor: colors.background, borderRadius: 4, marginBottom: 16, overflow: 'hidden' },
    progressBarFill: { height: '100%', backgroundColor: '#10B981', borderRadius: 4 },
    healthRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
    healthValueSmall: { fontSize: 12, fontFamily: fonts.bold, color: colors.text },
    notificationBadge: {
        position: 'absolute',
        top: -3,
        right: -3,
        minWidth: 19,
        height: 19,
        paddingHorizontal: 5,
        borderRadius: 10,
        backgroundColor: '#EF4444',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: colors.primary,
    },
    notificationBadgeText: {
        color: colors.white,
        fontSize: 10,
        fontFamily: fonts.extraBold,
        lineHeight: 12,
        includeFontPadding: false,
        textAlign: 'center',
    },
    expiredBannerCard: {
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 18,
        padding: 16,
        marginHorizontal: 20,
        marginTop: 6,
        gap: 12,
    },
    expiredBannerRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    expiredIconCircle: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#FEF3C7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    expiredTitle: {
        fontSize: 15,
        fontFamily: fonts.bold,
        color: '#92400E',
    },
    expiredSub: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: '#B45309',
        marginTop: 3,
        lineHeight: 17,
    },
    expiredBuyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: colors.primary,
        borderRadius: 12,
        paddingVertical: 11,
    },
    expiredBuyText: {
        color: colors.white,
        fontSize: 13.5,
        fontFamily: fonts.bold,
    },
});