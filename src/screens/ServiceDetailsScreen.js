import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    Animated,
    Dimensions,
    PanResponder,
    ActivityIndicator,
    RefreshControl,
    Linking,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import { fetchServiceDetails, updateServiceStatus } from '../services/serviceService';

const { width } = Dimensions.get('window');

// --- Swipe Constants ---
const SWIPE_TRACK_WIDTH = width - 40;
const THUMB_SIZE = 52;
const SWIPE_PADDING = 4;
const MAX_SWIPE = SWIPE_TRACK_WIDTH - THUMB_SIZE - (SWIPE_PADDING * 2);
const SWIPE_THRESHOLD = MAX_SWIPE * 0.7;

const formatServiceDate = (dateStr) => {
    if (!dateStr) return '-';
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return String(dateStr);
    return parsed.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

const SwipeToComplete = ({ completed, updating, onComplete }) => {
    const [pan] = useState(() => new Animated.Value(completed ? MAX_SWIPE : 0));

    useEffect(() => {
        Animated.spring(pan, {
            toValue: completed ? MAX_SWIPE : 0,
            useNativeDriver: false,
            friction: 7,
            tension: 50,
        }).start();
    }, [completed, pan]);

    const panResponder = useMemo(
        () => PanResponder.create({
            onStartShouldSetPanResponder: () => !completed && !updating,
            onMoveShouldSetPanResponder: () => !completed && !updating,
            onPanResponderMove: (e, gesture) => {
                const x = Math.max(0, Math.min(gesture.dx, MAX_SWIPE));
                pan.setValue(x);
            },
            onPanResponderRelease: (e, gesture) => {
                if (gesture.dx > SWIPE_THRESHOLD) {
                    Animated.spring(pan, {
                        toValue: MAX_SWIPE,
                        useNativeDriver: false,
                        bounciness: 0,
                    }).start(async () => {
                        const ok = await onComplete?.();
                        if (!ok) {
                            Animated.spring(pan, {
                                toValue: 0,
                                useNativeDriver: false,
                                friction: 6,
                                tension: 40,
                            }).start();
                        }
                    });
                } else {
                    Animated.spring(pan, {
                        toValue: 0,
                        useNativeDriver: false,
                        friction: 6,
                        tension: 40,
                    }).start();
                }
            },
        }),
        [completed, updating, onComplete, pan]
    );

    const fillWidth = pan.interpolate({
        inputRange: [0, MAX_SWIPE],
        outputRange: [THUMB_SIZE + (SWIPE_PADDING * 2), SWIPE_TRACK_WIDTH],
        extrapolate: 'clamp',
    });

    const textOpacity = pan.interpolate({
        inputRange: [0, 30],
        outputRange: [1, 0],
        extrapolate: 'clamp',
    });

    return (
        <View style={styles.swipeTrack}>
            <Animated.View style={[styles.swipeFill, { width: fillWidth }]} />
            <Animated.Text style={[styles.swipeText, { opacity: completed ? 1 : textOpacity }]}>
                {updating ? 'Updating...' : completed ? 'Service completed' : 'Swipe to mark completed'}
            </Animated.Text>
            <Animated.View
                style={[styles.swipeThumb, { transform: [{ translateX: pan }] }]}
                {...panResponder.panHandlers}
            >
                {updating ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                    <Ionicons
                        name={completed ? "checkmark-done" : "chevron-forward"}
                        size={22}
                        color={completed ? '#10B981' : colors.primary}
                    />
                )}
            </Animated.View>
        </View>
    );
};

