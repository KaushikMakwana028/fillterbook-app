import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    Animated,
    ActivityIndicator,
    RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { useAuth } from '../context/AuthContext';
import { fetchOrders } from '../services/orderService';
import PaginationBar from '../components/PaginationBar';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';

const AVATAR_COLORS = ['#EC4899', '#8B5CF6', '#10B981', '#3B82F6', '#F59E0B', '#14B8A6'];
const PER_PAGE = 10;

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

export default function OrdersScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const [orders, setOrders] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingPage, setLoadingPage] = useState(false);
    const [error, setError] = useState('');

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));
    const searchTimer = useRef(null);
    const scrollRef = useRef(null);
    const requestSeqRef = useRef(0);
    const resetPageOnFocusRef = useRef(false);
    const stateRef = useRef({ search: '', page: 1, hasItems: false });
    useEffect(() => {
        stateRef.current = { search, page, hasItems: orders.length > 0 };
    });

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadOrders = useCallback(async ({
        searchText = stateRef.current.search,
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
            let res = await fetchOrders({
                search: searchText,
                page: activePage,
                per_page: PER_PAGE,
            });
            if (reqId !== requestSeqRef.current) return;
            let list = Array.isArray(res?.data) ? res.data : [];
            let meta = res?.meta || {};
            let resolvedLastPage = Number(meta.last_page ?? 1);

            if (list.length === 0 && resolvedLastPage > 0 && activePage > resolvedLastPage) {
                activePage = resolvedLastPage;
                res = await fetchOrders({
                    search: searchText,
                    page: activePage,
                    per_page: PER_PAGE,
                });
                if (reqId !== requestSeqRef.current) return;
                list = Array.isArray(res?.data) ? res.data : [];
                meta = res?.meta || {};
                resolvedLastPage = Number(meta.last_page ?? 1);
            }

            const total = Number(meta.total ?? res?.total_orders ?? list.length);
            const resolvedPage = Number(meta.page ?? activePage);

            setOrders(list);
            setTotalCount(total);
            setPage(resolvedPage);
            setLastPage(resolvedLastPage);
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            setError(err?.message || 'Unable to load orders.');
        } finally {
            setLoading(false);
            setRefreshing(false);
            setLoadingPage(false);
        }
    }, [clearSession]);

    useFocusEffect(
        useCallback(() => {
            if (resetPageOnFocusRef.current) {
                resetPageOnFocusRef.current = false;
                setPage(1);
                loadOrders({ targetPage: 1 });
                return;
            }
            loadOrders();
        }, [loadOrders])
    );

    const handleSearchChange = (text) => {
        setSearch(text);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => {
            loadOrders({ searchText: text, targetPage: 1 });
        }, 350);
    };

    const handlePageChange = (targetPage) => {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        loadOrders({ searchText: search, targetPage, isPageSwitch: true });
    };

    useEffect(() => {
        return () => {
            if (searchTimer.current) clearTimeout(searchTimer.current);
        };
    }, []);

    const getInitials = (name) => {
        const parts = String(name || 'C').trim().split(/\s+/).filter(Boolean);
        if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
        return (parts[0] || 'C').substring(0, 2).toUpperCase();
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
                    style={[styles.header, { paddingTop: insets.top + 20 }]}
                >
                    <View style={styles.headerTopRow}>
                        <View>
                            <Text style={styles.headerTitle}>
                                {totalCount} {totalCount === 1 ? 'order' : 'orders'}
                            </Text>
                            <Text style={styles.headerSub}>Manage and view all customer orders</Text>
                        </View>
                    </View>
                </LinearGradient>
            </Animated.View>

            {/* --- SEARCH BAR ONLY --- */}
            <Animated.View style={[styles.searchSection, { opacity: fadeAnim }]}>
                <View style={styles.searchBox}>
                    <Ionicons name="search-outline" size={20} color={colors.muted} style={{ marginRight: 8 }} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search order ID, customer, product..."
                        placeholderTextColor="#9FB0C5"
                        value={search}
                        onChangeText={handleSearchChange}
                        returnKeyType="search"
                    />
                    {search ? (
                        <TouchableOpacity onPress={() => handleSearchChange('')}>
                            <Ionicons name="close-circle" size={18} color={colors.muted} />
                        </TouchableOpacity>
                    ) : null}
                </View>
            </Animated.View>

            {/* --- ORDER LIST --- */}
            <KeyboardAwareScrollView
                ref={scrollRef}
                contentContainerStyle={{ paddingBottom: 96, paddingTop: 8 }}
                showsVerticalScrollIndicator={false}
                keyboardDismissMode="on-drag"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadOrders({ searchText: search, targetPage: page, isRefresh: true })}
                        tintColor={colors.primary}
                    />
                }
            >
                {loading && orders.length === 0 ? (
                    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : error && orders.length === 0 ? (
                    <View style={{ paddingVertical: 32, paddingHorizontal: 24, alignItems: 'center' }}>
                        <Text style={[styles.footerText, { color: colors.error, marginBottom: 12 }]}>{error}</Text>
                        <TouchableOpacity
                            style={styles.retryBtn}
                            onPress={() => loadOrders({ searchText: search, targetPage: 1, append: false })}
                        >
                            <Text style={styles.retryText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : orders.length === 0 ? (
                    <Text style={styles.footerText}>No orders found</Text>
                ) : (
                    orders.map((item, index) => {
                        const avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length];
                        const orderCode = item.order_code || `ORD-${String(item.id).padStart(5, '0')}`;
                        const customerName = item.customer_name || item.customer || 'Customer';
                        const phone = item.customer_mobile || item.phone || '-';
                        const productName = item.product_name || item.product || '-';
                        const dateLabel = formatOrderDate(item.date_of_purchase || item.date || item.created_at);
                        const priceLabel = formatRupees(item.price ?? 0);
                        const isEmi = Number(item.payment_type) === 1;
                        const paymentLabel = item.payment_type_label || (isEmi ? 'EMI' : 'Cash');

                        return (
                            <Animated.View
                                key={item.id ?? index}
                                style={[
                                    styles.card,
                                    { opacity: fadeAnim },
                                ]}
                            >
                                <TouchableOpacity
                                    activeOpacity={0.7}
                                    onPress={() => navigation.navigate('OrderDetails', { order: item, orderId: item.id })}
                                >
                                    <View style={styles.cardHeader}>
                                        <Text style={styles.orderId}>{orderCode}</Text>
                                        <View style={styles.paymentBadge}>
                                            <View style={styles.paymentDot} />
                                            <Text style={styles.paymentText}>{paymentLabel}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.divider} />

                                    <View style={styles.customerRow}>
                                        <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
                                            <Text style={styles.avatarText}>{getInitials(customerName)}</Text>
                                        </View>
                                        <View style={{ flex: 1, marginRight: 8 }}>
                                            <Text style={styles.customerName}>{customerName}</Text>
                                            <Text style={styles.customerPhone}>{phone}</Text>
                                        </View>
                                        <Text style={styles.price}>{priceLabel}</Text>
                                    </View>

                                    <View style={styles.detailsBox}>
                                        <View style={[styles.detailRow, { marginRight: 8 }]}>
                                            <Ionicons name="cube-outline" size={16} color={colors.primary} />
                                            <Text style={styles.detailText} numberOfLines={1}>{productName}</Text>
                                        </View>
                                        <View style={styles.detailRow}>
                                            <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                                            <Text style={styles.detailText}>{dateLabel}</Text>
                                        </View>
                                    </View>
                                </TouchableOpacity>
                            </Animated.View>
                        );
                    })
                )}

                <PaginationBar
                    page={page}
                    lastPage={lastPage}
                    totalCount={totalCount}
                    currentCount={orders.length}
                    perPage={PER_PAGE}
                    loading={loadingPage}
                    onPageChange={handlePageChange}
                    itemLabel={totalCount === 1 ? 'order' : 'orders'}
                />
            </KeyboardAwareScrollView>

            {/* --- STICKY + ADD ORDER BUTTON ABOVE BOTTOM BAR --- */}
            <TouchableOpacity
                activeOpacity={0.85}
                style={styles.fab}
                onPress={() => {
                    resetPageOnFocusRef.current = true;
                    navigation.navigate('OrderForm', { mode: 'add' });
                }}
            >
                <Ionicons name="add" size={28} color={colors.white} />
            </TouchableOpacity>

        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header
    header: {
        paddingHorizontal: 20,
        paddingBottom: 50,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    headerTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    headerTitle: { color: colors.white, fontSize: 24, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 6, fontSize: 13, fontFamily: fonts.medium },

    // Search Section
    searchSection: {
        paddingHorizontal: 20,
        marginTop: -26,
        marginBottom: 16,
    },
    searchBox: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white,
        height: 52, borderRadius: 14, paddingHorizontal: 16,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1, shadowRadius: 10, elevation: 6,
    },
    searchInput: { flex: 1, fontSize: 14, fontFamily: fonts.medium, color: colors.text, height: '100%' },

    // Cards
    card: {
        backgroundColor: colors.white, borderRadius: 16, marginHorizontal: 20, marginBottom: 12,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
        borderWidth: 1, borderColor: 'rgba(0,0,0,0.03)',
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, paddingBottom: 12 },
    orderId: { fontSize: 13, fontFamily: fonts.bold, color: '#3B82F6' },
    paymentBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(16, 185, 129, 0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    paymentDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981', marginRight: 6 },
    paymentText: { fontSize: 11, fontFamily: fonts.bold, color: '#10B981' },

    divider: { height: 1, backgroundColor: colors.border, marginHorizontal: 16, opacity: 0.5 },

    customerRow: { flexDirection: 'row', alignItems: 'center', padding: 16, paddingTop: 12, paddingBottom: 12 },
    avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
    avatarText: { color: colors.white, fontSize: 14, fontFamily: fonts.bold },
    customerName: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },
    customerPhone: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginTop: 2 },
    price: { fontSize: 16, fontFamily: fonts.extraBold, color: colors.text },

    detailsBox: { flexDirection: 'row', backgroundColor: colors.background, padding: 12, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
    detailRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    detailText: { fontSize: 12, fontFamily: fonts.semiBold, color: colors.text, marginLeft: 6 },

    // Footer
    footerText: { textAlign: 'center', fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginTop: 10, marginBottom: 20 },
    retryBtn: {
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 12,
    },
    retryText: { fontSize: 13, fontFamily: fonts.bold, color: colors.primary },
    fab: {
        position: 'absolute',
        right: 20,
        bottom: 18,
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primary,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.28,
        shadowRadius: 10,
        elevation: 8,
    },
});