import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
    Image,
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
import * as Notifications from 'expo-notifications';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import PaginationBar from '../components/PaginationBar';
import {
    resolveRouteFromPushData,
    runPushDiagnosticsAndSelfTest,
    subscribeToNewNotificationAlerts,
} from '../services/pushNotificationHelper';
import {
    deleteNotification,
    fetchNotifications,
    formatNotificationRelativeTime,
    getNotificationTypeMeta,
    markAllNotificationsRead,
    markNotificationRead,
} from '../services/notificationService';

const PER_PAGE = 10;

const FILTERS = [
    { key: '', label: 'All' },
    { key: 'unread', label: 'Unread' },
    { key: 'read', label: 'Read' },
];

export default function NotificationsScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const [notifications, setNotifications] = useState([]);
    const [statusFilter, setStatusFilter] = useState('');
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [totalAllCount, setTotalAllCount] = useState(0);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingPage, setLoadingPage] = useState(false);
    const [markingAll, setMarkingAll] = useState(false);
    const [checkingPush, setCheckingPush] = useState(false);
    const [deletingId, setDeletingId] = useState(null);
    const [error, setError] = useState('');

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));
    const scrollRef = useRef(null);
    const requestSeqRef = useRef(0);
    const stateRef = useRef({
        status: '',
        page: 1,
        hasItems: false,
    });
    useEffect(() => {
        stateRef.current = {
            status: statusFilter,
            page,
            hasItems: notifications.length > 0,
        };
    });

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadNotifications = useCallback(async ({
        status = stateRef.current.status,
        targetPage = stateRef.current.page,
        isRefresh = false,
        isPageSwitch = false,
    } = {}) => {
        if (isRefresh) {
            setRefreshing(true);
        } else if (isPageSwitch) {
            setLoadingPage(true);
        } else if (!stateRef.current.hasItems) {
            setLoading(true);
        }
        setError('');

        try {
            const reqId = ++requestSeqRef.current;
            let activePage = targetPage;
            let res = await fetchNotifications({
                status,
                page: activePage,
                per_page: PER_PAGE,
            });
            if (reqId !== requestSeqRef.current) return;
            let list = Array.isArray(res?.data) ? res.data : [];
            let meta = res?.meta || {};
            let resolvedLastPage = Number(meta.total_pages ?? meta.last_page ?? 1);

            if (list.length === 0 && resolvedLastPage > 0 && activePage > resolvedLastPage) {
                activePage = resolvedLastPage;
                res = await fetchNotifications({
                    status,
                    page: activePage,
                    per_page: PER_PAGE,
                });
                if (reqId !== requestSeqRef.current) return;
                list = Array.isArray(res?.data) ? res.data : [];
                meta = res?.meta || {};
                resolvedLastPage = Number(meta.total_pages ?? meta.last_page ?? 1);
            }

            const filteredTotal = Number(meta.total ?? list.length);
            const resolvedPage = Number(meta.current_page ?? meta.page ?? activePage);

            setNotifications(list);
            setTotalCount(filteredTotal);
            setTotalAllCount(Number(res?.total_count ?? filteredTotal));
            setUnreadCount(Number(res?.unread_count ?? 0));
            setPage(resolvedPage);
            setLastPage(resolvedLastPage);
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            setError(err?.message || 'Unable to load notifications.');
        } finally {
            setLoading(false);
            setRefreshing(false);
            setLoadingPage(false);
        }
    }, [clearSession]);

    useFocusEffect(
        useCallback(() => {
            loadNotifications();
        }, [loadNotifications])
    );

    useEffect(() => {
        const sub = Notifications.addNotificationReceivedListener(() => {
            loadNotifications();
        });
        const unsubAlerts = subscribeToNewNotificationAlerts(() => {
            loadNotifications();
        });
        return () => {
            sub.remove();
            unsubAlerts();
        };
    }, [loadNotifications]);

    const handleFilterChange = (nextStatus) => {
        if (nextStatus === statusFilter) return;
        setStatusFilter(nextStatus);
        loadNotifications({ status: nextStatus, targetPage: 1 });
    };

    const handlePageChange = (targetPage) => {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        loadNotifications({
            status: statusFilter,
            targetPage,
            isPageSwitch: true,
        });
    };

    const handlePress = async (item) => {
        const isAlreadyRead = Number(item.is_read) === 1;
        const nextItem = { ...item, is_read: 1 };

        if (!isAlreadyRead) {
            setNotifications((prev) =>
                prev.map((n) => (n.id === item.id ? { ...n, is_read: 1 } : n))
            );
            setUnreadCount((prev) => Math.max(0, prev - 1));
            markNotificationRead(item.id).catch(async (err) => {
                if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
                if (err?.status === 401) {
                    await clearSession();
                }
            });
        }

        const target = resolveRouteFromPushData({
            type: item?.type,
            reference_id: item?.reference_id,
            notification_id: item?.id,
        });

        if (target?.name && target.name !== 'Notifications') {
            navigation.navigate(target.name, target.params || undefined);
            return;
        }

        navigation.navigate('NotificationDetails', { notification: nextItem });
    };

    const handleCheckPushDiagnostics = async () => {
        if (checkingPush) return;
        setCheckingPush(true);
        try {
            const report = await runPushDiagnosticsAndSelfTest();
            appAlert(
                report.ok ? 'Push Notifications Healthy' : 'Push Diagnostic Report',
                report.summary,
                null,
                { type: report.ok ? 'success' : 'warning' }
            );
        } catch (err) {
            appAlert('Diagnostics Failed', err?.message || 'Unable to run push diagnostics.', null, { type: 'error' });
        } finally {
            setCheckingPush(false);
        }
    };

    const handleMarkAllRead = async () => {
        if (markingAll || unreadCount <= 0) return;
        setMarkingAll(true);
        try {
            await markAllNotificationsRead();
            setUnreadCount(0);
            if (statusFilter === 'unread') {
                loadNotifications({ status: statusFilter, targetPage: 1 });
            } else {
                setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
            }
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to mark notifications as read.');
        } finally {
            setMarkingAll(false);
        }
    };

    const confirmDelete = (item) => {
        appAlert(
            'Delete Notification',
            'Remove this notification from your inbox?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => handleDelete(item),
                },
            ]
        );
    };

    const handleDelete = async (item) => {
        setDeletingId(item.id);
        try {
            await deleteNotification(item.id);
            const nextPage = notifications.length <= 1 && page > 1 ? page - 1 : page;
            await loadNotifications({
                status: statusFilter,
                targetPage: nextPage,
                isRefresh: true,
            });
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to delete notification.');
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            {/* --- HEADER --- */}
            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                <LinearGradient
                    colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 14 }]}
                >
                    <View style={styles.headerTopRow}>
                        <TouchableOpacity style={styles.backIconBtn} onPress={() => navigation.goBack()}>
                            <Ionicons name="arrow-back" size={20} color={colors.white} />
                        </TouchableOpacity>

                        <View style={styles.headerActionsRow}>
                            <TouchableOpacity
                                activeOpacity={0.8}
                                style={styles.headerActionCircle}
                                onPress={() => navigation.navigate('NotificationSettings')}
                                accessibilityLabel="Notification time settings"
                            >
                                <Ionicons name="time-outline" size={19} color={colors.white} />
                            </TouchableOpacity>

                            <TouchableOpacity
                                activeOpacity={0.8}
                                style={styles.headerActionCircle}
                                onPress={handleCheckPushDiagnostics}
                                disabled={checkingPush}
                                accessibilityLabel="Test push notifications"
                            >
                                {checkingPush ? (
                                    <ActivityIndicator size="small" color={colors.white} />
                                ) : (
                                    <Ionicons name="pulse-outline" size={19} color={colors.white} />
                                )}
                            </TouchableOpacity>

                            {unreadCount > 0 ? (
                                <TouchableOpacity
                                    activeOpacity={0.8}
                                    style={styles.markAllBtn}
                                    onPress={handleMarkAllRead}
                                    disabled={markingAll}
                                >
                                    {markingAll ? (
                                        <ActivityIndicator size="small" color={colors.white} />
                                    ) : (
                                        <>
                                            <Ionicons name="checkmark-done-outline" size={16} color={colors.white} />
                                            <Text style={styles.markAllText}>Mark all read</Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>

                    <View style={styles.titleRow}>
                        <View style={styles.headerLogoWrap}>
                            <Image source={require('../../assets/logo.png')} style={styles.headerLogo} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.headerTitle}>Notifications</Text>
                            <Text style={styles.headerSub}>
                                {unreadCount > 0
                                    ? `${unreadCount} unread • ${totalAllCount} total`
                                    : totalAllCount > 0
                                        ? `All caught up • ${totalAllCount} total`
                                        : 'Stay updated on services, EMIs, AMCs & complaints'}
                            </Text>
                        </View>
                    </View>
                </LinearGradient>
            </Animated.View>

            {/* --- FILTER PILLS --- */}
            <Animated.View style={[styles.filterSection, { opacity: fadeAnim }]}>
                <View style={styles.filterRow}>
                    {FILTERS.map((f) => {
                        const active = statusFilter === f.key;
                        return (
                            <TouchableOpacity
                                key={f.label}
                                activeOpacity={0.8}
                                style={[styles.filterPill, active && styles.filterPillActive]}
                                onPress={() => handleFilterChange(f.key)}
                            >
                                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                                    {f.label}
                                </Text>
                                {f.key === 'unread' && unreadCount > 0 ? (
                                    <View style={[styles.countPill, active && styles.countPillActive]}>
                                        <Text style={[styles.countPillText, active && styles.countPillTextActive]}>
                                            {unreadCount > 99 ? '99+' : unreadCount}
                                        </Text>
                                    </View>
                                ) : null}
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </Animated.View>

            {/* --- LIST --- */}
            <ScrollView
                ref={scrollRef}
                contentContainerStyle={{ paddingBottom: 36, paddingTop: 4 }}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadNotifications({
                            status: statusFilter,
                            targetPage: page,
                            isRefresh: true,
                        })}
                        tintColor={colors.primary}
                    />
                }
            >
                {loading && notifications.length === 0 ? (
                    <View style={styles.centerState}>
                        <ActivityIndicator size="large" color={colors.primary} />
                        <Text style={styles.stateSub}>Loading notifications...</Text>
                    </View>
                ) : error && notifications.length === 0 ? (
                    <View style={styles.centerState}>
                        <View style={styles.emptyIconWrap}>
                            <Ionicons name="cloud-offline-outline" size={28} color={colors.error} />
                        </View>
                        <Text style={[styles.stateTitle, { color: colors.error }]}>Failed to load</Text>
                        <Text style={styles.stateSub}>{error}</Text>
                        <TouchableOpacity
                            style={styles.retryBtn}
                            onPress={() => loadNotifications({ status: statusFilter, targetPage: 1 })}
                        >
                            <Text style={styles.retryText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : notifications.length === 0 ? (
                    <View style={styles.centerState}>
                        <View style={styles.emptyIconWrap}>
                            <Ionicons name="notifications-off-outline" size={28} color={colors.primary} />
                        </View>
                        <Text style={styles.stateTitle}>
                            {statusFilter === 'unread'
                                ? 'No unread notifications'
                                : statusFilter === 'read'
                                    ? 'No read notifications'
                                    : 'No notifications yet'}
                        </Text>
                        <Text style={styles.stateSub}>
                            {statusFilter === 'unread'
                                ? 'You have read all your messages.'
                                : 'New service, EMI, and complaint alerts will appear here.'}
                        </Text>
                    </View>
                ) : (
                    notifications.map((item) => {
                        const meta = getNotificationTypeMeta(item.type);
                        const isRead = Number(item.is_read) === 1;
                        const isDeleting = deletingId === item.id;

                        return (
                            <Animated.View key={item.id} style={[styles.cardWrap, { opacity: fadeAnim }]}>
                                <TouchableOpacity
                                    activeOpacity={0.75}
                                    style={[styles.card, !isRead && styles.cardUnread]}
                                    onPress={() => handlePress(item)}
                                    disabled={isDeleting}
                                >
                                    <View style={[styles.iconWrap, { backgroundColor: meta.bg }]}>
                                        <Ionicons name={meta.icon} size={21} color={meta.color} />
                                    </View>

                                    <View style={styles.textWrap}>
                                        <View style={styles.metaTopRow}>
                                            <View style={[styles.typeBadge, { backgroundColor: meta.bg }]}>
                                                <Text style={[styles.typeBadgeText, { color: meta.color }]}>
                                                    {meta.label}
                                                </Text>
                                            </View>
                                            <View style={styles.timeRow}>
                                                {!isRead ? <View style={styles.unreadDot} /> : null}
                                                <Text style={styles.itemTime}>
                                                    {formatNotificationRelativeTime(item.created_at)}
                                                </Text>
                                            </View>
                                        </View>

                                        <Text
                                            style={[styles.itemTitle, !isRead && styles.itemTitleUnread]}
                                            numberOfLines={1}
                                        >
                                            {item.title || 'Notification'}
                                        </Text>

                                        <Text style={styles.itemMessage} numberOfLines={2}>
                                            {item.message || ''}
                                        </Text>

                                        <View style={styles.cardBottomRow}>
                                            {meta.actionLabel && Number(item.reference_id) > 0 ? (
                                                <Text style={styles.tapHint}>{meta.actionLabel} →</Text>
                                            ) : (
                                                <Text style={styles.tapHintMuted}>Tap to view</Text>
                                            )}

                                            <TouchableOpacity
                                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                                onPress={() => confirmDelete(item)}
                                                disabled={isDeleting}
                                                style={styles.deleteIconBtn}
                                            >
                                                {isDeleting ? (
                                                    <ActivityIndicator size="small" color={colors.error} />
                                                ) : (
                                                    <Ionicons name="trash-outline" size={16} color={colors.muted} />
                                                )}
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                </TouchableOpacity>
                            </Animated.View>
                        );
                    })
                )}

                {notifications.length > 0 ? (
                    <PaginationBar
                        page={page}
                        lastPage={lastPage}
                        totalCount={totalCount}
                        currentCount={notifications.length}
                        perPage={PER_PAGE}
                        loading={loadingPage}
                        onPageChange={handlePageChange}
                        itemLabel="notifications"
                    />
                ) : null}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header
    header: {
        paddingHorizontal: 20,
        paddingBottom: 22,
        borderBottomLeftRadius: 30,
        borderBottomRightRadius: 30,
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    backIconBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerActionsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    headerActionCircle: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    markAllBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 7,
        paddingHorizontal: 13,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
    },
    markAllText: {
        color: colors.white,
        fontSize: 12,
        fontFamily: fonts.semiBold,
    },
    bellIconWrap: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    titleRow: { flexDirection: 'row', alignItems: 'center' },
    headerLogoWrap: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: colors.white,
        padding: 3,
        marginRight: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerLogo: {
        width: '100%',
        height: '100%',
        borderRadius: 9,
        resizeMode: 'contain',
    },
    headerTitle: { color: colors.white, fontSize: 24, fontFamily: fonts.extraBold },
    headerSub: {
        color: 'rgba(255,255,255,0.85)',
        marginTop: 4,
        fontSize: 13,
        fontFamily: fonts.medium,
    },

    // Filter Row
    filterSection: {
        paddingHorizontal: 20,
        paddingTop: 14,
        paddingBottom: 10,
    },
    filterRow: {
        flexDirection: 'row',
        gap: 8,
    },
    filterPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 15,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: colors.white,
        borderWidth: 1,
        borderColor: colors.border,
    },
    filterPillActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    filterText: {
        fontSize: 13,
        fontFamily: fonts.semiBold,
        color: colors.muted,
    },
    filterTextActive: {
        color: colors.white,
    },
    countPill: {
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 10,
        backgroundColor: '#EFF6FF',
    },
    countPillActive: {
        backgroundColor: 'rgba(255,255,255,0.24)',
    },
    countPillText: {
        fontSize: 11,
        fontFamily: fonts.bold,
        color: colors.primary,
    },
    countPillTextActive: {
        color: colors.white,
    },

    // Cards
    cardWrap: { marginHorizontal: 20, marginBottom: 12 },
    card: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: colors.white,
        padding: 15,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#EBF2FA',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },
    cardUnread: {
        backgroundColor: '#F6FAFF',
        borderColor: '#BFDBFE',
    },
    iconWrap: {
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 13,
    },
    textWrap: { flex: 1 },
    metaTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    typeBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 8,
    },
    typeBadgeText: {
        fontSize: 11,
        fontFamily: fonts.bold,
    },
    timeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    unreadDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: colors.primary,
    },
    itemTime: {
        fontSize: 11,
        fontFamily: fonts.medium,
        color: colors.muted,
    },
    itemTitle: {
        fontSize: 15,
        fontFamily: fonts.semiBold,
        color: colors.text,
        marginBottom: 3,
    },
    itemTitleUnread: {
        fontFamily: fonts.bold,
    },
    itemMessage: {
        fontSize: 13,
        fontFamily: fonts.regular,
        color: colors.muted,
        lineHeight: 19,
    },
    cardBottomRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    tapHint: {
        fontSize: 12,
        fontFamily: fonts.semiBold,
        color: colors.primary,
    },
    tapHintMuted: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: '#94A3B8',
    },
    deleteIconBtn: {
        padding: 4,
    },

    // Empty & Error states
    centerState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 56,
        paddingHorizontal: 32,
    },
    emptyIconWrap: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#E0EEFF',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    stateTitle: {
        fontSize: 17,
        fontFamily: fonts.bold,
        color: colors.text,
        marginBottom: 6,
        textAlign: 'center',
    },
    stateSub: {
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.muted,
        textAlign: 'center',
        lineHeight: 20,
    },
    retryBtn: {
        marginTop: 14,
        paddingHorizontal: 22,
        paddingVertical: 10,
        borderRadius: 20,
        backgroundColor: colors.primary,
    },
    retryText: {
        color: colors.white,
        fontSize: 13,
        fontFamily: fonts.semiBold,
    },
});