export default function ServiceDetailsScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const routeService = route?.params?.service || null;
    const serviceId = Number(route?.params?.serviceId || routeService?.id || 0);

    const [service, setService] = useState(routeService || {});
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [updating, setUpdating] = useState(false);

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadDetails = useCallback(async (isRefresh = false) => {
        if (!serviceId) {
            setLoading(false);
            return;
        }
        if (isRefresh) setRefreshing(true);
        else if (!routeService) setLoading(true);

        try {
            const res = await fetchServiceDetails(serviceId);
            if (res?.data) {
                setService(res.data);
            }
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to load service details.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [clearSession, routeService, serviceId]);

    useFocusEffect(
        useCallback(() => {
            loadDetails(false);
        }, [loadDetails])
    );

    const isDone = Number(service?.status) === 1;
    const statusLabel = service?.status_label || (isDone ? 'Done' : 'Pending');
    const statusColor = isDone ? '#10B981' : '#F59E0B';
    const statusBg = isDone ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)';

    const customerName = service?.customer_name || service?.customer || 'Customer';
    const customerPhone = service?.customer_mobile || service?.phone || '-';
    const customerAddress = service?.customer_address || service?.address || '-';
    const productName = service?.product_name || service?.product || '-';
    const productModel = service?.product_modal ? ` (${service.product_modal})` : '';
    const serviceNumber = service?.service_number ? `#${service.service_number}` : (service?.serviceNo || '#1');
    const scheduledDate = formatServiceDate(service?.service_date || service?.date);

    const handleMarkCompleted = async () => {
        if (!serviceId || updating || isDone) return false;
        setUpdating(true);
        try {
            const res = await updateServiceStatus(serviceId, 1);
            if (res?.data) {
                setService(res.data);
            } else {
                setService((prev) => ({ ...prev, status: 1, status_label: 'Done' }));
            }
            appAlert(
                'Service Completed',
                `Service ${serviceNumber} for ${customerName} has been marked as done.`,
                [
                    {
                        text: 'OK',
                        onPress: () => navigation.navigate('Main', { screen: 'Services' }),
                    },
                ],
                { type: 'success', cancelable: false }
            );
            return true;
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired) return false;
            if (err?.status === 401) {
                await clearSession();
                return false;
            }
            appAlert('Update Failed', err?.message || 'Unable to mark service as completed.');
            return false;
        } finally {
            setUpdating(false);
        }
    };

    const handleCall = () => {
        const digits = String(customerPhone).replace(/\D/g, '');
        if (!digits) return;
        Linking.openURL(`tel:${digits}`);
    };

    const handleWhatsApp = () => {
        const digits = String(customerPhone).replace(/\D/g, '');
        if (!digits) return;
        const waNumber = digits.length === 10 ? `91${digits}` : digits;
        Linking.openURL(`https://wa.me/${waNumber}`);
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
                    style={[styles.header, { paddingTop: insets.top + 10 }]}
                >
                    <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                        <Ionicons name="arrow-back" size={20} color={colors.white} />
                        <Text style={styles.backBtnText}>Back to Services</Text>
                    </TouchableOpacity>

                    <View style={styles.titleRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.headerTitle}>Service {serviceNumber}</Text>
                            <Text style={styles.headerSub}>{customerName} • {productName}{productModel}</Text>
                        </View>
                    </View>
                </LinearGradient>
            </Animated.View>

            <ScrollView
                contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 100 }}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadDetails(true)}
                        tintColor={colors.primary}
                    />
                }
            >
                {loading && !service?.customer_name && !service?.customer ? (
                    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : (
                    <>
                        {/* --- 2X2 SUMMARY GRID --- */}
                        <Animated.View style={[styles.statsGrid, { opacity: fadeAnim }]}>
                            <View style={styles.summaryCard}>
                                <View style={styles.summaryIconWrap}>
                                    <Ionicons name="time-outline" size={20} color={colors.muted} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.summaryLabel}>Service Status</Text>
                                    <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                                        <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                                        <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
                                    </View>
                                </View>
                            </View>
                            <View style={styles.summaryCard}>
                                <View style={styles.summaryIconWrap}>
                                    <Ionicons name="calendar-outline" size={20} color="#3B82F6" />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.summaryLabel}>Scheduled Date</Text>
                                    <Text style={styles.summaryValue}>{scheduledDate}</Text>
                                </View>
                            </View>
                        </Animated.View>

                        {/* --- CUSTOMER DETAILS --- */}
                        <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={styles.cardHeader}>
                                <Ionicons name="person-outline" size={18} color={colors.primary} />
                                <Text style={styles.cardTitle}>Customer Details</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Customer Name</Text>
                                <Text style={styles.listValue}>{customerName}</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Mobile Number</Text>
                                <Text style={[styles.listValue, { color: '#3B82F6' }]}>{customerPhone}</Text>
                            </View>
                            <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                                <Text style={styles.listLabel}>Address</Text>
                                <Text style={styles.listValue} numberOfLines={2}>{customerAddress}</Text>
                            </View>
                        </Animated.View>

                        {/* --- SERVICE DETAILS --- */}
                        <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={styles.cardHeader}>
                                <Ionicons name="build-outline" size={18} color={colors.primary} />
                                <Text style={styles.cardTitle}>Service Details</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Product</Text>
                                <Text style={styles.listValue}>{productName}{productModel}</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}># Service Number</Text>
                                <Text style={styles.listValue}>
                                    {service?.total_services
                                        ? `${serviceNumber} of ${service.total_services}`
                                        : serviceNumber}
                                </Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Scheduled Date</Text>
                                <Text style={styles.listValue}>{scheduledDate}</Text>
                            </View>
                            <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                                <Text style={styles.listLabel}>Status</Text>
                                <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                                    <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                                    <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
                                </View>
                            </View>
                        </Animated.View>

                        {/* --- BOTTOM CONTACT ACTIONS --- */}
                        <Animated.View style={[styles.contactRow, { opacity: fadeAnim }]}>
                            <TouchableOpacity activeOpacity={0.85} style={styles.contactBtnWhatsapp} onPress={handleWhatsApp}>
                                <View style={styles.waIconPill}>
                                    <Ionicons name="logo-whatsapp" size={16} color={colors.white} />
                                </View>
                                <Text style={[styles.contactBtnText, { color: colors.white }]}>WhatsApp</Text>
                            </TouchableOpacity>
                            <TouchableOpacity activeOpacity={0.85} style={styles.contactBtnCall} onPress={handleCall}>
                                <View style={styles.callIconPill}>
                                    <Ionicons name="call-outline" size={16} color={colors.primary} />
                                </View>
                                <Text style={[styles.contactBtnText, { color: colors.primaryDark }]}>Call Customer</Text>
                            </TouchableOpacity>
                        </Animated.View>
                    </>
                )}

            </ScrollView>

            {/* --- FIXED SWIPE BUTTON --- */}
            <Animated.View
                style={[
                    styles.swipeWrapper,
                    { bottom: Math.max(insets.bottom, 20), opacity: fadeAnim }
                ]}
            >
                <SwipeToComplete
                    completed={isDone}
                    updating={updating}
                    onComplete={handleMarkCompleted}
                />
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header
    header: {
        paddingHorizontal: 20,
        paddingBottom: 20,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    backBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginBottom: 16,
        paddingVertical: 6,
        paddingHorizontal: 12,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
    },
    backBtnText: { color: colors.white, fontSize: 13, fontFamily: fonts.semiBold, marginLeft: 6 },
    titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    headerTitle: { color: colors.white, fontSize: 22, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },

    // 2x2 Stats Grid
    statsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: 15,
        marginTop: 16,
        justifyContent: 'space-between',
    },
    summaryCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        padding: 14,
        borderRadius: 16,
        width: '48%',
        marginBottom: 12,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    summaryIconWrap: {
        width: 36, height: 36, borderRadius: 10,
        backgroundColor: colors.background,
        alignItems: 'center', justifyContent: 'center', marginRight: 10,
    },
    summaryLabel: { fontSize: 10, fontFamily: fonts.medium, color: colors.muted, marginBottom: 2 },
    summaryValue: { fontSize: 12, fontFamily: fonts.bold, color: colors.text },

    // Status Badges
    statusBadge: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        paddingHorizontal: 6, paddingVertical: 2,
        borderRadius: 8, alignSelf: 'flex-start', marginTop: 2,
    },
    statusDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#F59E0B', marginRight: 4 },
    statusText: { fontSize: 10, fontFamily: fonts.bold, color: '#F59E0B' },

    // Detail Cards
    card: {
        backgroundColor: colors.white, borderRadius: 16,
        marginHorizontal: 20, marginBottom: 16, padding: 20,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 12 },
    cardTitle: { fontSize: 16, fontFamily: fonts.bold, color: colors.text, marginLeft: 8 },
    listRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.03)' },
    listLabel: { fontSize: 13, fontFamily: fonts.medium, color: colors.muted },
    listValue: { fontSize: 14, fontFamily: fonts.semiBold, color: colors.text, maxWidth: '60%', textAlign: 'right' },

    // Contact Actions (WhatsApp & Call)
    contactRow: {
        flexDirection: 'row',
        marginHorizontal: 20,
        gap: 12,
        marginTop: 4,
        marginBottom: 20,
    },
    contactBtnWhatsapp: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 48,
        backgroundColor: '#16A34A',
        borderRadius: 14,
        gap: 8,
        shadowColor: '#16A34A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.22,
        shadowRadius: 8,
        elevation: 3,
    },
    contactBtnCall: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 48,
        backgroundColor: colors.white,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#DCE8FA',
        gap: 8,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
        elevation: 2,
    },
    waIconPill: {
        width: 26,
        height: 26,
        borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    callIconPill: {
        width: 26,
        height: 26,
        borderRadius: 8,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    contactBtnText: {
        fontSize: 13.5,
        fontFamily: fonts.bold,
    },

    // --- SWIPE BUTTON STYLES ---
    swipeWrapper: {
        position: 'absolute',
        left: 20,
        right: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    swipeTrack: {
        width: '100%',
        height: THUMB_SIZE + (SWIPE_PADDING * 2),
        backgroundColor: colors.primary,
        borderRadius: (THUMB_SIZE + (SWIPE_PADDING * 2)) / 2,
        justifyContent: 'center',
        padding: SWIPE_PADDING,
        overflow: 'hidden',
    },
    swipeFill: {
        position: 'absolute',
        top: 0,
        left: 0,
        bottom: 0,
        backgroundColor: '#10B981',
        borderRadius: (THUMB_SIZE + (SWIPE_PADDING * 2)) / 2,
    },
    swipeText: {
        position: 'absolute',
        alignSelf: 'center',
        fontFamily: fonts.bold,
        color: colors.white,
        fontSize: 14,
        letterSpacing: 0.5,
    },
    swipeThumb: {
        width: THUMB_SIZE,
        height: THUMB_SIZE,
        borderRadius: THUMB_SIZE / 2,
        backgroundColor: colors.white,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
        elevation: 5,
    },
});