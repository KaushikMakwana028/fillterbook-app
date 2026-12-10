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
    Modal,
    TextInput,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { KeyboardAwareModalContainer } from '../components/KeyboardAwareScrollView';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import {
    deleteCustomer,
    fetchCustomerDetails,
    updateCustomer,
} from '../services/customerService';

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

export default function CustomerDetailsScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const routeCustomer = route?.params?.customer || null;
    const customerId = Number(route?.params?.customerId || routeCustomer?.id || 0);

    const [customer, setCustomer] = useState(routeCustomer || {});
    const [orders, setOrders] = useState([]);
    const [ordersTotal, setOrdersTotal] = useState(Number(routeCustomer?.total_orders ?? 0));
    const [totalSpent, setTotalSpent] = useState(0);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Edit modal state
    const [editVisible, setEditVisible] = useState(false);
    const [editForm, setEditForm] = useState({ name: '', mobile: '', address: '' });
    const [saving, setSaving] = useState(false);

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));
    const hasLoadedRef = useRef(false);

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadDetails = useCallback(async (isRefresh = false) => {
        if (!customerId) {
            setLoading(false);
            return;
        }
        if (isRefresh) setRefreshing(true);
        else if (!hasLoadedRef.current) setLoading(true);

        try {
            const res = await fetchCustomerDetails(customerId, { page: 1, per_page: 50 });
            if (res?.data) {
                setCustomer(res.data);
            }
            const list = Array.isArray(res?.orders) ? res.orders : [];
            setOrders(list);
            setOrdersTotal(Number(res?.orders_meta?.total ?? list.length ?? res?.data?.total_orders ?? 0));
            setTotalSpent(Number(res?.total_spent ?? 0));
            hasLoadedRef.current = true;
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to load customer details.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [clearSession, customerId]);

    useFocusEffect(
        useCallback(() => {
            loadDetails(false);
        }, [loadDetails])
    );

    const getInitials = (name) => {
        const parts = String(name || 'C').trim().split(/\s+/).filter(Boolean);
        if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
        return (parts[0] || 'C').substring(0, 2).toUpperCase();
    };

    const displayName = customer?.name || 'Customer';
    const displayMobile = customer?.mobile || customer?.phone || '-';
    const displayAddress = customer?.address || customer?.customer_area || '-';
    const displayCode = customer?.id
        ? `CUS-${String(customer.id).padStart(5, '0')}`
        : (customer?.customerId || '');

    const cashCount = orders.filter((o) => Number(o.payment_type) !== 1).length;
    const emiCount = orders.filter((o) => Number(o.payment_type) === 1).length;
    const paymentSummary = emiCount > 0 && cashCount > 0
        ? `${cashCount} Cash • ${emiCount} EMI`
        : emiCount > 0
            ? `${emiCount} EMI`
            : `${cashCount} Cash`;

    const openEditModal = () => {
        setEditForm({
            name: customer?.name || '',
            mobile: customer?.mobile || customer?.phone || '',
            address: customer?.address || '',
        });
        setEditVisible(true);
    };

    const handleSaveEdit = async () => {
        if (saving) return;
        if (!editForm.name.trim() || editForm.mobile.replace(/\D/g, '').length < 10) {
            appAlert('Validation', 'Please enter a valid customer name and 10-digit mobile number.');
            return;
        }
        setSaving(true);
        try {
            const res = await updateCustomer(customerId, {
                name: editForm.name.trim(),
                mobile: editForm.mobile.replace(/\D/g, '').slice(-10),
                address: editForm.address.trim(),
            });
            if (res?.data) setCustomer(res.data);
            setEditVisible(false);
            appAlert('Updated', res?.message || 'Customer updated successfully.');
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Update Failed', err?.message || 'Unable to update customer.');
        } finally {
            setSaving(false);
        }
    };

    const handleCall = () => {
        const digits = String(displayMobile).replace(/\D/g, '');
        if (!digits) return;
        Linking.openURL(`tel:${digits}`);
    };

    const handleWhatsApp = () => {
        const digits = String(displayMobile).replace(/\D/g, '');
        if (!digits) return;
        const waNumber = digits.length === 10 ? `91${digits}` : digits;
        Linking.openURL(`https://wa.me/${waNumber}`);
    };

    const handleDelete = () => {
        if (!customerId) return;
        appAlert(
            'Delete Customer',
            `Are you sure you want to delete ${displayName}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteCustomer(customerId);
                            navigation.goBack();
                        } catch (err) {
                            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
                            if (err?.status === 401) {
                                await clearSession();
                                return;
                            }
                            appAlert('Delete Failed', err?.message || 'Unable to delete customer.');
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
                            <Text style={styles.backBtnText}>Back to Customers</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.headerDeleteBtn}
                            activeOpacity={0.8}
                            onPress={handleDelete}
                            accessibilityLabel="Delete customer"
                        >
                            <Ionicons name="trash-outline" size={18} color="#FEE2E2" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.titleRow}>
                        <View style={styles.avatarWrap}>
                            <Text style={styles.avatarText}>{getInitials(displayName)}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.headerTitle}>{displayName}</Text>
                            <Text style={styles.headerSub}>
                                {displayCode ? `${displayCode} • Customer Directory` : 'Customer Directory'}
                            </Text>
                        </View>
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.actionRow}>
                        <TouchableOpacity activeOpacity={0.85} style={[styles.actionBtn, styles.actionBtnEdit]} onPress={openEditModal}>
                            <View style={styles.editIconPill}>
                                <Ionicons name="create-outline" size={15} color={colors.primary} />
                            </View>
                            <Text style={styles.actionBtnEditText}>Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity activeOpacity={0.85} style={[styles.actionBtn, styles.actionBtnWhatsapp]} onPress={handleWhatsApp}>
                            <View style={styles.waIconPill}>
                                <Ionicons name="logo-whatsapp" size={15} color={colors.white} />
                            </View>
                            <Text style={styles.actionBtnWaText}>WhatsApp</Text>
                        </TouchableOpacity>
                        <TouchableOpacity activeOpacity={0.85} style={[styles.actionBtn, styles.actionBtnCall]} onPress={handleCall}>
                            <View style={styles.callIconPill}>
                                <Ionicons name="call-outline" size={15} color={colors.white} />
                            </View>
                            <Text style={styles.actionBtnCallText}>Call</Text>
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
                        onRefresh={() => loadDetails(true)}
                        tintColor={colors.primary}
                    />
                }
            >
                {/* --- TOP DETAILS CARDS (Side-by-Side) --- */}
                <Animated.View style={[styles.gridRow, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>

                    {/* Customer Details Card */}
                    <View style={styles.cardHalf}>
                        <View style={styles.cardHeader}>
                            <View style={styles.iconWrap}><Ionicons name="person-outline" size={16} color={colors.primary} /></View>
                            <Text style={styles.cardTitle}>Customer Details</Text>
                        </View>
                        <View style={styles.listRow}>
                            <Text style={styles.listLabel}>Full Name</Text>
                            <Text style={styles.listValue}>{displayName}</Text>
                        </View>
                        <View style={styles.listRow}>
                            <Text style={styles.listLabel}>Mobile Number</Text>
                            <Text style={[styles.listValue, { color: '#3B82F6' }]}>{displayMobile}</Text>
                        </View>
                        <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                            <Text style={styles.listLabel}>Address</Text>
                            <Text style={styles.listValue}>{displayAddress}</Text>
                        </View>
                    </View>

                    {/* Order Summary Card */}
                    <View style={styles.cardHalf}>
                        <View style={styles.cardHeader}>
                            <View style={styles.iconWrap}><Ionicons name="stats-chart-outline" size={16} color={colors.primary} /></View>
                            <Text style={styles.cardTitle}>Order Summary</Text>
                        </View>
                        <View style={styles.listRow}>
                            <Text style={styles.listLabel}>Total Orders</Text>
                            <Text style={styles.listValue}>{ordersTotal}</Text>
                        </View>
                        <View style={styles.listRow}>
                            <Text style={styles.listLabel}>Total Spend</Text>
                            <Text style={styles.listValue}>{formatRupees(totalSpent)}</Text>
                        </View>
                        <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                            <Text style={styles.listLabel}>Cash vs EMI</Text>
                            <View style={[styles.badgeGreen, { alignSelf: 'flex-start', marginTop: 2 }]}>
                                <View style={styles.badgeDotGreen} />
                                <Text style={styles.badgeTextGreen}>{paymentSummary}</Text>
                            </View>
                        </View>
                    </View>
                </Animated.View>

                {/* --- ORDERS LIST --- */}
                <Animated.View style={[styles.cardFull, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeaderRow}>
                        <Text style={styles.cardTitleFull}>Orders by this Customer</Text>
                        <View style={styles.badgeBlue}>
                            <Text style={styles.badgeTextBlue}>
                                {ordersTotal} {ordersTotal === 1 ? 'record' : 'records'}
                            </Text>
                        </View>
                    </View>

                    {loading && orders.length === 0 ? (
                        <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                            <ActivityIndicator size="small" color={colors.primary} />
                        </View>
                    ) : orders.length === 0 ? (
                        <Text style={[styles.dateText, { textAlign: 'center', paddingVertical: 16 }]}>
                            No orders found for this customer.
                        </Text>
                    ) : (
                        orders.map((item, index) => {
                            const orderCode = item.order_code || `ORD-${String(item.id).padStart(5, '0')}`;
                            const isEmi = Number(item.payment_type) === 1;
                            const paymentLabel = isEmi ? 'EMI' : 'Cash';
                            const servicesCount = item.total_services;

                            return (
                                <TouchableOpacity
                                    key={item.id ?? index}
                                    activeOpacity={0.7}
                                    style={styles.orderRow}
                                    onPress={() => navigation.navigate('OrderDetails', { order: item, orderId: item.id, customer })}
                                >
                                    {/* Order ID & Product */}
                                    <View style={styles.orderTopRow}>
                                        <View style={{ flex: 1, marginRight: 8 }}>
                                            <Text style={styles.orderId}>{orderCode}</Text>
                                            <View style={styles.productRow}>
                                                <Ionicons name="cube-outline" size={14} color={colors.muted} />
                                                <Text style={styles.productText}>
                                                    {item.product_name || 'Product'}
                                                    {item.product_modal ? ` (${item.product_modal})` : ''}
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={styles.qrPlaceholder}>
                                            <Ionicons name="qr-code-outline" size={24} color={colors.text} />
                                        </View>
                                    </View>

                                    {/* Date & Price */}
                                    <View style={styles.orderMidRow}>
                                        <View style={styles.dateRow}>
                                            <Ionicons name="calendar-outline" size={14} color={colors.muted} />
                                            <Text style={styles.dateText}>{formatOrderDate(item.date_of_purchase || item.created_at)}</Text>
                                        </View>
                                        <Text style={styles.priceText}>{formatRupees(item.price)}</Text>
                                    </View>

                                    {/* Badges */}
                                    <View style={styles.badgesRow}>
                                        <View style={styles.badgeGreen}>
                                            <View style={styles.badgeDotGreen} />
                                            <Text style={styles.badgeTextGreen}>{paymentLabel}</Text>
                                        </View>
                                        {servicesCount !== undefined && servicesCount !== null ? (
                                            <View style={styles.badgeGray}>
                                                <Ionicons name="construct-outline" size={12} color={colors.primaryDark} />
                                                <Text style={styles.badgeTextGray}>
                                                    {servicesCount} {Number(servicesCount) === 1 ? 'service' : 'services'}
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>
                                </TouchableOpacity>
                            );
                        })
                    )}
                </Animated.View>

            </ScrollView>

            {/* --- EDIT CUSTOMER MODAL --- */}
            <Modal visible={editVisible} transparent animationType="fade" onRequestClose={() => setEditVisible(false)}>
                <KeyboardAwareModalContainer
                    backdropStyle={styles.modalBackdrop}
                    scrollContentStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 20 }}
                >
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Edit Customer</Text>

                        <Text style={styles.modalLabel}>Full Name</Text>
                        <TextInput
                            style={styles.modalInput}
                            value={editForm.name}
                            onChangeText={(t) => setEditForm((p) => ({ ...p, name: t }))}
                            placeholder="Customer name"
                            placeholderTextColor="#9FB0C5"
                        />

                        <Text style={styles.modalLabel}>Mobile Number</Text>
                        <TextInput
                            style={styles.modalInput}
                            value={editForm.mobile}
                            onChangeText={(t) => setEditForm((p) => ({ ...p, mobile: t.replace(/\D/g, '') }))}
                            keyboardType="number-pad"
                            maxLength={10}
                            placeholder="10-digit mobile number"
                            placeholderTextColor="#9FB0C5"
                        />

                        <Text style={styles.modalLabel}>Address</Text>
                        <TextInput
                            style={[styles.modalInput, { height: 76, textAlignVertical: 'top', paddingTop: 10 }]}
                            value={editForm.address}
                            onChangeText={(t) => setEditForm((p) => ({ ...p, address: t }))}
                            multiline
                            placeholder="Address"
                            placeholderTextColor="#9FB0C5"
                        />

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                disabled={saving}
                                onPress={() => setEditVisible(false)}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.modalSaveBtn}
                                disabled={saving}
                                onPress={handleSaveEdit}
                            >
                                {saving ? (
                                    <ActivityIndicator size="small" color={colors.white} />
                                ) : (
                                    <Text style={styles.modalSaveText}>Save</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAwareModalContainer>
            </Modal>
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
        flexDirection: 'row', alignItems: 'center',
        paddingVertical: 7, paddingHorizontal: 13,
        backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20,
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

    // Actions
    actionRow: { flexDirection: 'row', gap: 9 },
    actionBtn: {
        flex: 1,
        height: 43,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 10,
        borderRadius: 13,
        gap: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
        elevation: 3,
    },
    actionBtnEdit: { backgroundColor: colors.white },
    actionBtnWhatsapp: { backgroundColor: '#16A34A' },
    actionBtnCall: {
        backgroundColor: 'rgba(255,255,255,0.18)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.32)',
    },
    editIconPill: {
        width: 24, height: 24, borderRadius: 8, backgroundColor: '#EFF6FF',
        alignItems: 'center', justifyContent: 'center',
    },
    waIconPill: {
        width: 24, height: 24, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center', justifyContent: 'center',
    },
    callIconPill: {
        width: 24, height: 24, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center', justifyContent: 'center',
    },
    actionBtnEditText: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.primaryDark },
    actionBtnWaText: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.white },
    actionBtnCallText: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.white },

    // Grid Row (Cards side-by-side)
    gridRow: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        marginTop: 16,
        gap: 12,
    },
    cardHalf: {
        flex: 1,
        backgroundColor: colors.white,
        borderRadius: 16,
        padding: 14,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
    },

    // Full Width Card (Orders List)
    cardFull: {
        backgroundColor: colors.white,
        borderRadius: 16,
        marginHorizontal: 20,
        marginTop: 16,
        padding: 16,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
    },

    // Card Typography
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    iconWrap: { width: 28, height: 28, borderRadius: 8, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center', marginRight: 8 },
    cardTitle: { flex: 1, fontSize: 13, fontFamily: fonts.bold, color: colors.text },
    cardTitleFull: { fontSize: 14, fontFamily: fonts.bold, color: colors.text },

    listRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.04)' },
    listLabel: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted, marginBottom: 3 },
    listValue: { fontSize: 13, fontFamily: fonts.semiBold, color: colors.text },

    // Order Row Styles
    orderRow: {
        borderWidth: 1, borderColor: colors.border, borderRadius: 12,
        padding: 12, marginBottom: 12,
    },
    orderTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
    orderId: { fontSize: 13, fontFamily: fonts.bold, color: '#3B82F6', marginBottom: 4 },
    productRow: { flexDirection: 'row', alignItems: 'center' },
    productText: { fontSize: 12, fontFamily: fonts.semiBold, color: colors.text, marginLeft: 6 },
    qrPlaceholder: { padding: 4, backgroundColor: colors.background, borderRadius: 6 },

    orderMidRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    dateRow: { flexDirection: 'row', alignItems: 'center' },
    dateText: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted, marginLeft: 6 },
    priceText: { fontSize: 13, fontFamily: fonts.extraBold, color: colors.text },

    badgesRow: { flexDirection: 'row', gap: 8 },

    // Badges
    badgeGreen: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#D1FAE5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    badgeDotGreen: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#059669', marginRight: 6 },
    badgeTextGreen: { fontSize: 10, fontFamily: fonts.bold, color: '#059669' },

    badgeBlue: { backgroundColor: '#E0F2FE', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    badgeTextBlue: { fontSize: 11, fontFamily: fonts.bold, color: '#0284C7' },

    badgeGray: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
    badgeTextGray: { fontSize: 10, fontFamily: fonts.bold, color: colors.text, marginLeft: 4 },

    // Edit Modal
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    modalCard: {
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 20,
    },
    modalTitle: {
        fontSize: 18,
        fontFamily: fonts.bold,
        color: colors.text,
        marginBottom: 14,
    },
    modalLabel: {
        fontSize: 12,
        fontFamily: fonts.semiBold,
        color: colors.muted,
        marginBottom: 6,
        marginTop: 10,
    },
    modalInput: {
        height: 46,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
        paddingHorizontal: 12,
        fontSize: 14,
        fontFamily: fonts.medium,
        color: colors.text,
    },
    modalActions: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 20,
    },
    modalCancelBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalCancelText: {
        fontSize: 14,
        fontFamily: fonts.bold,
        color: colors.muted,
    },
    modalSaveBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalSaveText: {
        fontSize: 14,
        fontFamily: fonts.bold,
        color: colors.white,
    },
});