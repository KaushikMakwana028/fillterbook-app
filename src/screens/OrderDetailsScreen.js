import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { updateServiceStatus } from '../services/serviceService';
import { updateEmiStatus } from '../services/emiService';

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
    const [markingId, setMarkingId] = useState(0);
    const [markingEmiId, setMarkingEmiId] = useState(0);

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;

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
            if (err?.isStaleSession) return;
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

    const handleMarkDone = async (serviceId) => {
        if (!serviceId || markingId) return;
        setMarkingId(serviceId);
        try {
            await updateServiceStatus(serviceId, 1);
            await loadOrder(false);
        } catch (err) {
            if (err?.isStaleSession) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Update Failed', err?.message || 'Unable to update service status.');
        } finally {
            setMarkingId(0);
        }
    };

    const handleMarkEmiPaid = async (emiId) => {
        if (!emiId || markingEmiId) return;
        setMarkingEmiId(emiId);
        try {
            await updateEmiStatus(emiId, 1);
            await loadOrder(false);
        } catch (err) {
            if (err?.isStaleSession) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Update Failed', err?.message || 'Unable to mark EMI as paid.');
        } finally {
            setMarkingEmiId(0);
        }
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
                            if (err?.isStaleSession) return;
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
                    <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                        <Ionicons name="arrow-back" size={20} color={colors.white} />
                        <Text style={styles.backBtnText}>Back to Orders</Text>
                    </TouchableOpacity>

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
                            style={[styles.actionBtn, styles.actionBtnEdit]}
                            onPress={() => navigation.navigate('OrderForm', { mode: 'edit', order })}
                        >
                            <Ionicons name="pencil-outline" size={14} color="#3B82F6" />
                            <Text style={[styles.actionBtnText, { color: '#3B82F6' }]}>Edit Order</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnWhatsapp]} onPress={handleWhatsApp}>
                            <Ionicons name="logo-whatsapp" size={14} color="#10B981" />
                            <Text style={[styles.actionBtnText, { color: '#10B981' }]}>WhatsApp</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnDelete]} onPress={handleDelete}>
                            <Ionicons name="trash-outline" size={14} color="#EF4444" />
                            <Text style={[styles.actionBtnText, { color: '#EF4444' }]}>Delete</Text>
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
                        {/* --- SUMMARY CARDS (Horizontal) --- */}
                        <Animated.View style={[styles.summaryWrapper, { opacity: fadeAnim }]}>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
                                <View style={styles.summaryCard}>
                                    <View style={[styles.summaryIconWrap, { backgroundColor: '#E0F2FE' }]}>
                                        <Ionicons name="wallet-outline" size={20} color="#0284C7" />
                                    </View>
                                    <View>
                                        <Text style={styles.summaryLabel}>Total Price</Text>
                                        <Text style={styles.summaryValue}>{priceLabel}</Text>
                                    </View>
                                </View>
                                <View style={styles.summaryCard}>
                                    <View style={[styles.summaryIconWrap, { backgroundColor: '#D1FAE5' }]}>
                                        <Ionicons name="checkmark-circle-outline" size={20} color="#059669" />
                                    </View>
                                    <View>
                                        <Text style={styles.summaryLabel}>Services Done</Text>
                                        <Text style={styles.summaryValue}>{completedServices} / {totalServices}</Text>
                                    </View>
                                </View>
                                <View style={styles.summaryCard}>
                                    <View style={[styles.summaryIconWrap, { backgroundColor: '#FEF3C7' }]}>
                                        <Ionicons name="time-outline" size={20} color="#D97706" />
                                    </View>
                                    <View>
                                        <Text style={styles.summaryLabel}>Pending Services</Text>
                                        <Text style={styles.summaryValue}>{pendingServices}</Text>
                                    </View>
                                </View>
                            </ScrollView>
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
                                        const isMarkingEmi = markingEmiId === emi.id;
                                        return (
                                            <TouchableOpacity
                                                key={emi.id}
                                                activeOpacity={0.75}
                                                style={styles.serviceItem}
                                                onPress={() =>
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
                                                    })
                                                }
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
                                                    {!isPaid ? (
                                                        <TouchableOpacity
                                                            style={[styles.markDoneBtn, { backgroundColor: '#10B981' }]}
                                                            disabled={isMarkingEmi}
                                                            onPress={() => handleMarkEmiPaid(emi.id)}
                                                        >
                                                            {isMarkingEmi ? (
                                                                <ActivityIndicator size="small" color={colors.white} />
                                                            ) : (
                                                                <>
                                                                    <Ionicons name="checkmark" size={14} color={colors.white} />
                                                                    <Text style={styles.markDoneText}>Mark Paid</Text>
                                                                </>
                                                            )}
                                                        </TouchableOpacity>
                                                    ) : null}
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
                                    const isMarking = markingId === service.id;
                                    return (
                                        <View key={service.id} style={styles.serviceItem}>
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
                                                {!isDone ? (
                                                    <TouchableOpacity
                                                        style={styles.markDoneBtn}
                                                        disabled={isMarking}
                                                        onPress={() => handleMarkDone(service.id)}
                                                    >
                                                        {isMarking ? (
                                                            <ActivityIndicator size="small" color={colors.white} />
                                                        ) : (
                                                            <>
                                                                <Ionicons name="checkmark" size={14} color={colors.white} />
                                                                <Text style={styles.markDoneText}>Mark Done</Text>
                                                            </>
                                                        )}
                                                    </TouchableOpacity>
                                                ) : null}
                                            </View>
                                        </View>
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
    titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
    avatarWrap: {
        width: 48, height: 48, borderRadius: 24,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center', justifyContent: 'center', marginRight: 14,
    },
    avatarText: { color: colors.white, fontSize: 18, fontFamily: fonts.bold },
    headerTitle: { color: colors.white, fontSize: 22, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },

    // Action Buttons
    actionRow: { flexDirection: 'row', gap: 8 },
    actionBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, flex: 1,
    },
    actionBtnEdit: { backgroundColor: colors.white },
    actionBtnWhatsapp: { backgroundColor: '#ECFDF5' },
    actionBtnDelete: { backgroundColor: '#FEF2F2' },
    actionBtnText: { fontSize: 12, fontFamily: fonts.bold, marginLeft: 4 },

    // Summary Horizontal Scroll
    summaryWrapper: { marginTop: 20, marginBottom: 16 },
    summaryCard: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: colors.white, padding: 16, borderRadius: 16,
        width: 180,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
    },
    summaryIconWrap: {
        width: 36, height: 36, borderRadius: 10,
        alignItems: 'center', justifyContent: 'center', marginRight: 12,
    },
    summaryLabel: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted, marginBottom: 4 },
    summaryValue: { fontSize: 15, fontFamily: fonts.extraBold, color: colors.text },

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
    markDoneBtn: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#3B82F6',
        paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8,
    },
    markDoneText: { fontSize: 11, fontFamily: fonts.bold, color: colors.white, marginLeft: 4 },
});