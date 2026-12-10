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
import { fetchEmis } from '../services/emiService';
import MonthYearFilter from '../components/MonthYearFilter';
import PaginationBar from '../components/PaginationBar';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';

const AVATAR_COLORS = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899', '#14B8A6'];
const PER_PAGE = 10;

const FILTERS = [
    { key: '', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'paid', label: 'Paid' },
];

const formatDate = (dateStr) => {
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

export default function EmiScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const [emis, setEmis] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [counts, setCounts] = useState({ total: 0, pending: 0, paid: 0 });
    const [statusFilter, setStatusFilter] = useState('');
    const [monthFilter, setMonthFilter] = useState(() => String(new Date().getMonth() + 1));
    const [yearFilter, setYearFilter] = useState(() => String(new Date().getFullYear()));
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
    const stateRef = useRef({
        search: '',
        status: '',
        month: String(new Date().getMonth() + 1),
        year: String(new Date().getFullYear()),
        page: 1,
        hasItems: false,
    });
    useEffect(() => {
        stateRef.current = {
            search,
            status: statusFilter,
            month: monthFilter,
            year: yearFilter,
            page,
            hasItems: emis.length > 0,
        };
    });

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadEmis = useCallback(async ({
        searchText = stateRef.current.search,
        status = stateRef.current.status,
        month = stateRef.current.month,
        year = stateRef.current.year,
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
            let res = await fetchEmis({
                search: searchText,
                status,
                month,
                year,
                page: activePage,
                per_page: PER_PAGE,
            });
            if (reqId !== requestSeqRef.current) return;
            let list = Array.isArray(res?.data) ? res.data : [];
            let meta = res?.meta || {};
            let resolvedLastPage = Number(meta.total_pages ?? meta.last_page ?? 1);

            if (list.length === 0 && resolvedLastPage > 0 && activePage > resolvedLastPage) {
                activePage = resolvedLastPage;
                res = await fetchEmis({
                    search: searchText,
                    status,
                    month,
                    year,
                    page: activePage,
                    per_page: PER_PAGE,
                });
                if (reqId !== requestSeqRef.current) return;
                list = Array.isArray(res?.data) ? res.data : [];
                meta = res?.meta || {};
                resolvedLastPage = Number(meta.total_pages ?? meta.last_page ?? 1);
            }

            const total = Number(meta.total ?? list.length);
            const resolvedPage = Number(meta.current_page ?? meta.page ?? activePage);

            setEmis(list);
            setTotalCount(total);
            setCounts({
                total: Number(res?.total_emi ?? total),
                pending: Number(res?.pending_emi ?? 0),
                paid: Number(res?.paid_emi ?? 0),
            });
            setPage(resolvedPage);
            setLastPage(resolvedLastPage);
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            setError(err?.message || 'Unable to load EMI records.');
        } finally {
            setLoading(false);
            setRefreshing(false);
            setLoadingPage(false);
        }
    }, [clearSession]);

    useFocusEffect(
        useCallback(() => {
            loadEmis();
        }, [loadEmis])
    );

    const handleSearchChange = (text) => {
        setSearch(text);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => {
            loadEmis({
                searchText: text,
                status: statusFilter,
                month: monthFilter,
                year: yearFilter,
                targetPage: 1,
            });
        }, 350);
    };

    const handleFilterChange = (nextStatus) => {
        setStatusFilter(nextStatus);
        loadEmis({
            searchText: search,
            status: nextStatus,
            month: monthFilter,
            year: yearFilter,
            targetPage: 1,
        });
    };

    const handleMonthYearChange = ({ month, year }) => {
        setMonthFilter(month);
        setYearFilter(year);
        loadEmis({
            searchText: search,
            status: statusFilter,
            month,
            year,
            targetPage: 1,
        });
    };

    const handlePageChange = (targetPage) => {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        loadEmis({
            searchText: search,
            status: statusFilter,
            month: monthFilter,
            year: yearFilter,
            targetPage,
            isPageSwitch: true,
        });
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
                    style={[styles.header, { paddingTop: insets.top + 16 }]}
                >
                    <View style={styles.headerTopRow}>
                        <View style={styles.headerLeft}>
                            <TouchableOpacity style={styles.backIconBtn} onPress={() => navigation.goBack()}>
                                <Ionicons name="arrow-back" size={20} color={colors.white} />
                            </TouchableOpacity>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.headerTitle}>
                                    {counts.total} {counts.total === 1 ? 'EMI' : 'EMIs'}
                                </Text>
                                <Text style={styles.headerSub} numberOfLines={1}>
                                    {counts.pending} pending • {counts.paid} paid
                                </Text>
                            </View>
                        </View>
                        <MonthYearFilter
                            month={monthFilter}
                            year={yearFilter}
                            onChange={handleMonthYearChange}
                        />
                    </View>
                </LinearGradient>
            </Animated.View>

            {/* --- SEARCH BAR --- */}
            <Animated.View style={[styles.searchSection, { opacity: fadeAnim }]}>
                <View style={styles.searchBox}>
                    <Ionicons name="search-outline" size={20} color={colors.muted} style={{ marginRight: 8 }} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search customer, mobile, product..."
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

                {/* Status Filter Pills */}
                <View style={styles.filterRow}>
                    {FILTERS.map((f) => {
                        const active = statusFilter === f.key;
                        return (
                            <TouchableOpacity
                                key={f.label}
                                style={[styles.filterPill, active && styles.filterPillActive]}
                                onPress={() => handleFilterChange(f.key)}
                            >
                                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                                    {f.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </Animated.View>

            {/* --- EMI LIST --- */}
            <KeyboardAwareScrollView
                ref={scrollRef}
                contentContainerStyle={{ paddingBottom: 40, paddingTop: 4 }}
                showsVerticalScrollIndicator={false}
                keyboardDismissMode="on-drag"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadEmis({
                            searchText: search,
                            status: statusFilter,
                            month: monthFilter,
                            year: yearFilter,
                            targetPage: page,
                            isRefresh: true,
                        })}
                        tintColor={colors.primary}
                    />
                }
            >
                {loading && emis.length === 0 ? (
                    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : error && emis.length === 0 ? (
                    <View style={{ paddingVertical: 32, paddingHorizontal: 24, alignItems: 'center' }}>
                        <Text style={[styles.footerText, { color: colors.error, marginBottom: 12 }]}>{error}</Text>
                        <TouchableOpacity
                            style={styles.retryBtn}
                            onPress={() => loadEmis({
                                searchText: search,
                                status: statusFilter,
                                month: monthFilter,
                                year: yearFilter,
                                targetPage: 1,
                            })}
                        >
                            <Text style={styles.retryText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : emis.length === 0 ? (
                    <Text style={styles.footerText}>No EMI records found</Text>
                ) : (
                    emis.map((item, index) => {
                        const avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length];
                        const isPaid = Number(item.status) === 1;
                        const statusLabel = item.status_label || (isPaid ? 'Paid' : 'Pending');
                        const statusColor = isPaid ? '#10B981' : '#F59E0B';
                        const statusBg = isPaid ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)';
                        const customerName = item.customer_name || 'Customer';
                        const phone = item.customer_mobile || '-';
                        const productName = item.product_name || '-';
                        const emiLabel = item.emi_duration
                            ? `EMI #${item.emi_number || 1} of ${item.emi_duration}`
                            : `EMI #${item.emi_number || 1}`;

                        return (
                            <Animated.View key={item.id ?? index} style={[styles.card, { opacity: fadeAnim }]}>
                                <TouchableOpacity
                                    activeOpacity={0.7}
                                    onPress={() => navigation.navigate('EmiDetails', { emi: item, emiId: item.id })}
                                >
                                    <View style={styles.cardHeader}>
                                        <View style={styles.customerRow}>
                                            <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
                                                <Text style={styles.avatarText}>{getInitials(customerName)}</Text>
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.customerName}>{customerName}</Text>
                                                <Text style={styles.customerPhone}>{phone}</Text>
                                            </View>
                                        </View>
                                        <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                                            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                                            <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.divider} />

                                    <View style={styles.productValueRow}>
                                        <View style={styles.productWrap}>
                                            <Ionicons name="cube-outline" size={16} color={colors.primary} />
                                            <Text style={styles.productName}>{productName}</Text>
                                        </View>
                                        <Text style={styles.valueText}>{formatRupees(item.emi_amount)}</Text>
                                    </View>

                                    <View style={styles.bottomRow}>
                                        <View style={styles.emiBadge}>
                                            <Text style={styles.emiBadgeText}>{emiLabel}</Text>
                                        </View>
                                        <View style={styles.dateWrap}>
                                            <Ionicons name="calendar-outline" size={14} color={colors.muted} />
                                            <Text style={styles.dateText}>{formatDate(item.emi_date)}</Text>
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
                    currentCount={emis.length}
                    perPage={PER_PAGE}
                    loading={loadingPage}
                    onPageChange={handlePageChange}
                    itemLabel={totalCount === 1 ? 'record' : 'records'}
                />
            </KeyboardAwareScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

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

    searchSection: {
        paddingHorizontal: 20,
        marginTop: -26,
        marginBottom: 12,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        height: 52,
        borderRadius: 14,
        paddingHorizontal: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 6,
    },
    searchInput: { flex: 1, fontSize: 14, fontFamily: fonts.medium, color: colors.text, height: '100%' },

    filterRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 12,
    },
    filterPill: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 20,
        backgroundColor: colors.white,
        borderWidth: 1,
        borderColor: colors.border,
    },
    filterPillActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    filterText: { fontSize: 12, fontFamily: fonts.bold, color: colors.muted },
    filterTextActive: { color: colors.white },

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
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        paddingBottom: 12,
    },
    customerRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    avatarText: { color: colors.white, fontSize: 14, fontFamily: fonts.bold },
    customerName: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },
    customerPhone: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginTop: 2 },

    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    statusText: { fontSize: 11, fontFamily: fonts.bold },

    divider: { height: 1, backgroundColor: colors.border, marginHorizontal: 16, opacity: 0.5 },

    productValueRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    productWrap: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 },
    productName: { fontSize: 13, fontFamily: fonts.semiBold, color: colors.text, marginLeft: 8 },
    valueText: { fontSize: 15, fontFamily: fonts.extraBold, color: colors.text },

    bottomRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: colors.background,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderBottomLeftRadius: 16,
        borderBottomRightRadius: 16,
    },
    emiBadge: {
        backgroundColor: colors.white,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
    },
    emiBadgeText: { fontSize: 11, fontFamily: fonts.bold, color: colors.primaryDark },
    dateWrap: { flexDirection: 'row', alignItems: 'center' },
    dateText: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginLeft: 6 },

    retryBtn: {
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 12,
    },
    retryText: { fontSize: 13, fontFamily: fonts.bold, color: colors.primary },

    footerText: {
        textAlign: 'center',
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 10,
        marginBottom: 20,
    },
});
