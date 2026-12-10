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
import { fetchCustomers } from '../services/customerService';
import PaginationBar from '../components/PaginationBar';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';

const AVATAR_COLORS = ['#EC4899', '#8B5CF6', '#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#14B8A6'];
const PER_PAGE = 10;

export default function CustomersScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const [customers, setCustomers] = useState([]);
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
    const stateRef = useRef({ search: '', page: 1, hasItems: false });
    useEffect(() => {
        stateRef.current = { search, page, hasItems: customers.length > 0 };
    });

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadCustomers = useCallback(async ({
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
            let res = await fetchCustomers({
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
                res = await fetchCustomers({
                    search: searchText,
                    page: activePage,
                    per_page: PER_PAGE,
                });
                if (reqId !== requestSeqRef.current) return;
                list = Array.isArray(res?.data) ? res.data : [];
                meta = res?.meta || {};
                resolvedLastPage = Number(meta.last_page ?? 1);
            }

            const total = Number(res?.total ?? meta.total ?? list.length);
            const resolvedPage = Number(meta.page ?? activePage);

            setCustomers(list);
            setTotalCount(total);
            setPage(resolvedPage);
            setLastPage(resolvedLastPage);
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            setError(err?.message || 'Unable to load customers.');
        } finally {
            setLoading(false);
            setRefreshing(false);
            setLoadingPage(false);
        }
    }, [clearSession]);

    useFocusEffect(
        useCallback(() => {
            loadCustomers();
        }, [loadCustomers])
    );

    const handleSearchChange = (text) => {
        setSearch(text);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => {
            loadCustomers({ searchText: text, targetPage: 1 });
        }, 350);
    };

    const handlePageChange = (targetPage) => {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        loadCustomers({ searchText: search, targetPage, isPageSwitch: true });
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
                        <View style={styles.headerLeft}>
                            <TouchableOpacity style={styles.backIconBtn} onPress={() => navigation.goBack()}>
                                <Ionicons name="arrow-back" size={20} color={colors.white} />
                            </TouchableOpacity>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.headerTitle}>
                                    {totalCount} {totalCount === 1 ? 'customer' : 'customers'}
                                </Text>
                                <Text style={styles.headerSub}>Everyone in your customer directory</Text>
                            </View>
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
                        placeholder="Find a customer by name, mobile..."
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

            {/* --- CUSTOMER LIST --- */}
            <KeyboardAwareScrollView
                ref={scrollRef}
                contentContainerStyle={{ paddingBottom: 40, paddingTop: 8 }}
                showsVerticalScrollIndicator={false}
                keyboardDismissMode="on-drag"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadCustomers({ searchText: search, targetPage: page, isRefresh: true })}
                        tintColor={colors.primary}
                    />
                }
            >
                {loading && customers.length === 0 ? (
                    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : error && customers.length === 0 ? (
                    <View style={{ paddingVertical: 32, paddingHorizontal: 24, alignItems: 'center' }}>
                        <Text style={[styles.footerText, { color: colors.error, marginBottom: 12 }]}>{error}</Text>
                        <TouchableOpacity
                            style={[styles.orderBadge, { paddingHorizontal: 14, paddingVertical: 8 }]}
                            onPress={() => loadCustomers({ searchText: search, targetPage: 1, append: false })}
                        >
                            <Text style={styles.orderText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : customers.length === 0 ? (
                    <Text style={styles.footerText}>No customers found</Text>
                ) : (
                    customers.map((item, index) => {
                        const avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length];
                        const ordersCount = Number(item.total_orders ?? item.orders ?? 0);
                        const phone = item.mobile || item.phone || '-';
                        const address = item.address || item.customer_area || '-';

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
                                    onPress={() => navigation.navigate('CustomerDetails', { customer: item, customerId: item.id })}
                                >
                                    <View style={styles.cardHeader}>
                                        <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
                                            <Text style={styles.avatarText}>{getInitials(item.name)}</Text>
                                        </View>
                                        <View style={styles.nameWrap}>
                                            <Text style={styles.customerName} numberOfLines={1}>
                                                {item.name || 'Customer'}
                                            </Text>
                                            {item.id ? (
                                                <Text style={styles.customerCode}>
                                                    CUS-{String(item.id).padStart(5, '0')}
                                                </Text>
                                            ) : null}
                                        </View>
                                        <View style={styles.orderBadge}>
                                            <View style={styles.orderDot} />
                                            <Text style={styles.orderText}>
                                                {ordersCount} {ordersCount === 1 ? 'order' : 'orders'}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.divider} />

                                    <View style={styles.detailsSection}>
                                        <View style={styles.detailsRow}>
                                            <Ionicons name="call-outline" size={16} color={colors.primary} />
                                            <Text style={styles.detailText}>{phone}</Text>
                                        </View>
                                        <View style={styles.detailsRow}>
                                            <Ionicons name="location-outline" size={16} color={colors.primary} />
                                            <Text style={styles.detailText} numberOfLines={2}>{address}</Text>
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
                    currentCount={customers.length}
                    perPage={PER_PAGE}
                    loading={loadingPage}
                    onPageChange={handlePageChange}
                    itemLabel={totalCount === 1 ? 'customer' : 'customers'}
                />
            </KeyboardAwareScrollView>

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
    headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 },
    backIconBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: { color: colors.white, fontSize: 24, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },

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
        backgroundColor: colors.white,
        borderRadius: 16,
        marginHorizontal: 20,
        marginBottom: 12,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.03)',
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        paddingBottom: 12,
    },
    avatar: {
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 14,
    },
    avatarText: { color: colors.white, fontSize: 16, fontFamily: fonts.bold },
    nameWrap: { flex: 1, marginRight: 10 },
    customerName: { fontSize: 16, fontFamily: fonts.bold, color: colors.text },
    customerCode: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginTop: 2 },

    // Order Badge
    orderBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
    },
    orderDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#3B82F6',
        marginRight: 6,
    },
    orderText: { fontSize: 11, fontFamily: fonts.bold, color: '#3B82F6' },

    // Details
    divider: {
        height: 1,
        backgroundColor: colors.border,
        marginHorizontal: 16,
        opacity: 0.5,
    },
    detailsSection: {
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 14,
        gap: 8,
    },
    detailsRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    detailText: {
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.text,
        marginLeft: 8,
        flex: 1,
    },

    // Footer
    footerText: {
        textAlign: 'center',
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 10,
        marginBottom: 20,
    },
});