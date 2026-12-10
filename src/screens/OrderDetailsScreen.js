import React, { useCallback, useEffect, useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    Animated,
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
import { deleteOrder, fetchOrderDetails } from '../services/orderService';

const formatOrderDate = (dateStr) => {
    if (!dateStr) return '-';
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return String(dateStr);
    return parsed.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

const formatRupees = (amount) => {
    const rounded = Math.round(Number(amount || 0));
    return `₹${rounded.toLocaleString('en-IN')}`;
};

export default function OrderDetailsScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const routeOrder = route?.params?.order || null;
    const routeCustomer = route?.params?.customer || null;
    const orderId = Number(
        route?.params?.orderId ||
        (typeof routeOrder?.id === 'number' ? routeOrder.id : 0) ||
        0
    );

    const [order, setOrder] = useState(routeOrder || {});
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadOrder = useCallback(async (isRefresh = false) => {
        if (!orderId) {
            setLoading(false);
            return;
        }
        if (isRefresh) setRefreshing(true);
        else if (!routeOrder) setLoading(true);

        try {
            const res = await fetchOrderDetails(orderId);
            if (res?.data) {
                setOrder(res.data);
            }
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to load order details.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [clearSession, orderId, routeOrder]);

    useFocusEffect(
        useCallback(() => {
            loadOrder(false);
        }, [loadOrder])
    );

    const getInitials = (name) => {
        const parts = String(name || 'C').trim().split(/\s+/).filter(Boolean);
        if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
        return (parts[0] || 'C').substring(0, 2).toUpperCase();
    };

    const customerName = order?.customer_name || order?.customer || routeCustomer?.name || 'Customer';
    const customerPhone = order?.customer_mobile || order?.phone || routeCustomer?.mobile || '-';
    const customerAddress = order?.customer_address || routeCustomer?.address || '-';
    const productName = order?.product_name || order?.product || '-';
    const productModel = order?.product_modal || '-';
    const orderCode = order?.order_code || (orderId ? `ORD-${String(orderId).padStart(5, '0')}` : String(order?.id || 'ORD'));
    const purchaseDate = formatOrderDate(order?.date_of_purchase || order?.date || order?.created_at);
    const priceLabel = typeof order?.price === 'string' && order.price.startsWith('₹')
        ? order.price
        : formatRupees(order?.price ?? 0);
    const isEmi = Number(order?.payment_type) === 1 || String(order?.payment || '').toLowerCase() === 'emi';
    const paymentLabel = order?.payment_type_label || order?.payment || (isEmi ? 'EMI' : 'Cash');

    const serviceLogs = Array.isArray(order?.service_logs) ? order.service_logs : [];
    const totalServices = Number(order?.total_services ?? serviceLogs.length ?? 0);
    const completedServices = Number(
        order?.completed_services ?? serviceLogs.filter((s) => Number(s.status) === 1).length
    );
    const pendingServices = Number(
        order?.pending_services ?? Math.max(0, totalServices - completedServices)
    );
    const completionPct = totalServices > 0 ? Math.round((completedServices / totalServices) * 100) : 0;

    const emiLogs = Array.isArray(order?.emi_logs) ? order.emi_logs : [];
    const paidEmiCount = emiLogs.filter((e) => Number(e.status) === 1).length;
    const emiCompletionPct = emiLogs.length > 0 ? Math.round((paidEmiCount / emiLogs.length) * 100) : 0;

    const navigateToEmiDetails = (emi) => {
        if (!emi?.id) return;
        navigation.navigate('EmiDetails', {
            emiId: emi.id,
            emi: {
                ...emi,
                customer_name: customerName,
                customer_mobile: customerPhone,
                customer_address: customerAddress,
                product_name: productName,
                product_modal: productModel,
                emi_amount: order?.emi_amount ?? 0,
                emi_duration: order?.emi_duration ?? emiLogs.length,
                price: order?.price ?? 0,
                down_payment: order?.down_payment ?? 0,
                date_of_purchase: order?.date_of_purchase ?? null,
            },
        });
    };

    const navigateToServiceDetails = (service) => {
        if (!service?.id) return;
        navigation.navigate('ServiceDetails', {
            serviceId: service.id,
            service: {
                ...service,
                customer_name: customerName,
                customer_mobile: customerPhone,
                customer_address: customerAddress,
                product_name: productName,
                product_modal: productModel,
                total_services: totalServices,
            },
        });
    };

    const handleWhatsApp = () => {
        const digits = String(customerPhone).replace(/\D/g, '');
        if (!digits) return;
        const waNumber = digits.length === 10 ? `91${digits}` : digits;
        Linking.openURL(`https://wa.me/${waNumber}`);
    };

    const handleDelete = () => {
        if (!orderId) return;
        appAlert(
            'Delete Order',
            `Are you sure you want to delete ${orderCode}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteOrder(orderId);
                            navigation.goBack();
                        } catch (err) {
                            if (err?.isStaleSession || err?.isPlanExpired) return;
                            if (err?.status === 401) {
                                await clearSession();
                                return;
                            }
                            appAlert('Delete Failed', err?.message || 'Unable to delete order.');
                        }
                    },
                },
            ]
        );
    };

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            {/* --- TOP HEADER --- */}
            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                <LinearGradient
                    colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 10 }]}
                >
                    <View style={styles.headerTopBar}>
                        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                            <Ionicons name="arrow-back" size={20} color={colors.white} />
                            <Text style={styles.backBtnText}>Back to Orders</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.headerDeleteBtn}
                            activeOpacity={0.8}
                            onPress={handleDelete}
                            accessibilityLabel="Delete order"
                        >
                            <Ionicons name="trash-outline" size={18} color="#FEE2E2" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.titleRow}>
                        <View style={styles.avatarWrap}>
                            <Text style={styles.avatarText}>{getInitials(customerName)}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.headerTitle}>{orderCode}</Text>
                            <Text style={styles.headerSub}>Order for {productName} • {customerName}</Text>
                        </View>
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.actionRow}>
                        <TouchableOpacity
                            activeOpacity={0.85}
                            style={[styles.actionBtn, styles.actionBtnEdit]}
                            onPress={() => navigation.navigate('OrderForm', { mode: 'edit', order })}
                        >
                            <View style={styles.editIconPill}>
                                <Ionicons name="create-outline" size={15} color={colors.primary} />
                            </View>
                            <Text style={styles.actionBtnEditText}>Edit Order</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            activeOpacity={0.85}
                            style={[styles.actionBtn, styles.actionBtnWhatsapp]}
                            onPress={handleWhatsApp}
                        >
                            <View style={styles.waIconPill}>
                                <Ionicons name="logo-whatsapp" size={15} color={colors.white} />
                            </View>
                            <Text style={styles.actionBtnWaText}>WhatsApp</Text>
                        </TouchableOpacity>
                    </View>
                </LinearGradient>
            </Animated.View>

            <ScrollView
                contentContainerStyle={{ paddingBottom: 40 }}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadOrder(true)}
                        tintColor={colors.primary}
                    />
                }
            >
                {loading && !order?.customer_name && !routeCustomer?.name ? (
                    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : (
                    <>
                        {/* --- UNIFIED ORDER OVERVIEW CARD --- */}
                        <Animated.View style={[styles.overviewCard, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={styles.overviewGrid}>
                                <View style={[styles.overviewCell, styles.overviewCellBorder]}>
                                    <View style={[styles.overviewIconWrap, { backgroundColor: '#E0F2FE' }]}>
                                        <Ionicons name="wallet-outline" size={18} color="#0284C7" />
                                    </View>
                                    <Text style={styles.overviewLabel}>Total Price</Text>
                                    <Text style={styles.overviewValue} numberOfLines={1}>{priceLabel}</Text>
                                </View>
                                <View style={[styles.overviewCell, styles.overviewCellBorder]}>
                                    <View style={[styles.overviewIconWrap, { backgroundColor: '#D1FAE5' }]}>
                                        <Ionicons name="checkmark-circle-outline" size={18} color="#059669" />
                                    </View>
                                    <Text style={styles.overviewLabel}>Services Done</Text>
                                    <Text style={styles.overviewValue}>{completedServices} / {totalServices}</Text>
                                </View>
                                <View style={styles.overviewCell}>
                                    <View style={[styles.overviewIconWrap, { backgroundColor: '#FEF3C7' }]}>
                                        <Ionicons name="time-outline" size={18} color="#D97706" />
                                    </View>
                                    <Text style={styles.overviewLabel}>Pending</Text>
                                    <Text style={styles.overviewValue}>{pendingServices}</Text>
                                </View>
                            </View>
                        </Animated.View>

                        {/* --- INFO CARDS --- */}
                        <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={styles.cardHeader}>
                                <View style={[styles.iconWrap, { backgroundColor: '#E0F2FE' }]}>
                                    <Ionicons name="person-outline" size={16} color="#0284C7" />
                                </View>
                                <Text style={styles.cardTitle}>Customer Information</Text>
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
                                <Text style={styles.listValue}>{customerAddress}</Text>
                            </View>
                        </Animated.View>

                        <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={styles.cardHeader}>
                                <View style={[styles.iconWrap, { backgroundColor: '#E0F2FE' }]}>
                                    <Ionicons name="cube-outline" size={16} color="#0284C7" />
                                </View>
                                <Text style={styles.cardTitle}>Product Information</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Product Name</Text>
                                <Text style={styles.listValue}>{productName}</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Model</Text>
                                <Text style={styles.listValue}>{productModel}</Text>
                            </View>
                            <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                                <Text style={styles.listLabel}>Sell Price</Text>
                                <Text style={[styles.listValue, { color: '#3B82F6' }]}>{priceLabel}</Text>
                            </View>
                        </Animated.View>

                        <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={styles.cardHeader}>
                                <View style={[styles.iconWrap, { backgroundColor: '#E0F2FE' }]}>
                                    <Ionicons name="card-outline" size={16} color="#0284C7" />
                                </View>
                                <Text style={styles.cardTitle}>Payment Information</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Purchase Date</Text>
                                <Text style={styles.listValue}>{purchaseDate}</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Payment Mode</Text>
                                <View style={isEmi ? styles.badgeBlue : styles.badgeGreen}>
                                    {!isEmi ? <View style={styles.badgeDotGreen} /> : null}
                                    <Text style={isEmi ? styles.badgeTextBlue : styles.badgeTextGreen}>{paymentLabel}</Text>
                                </View>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Down Payment</Text>
                                <Text style={styles.listValue}>{formatRupees(order?.down_payment ?? 0)}</Text>
                            </View>
                            {isEmi ? (
                                <>
                                    <View style={styles.listRow}>
                                        <Text style={styles.listLabel}>Monthly EMI</Text>
                                        <Text style={[styles.listValue, { color: '#3B82F6' }]}>
                                            {formatRupees(order?.emi_amount ?? 0)}/mo
                                        </Text>
                                    </View>
                                    <View style={styles.listRow}>
                                        <Text style={styles.listLabel}>EMI Duration</Text>
                                        <Text style={styles.listValue}>{order?.emi_duration || emiLogs.length || 0} Months</Text>
                                    </View>
                                </>
                            ) : null}
                            <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                                <Text style={styles.listLabel}>Status</Text>
                                <View style={styles.badgeGreen}>
                                    <View style={styles.badgeDotGreen} />
                                    <Text style={styles.badgeTextGreen}>
                                        {isEmi && emiLogs.length > 0 ? `${paidEmiCount}/${emiLogs.length} Paid` : 'Recorded'}
                                    </Text>
                                </View>
                            </View>
                        </Animated.View>

                        {/* --- EMI INSTALLMENT SCHEDULE --- */}
                        {isEmi || emiLogs.length > 0 ? (
                            <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                                <View style={styles.scheduleHeaderRow}>
                                    <View style={[styles.cardHeader, { marginBottom: 0 }]}>
                                        <Ionicons name="wallet-outline" size={16} color="#0284C7" />
                                        <Text style={[styles.cardTitle, { marginLeft: 8 }]}>EMI Installment Schedule</Text>
                                    </View>
                                    <View style={styles.badgeBlue}>
                                        <Text style={styles.badgeTextBlue}>
                                            {emiLogs.length} {emiLogs.length === 1 ? 'EMI' : 'EMIs'}
                                        </Text>
                                    </View>
                                </View>

                                <View style={[styles.progressContainer, { marginTop: 14 }]}>
                                    <Text style={styles.progressTextLabel}>Payment Completion</Text>
                                    <Text style={styles.progressTextValue}>
                                        {paidEmiCount} of {emiLogs.length} ({emiCompletionPct}%)
                                    </Text>
                                    <View style={styles.progressBarBg}>
                                        <View style={[styles.progressBarFill, { width: `${emiCompletionPct}%`, backgroundColor: '#10B981' }]} />
                                    </View>
                                </View>

                                {emiLogs.length === 0 ? (
                                    <Text style={[styles.dateText, { textAlign: 'center', marginLeft: 0 }]}>
                                        No EMI installments recorded for this order.
                                    </Text>
                                ) : (
                                    emiLogs.map((emi) => {
                                        const isPaid = Number(emi.status) === 1;
                                        return (
                                            <TouchableOpacity
                                                key={emi.id}
                                                activeOpacity={0.78}
                                                style={styles.serviceItem}
                                                onPress={() => navigateToEmiDetails(emi)}
                                            >
                                                <View style={styles.serviceHeader}>
                                                    <View>
                                                        <Text style={styles.serviceName}>EMI #{emi.emi_number}</Text>
                                                        <Text style={[styles.dateText, { marginLeft: 0, marginTop: 2 }]}>
                                                            {formatRupees(order?.emi_amount ?? 0)}
                                                        </Text>
                                                    </View>
                                                    <View style={isPaid ? styles.badgeGreen : styles.badgeOrange}>
                                                        <View style={isPaid ? styles.badgeDotGreen : styles.badgeDotOrange} />
                                                        <Text style={isPaid ? styles.badgeTextGreen : styles.badgeTextOrange}>
                                                            {isPaid ? 'Paid' : 'Pending'}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <View style={styles.serviceFooter}>
                                                    <View style={styles.dateWrap}>
                                                        <Ionicons name="calendar-outline" size={14} color={colors.muted} />
                                                        <Text style={styles.dateText}>{formatOrderDate(emi.emi_date)}</Text>
                                                    </View>
                                                    <TouchableOpacity
                                                        activeOpacity={0.8}
                                                        style={styles.viewDetailsBtn}
                                                        onPress={() => navigateToEmiDetails(emi)}
                                                    >
                                                        <Text style={styles.viewDetailsText}>View Details</Text>
                                                        <Ionicons name="chevron-forward" size={14} color={colors.primary} />
                                                    </TouchableOpacity>
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    })
                                )}
                            </Animated.View>
                        ) : null}

                        {/* --- SERVICE SCHEDULE --- */}
                        <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={styles.scheduleHeaderRow}>
                                <View style={[styles.cardHeader, { marginBottom: 0 }]}>
                                    <Ionicons name="construct-outline" size={16} color="#0284C7" />
                                    <Text style={[styles.cardTitle, { marginLeft: 8 }]}>Service Schedule</Text>
                                </View>
                                <View style={styles.badgeBlue}>
                                    <Text style={styles.badgeTextBlue}>
                                        {totalServices} {totalServices === 1 ? 'Service' : 'Services'}
                                    </Text>
                                </View>
                            </View>

                            {/* Progress Bar */}
                            <View style={[styles.progressContainer, { marginTop: 14 }]}>
                                <Text style={styles.progressTextLabel}>Overall Completion</Text>
                                <Text style={styles.progressTextValue}>
                                    {completedServices} of {totalServices} ({completionPct}%)
                                </Text>
                                <View style={styles.progressBarBg}>
                                    <View style={[styles.progressBarFill, { width: `${completionPct}%` }]} />
                                </View>
                            </View>

                            {/* Schedule List */}
                            {serviceLogs.length === 0 ? (
                                <Text style={[styles.dateText, { textAlign: 'center', marginLeft: 0 }]}>
                                    No scheduled services for this order.
                                </Text>
                            ) : (
                                serviceLogs.map((service) => {
                                    const isDone = Number(service.status) === 1;
                                    return (
                                        <TouchableOpacity
                                            key={service.id}
                                            activeOpacity={0.78}
                                            style={styles.serviceItem}
                                            onPress={() => navigateToServiceDetails(service)}
                                        >
                                            <View style={styles.serviceHeader}>
                                                <Text style={styles.serviceName}>Service #{service.service_number}</Text>
                                                <View style={isDone ? styles.badgeGreen : styles.badgeOrange}>
                                                    <View style={isDone ? styles.badgeDotGreen : styles.badgeDotOrange} />
                                                    <Text style={isDone ? styles.badgeTextGreen : styles.badgeTextOrange}>
                                                        {isDone ? 'Done' : 'Pending'}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.serviceFooter}>
                                                <View style={styles.dateWrap}>
                                                    <Ionicons name="calendar-outline" size={14} color={colors.muted} />
                                                    <Text style={styles.dateText}>{formatOrderDate(service.service_date)}</Text>
                                                </View>
                                                <TouchableOpacity
                                                    activeOpacity={0.8}
                                                    style={styles.viewDetailsBtn}
                                                    onPress={() => navigateToServiceDetails(service)}
                                                >
                                                    <Text style={styles.viewDetailsText}>View Details</Text>
                                                    <Ionicons name="chevron-forward" size={14} color={colors.primary} />
                                                </TouchableOpacity>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })
                            )}
                        </Animated.View>
                    </>
                )}
            </ScrollView>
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
    headerTopBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    backBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 7,
        paddingHorizontal: 13,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
    },
    headerDeleteBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(239, 68, 68, 0.28)',
        borderWidth: 1,
        borderColor: 'rgba(254, 202, 202, 0.45)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    backBtnText: { color: colors.white, fontSize: 13, fontFamily: fonts.semiBold, marginLeft: 6 },
    titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
    avatarWrap: {
        width: 48, height: 48, borderRadius: 24,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center', justifyContent: 'center', marginRight: 14,
    },
    avatarText: { color: colors.white, fontSize: 18, fontFamily: fonts.bold },
    headerTitle: { color: colors.white, fontSize: 22, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },

    // Action Buttons
    actionRow: { flexDirection: 'row', gap: 10 },
    actionBtn: {
        flex: 1,
        height: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
        borderRadius: 13,
        gap: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
        elevation: 3,
    },
    actionBtnEdit: { backgroundColor: colors.white },
    actionBtnWhatsapp: { backgroundColor: '#16A34A' },
    editIconPill: {
        width: 24,
        height: 24,
        borderRadius: 8,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    waIconPill: {
        width: 24,
        height: 24,
        borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionBtnEditText: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.primaryDark },
    actionBtnWaText: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.white },

    // Unified Overview Card
    overviewCard: {
        backgroundColor: colors.white,
        borderRadius: 20,
        marginHorizontal: 20,
        marginTop: 18,
        marginBottom: 16,
        paddingVertical: 14,
        paddingHorizontal: 8,
        borderWidth: 1,
        borderColor: '#E6EEF8',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        elevation: 3,
    },
    overviewGrid: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    overviewCell: {
        flex: 1,
        alignItems: 'center',
        paddingHorizontal: 6,
    },
    overviewCellBorder: {
        borderRightWidth: 1,
        borderRightColor: '#F1F5F9',
    },
    overviewIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    overviewLabel: {
        fontSize: 11,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginBottom: 3,
        textAlign: 'center',
    },
    overviewValue: {
        fontSize: 15,
        fontFamily: fonts.extraBold,
        color: colors.text,
        textAlign: 'center',
    },

    // Detail Cards
    card: {
        backgroundColor: colors.white, borderRadius: 16,
        marginHorizontal: 20, marginBottom: 16, padding: 20,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    iconWrap: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
    cardTitle: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },
    listRow: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.03)',
    },
    listLabel: { fontSize: 13, fontFamily: fonts.medium, color: colors.muted },
    listValue: { fontSize: 13, fontFamily: fonts.semiBold, color: colors.text, maxWidth: '60%', textAlign: 'right' },

    // Badges (Green/Blue/Orange)
    badgeGreen: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#D1FAE5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    badgeDotGreen: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#059669', marginRight: 6 },
    badgeTextGreen: { fontSize: 11, fontFamily: fonts.bold, color: '#059669' },

    badgeBlue: { backgroundColor: '#E0F2FE', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    badgeTextBlue: { fontSize: 11, fontFamily: fonts.bold, color: '#0284C7' },

    badgeOrange: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    badgeDotOrange: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D97706', marginRight: 6 },
    badgeTextOrange: { fontSize: 11, fontFamily: fonts.bold, color: '#D97706' },

    // Service Schedule Specific
    scheduleHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    progressContainer: { marginBottom: 20 },
    progressTextLabel: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginBottom: 4 },
    progressTextValue: { alignSelf: 'flex-end', fontSize: 12, fontFamily: fonts.bold, color: colors.text, marginTop: -18 },
    progressBarBg: { height: 6, backgroundColor: colors.background, borderRadius: 3, marginTop: 8, overflow: 'hidden' },
    progressBarFill: { height: '100%', backgroundColor: '#3B82F6', borderRadius: 3 },

    serviceItem: {
        borderWidth: 1, borderColor: colors.border, borderRadius: 12,
        padding: 12, marginBottom: 10,
    },
    serviceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    serviceName: { fontSize: 14, fontFamily: fonts.bold, color: colors.text },
    serviceFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    dateWrap: { flexDirection: 'row', alignItems: 'center' },
    dateText: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginLeft: 6 },
    viewDetailsBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 9,
        gap: 3,
    },
    viewDetailsText: { fontSize: 11.5, fontFamily: fonts.bold, color: colors.primary },
});