import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { useAuth } from '../context/AuthContext';
import PaginationBar from '../components/PaginationBar';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';
import { fetchComplaints, getComplaintStatusMeta } from '../services/complaintService';

const AVATAR_COLORS = ['#EF4444', '#F59E0B', '#3B82F6', '#8B5CF6', '#10B981', '#EC4899'];
const PER_PAGE = 10;

const FILTERS = [
    { key: '', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'approved', label: 'Approved' },
    { key: 'rejected', label: 'Rejected' },
];

const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    const parsed = match
        ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
        : new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return String(dateStr);
    return parsed.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

export default function ComplaintsScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const [complaints, setComplaints] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [counts, setCounts] = useState({ total: 0, pending: 0, solved: 0, rejected: 0 });
    const [statusFilter, setStatusFilter] = useState('');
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
    const stateRef = useRef({ search: '', status: '', page: 1, hasItems: false });
    useEffect(() => {
        stateRef.current = {
            search,
            status: statusFilter,
            page,
            hasItems: complaints.length > 0,
        };
    });

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
        return () => {
            if (searchTimer.current) clearTimeout(searchTimer.current);
        };
    }, []);

    const loadComplaints = useCallback(async ({
        searchText = stateRef.current.search,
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
            let res = await fetchComplaints({
                search: searchText,
                status,
                page: activePage,
                per_page: PER_PAGE,
            });
            if (reqId !== requestSeqRef.current) return;
            let list = Array.isArray(res?.data) ? res.data : [];
            let meta = res?.meta || {};
            let resolvedLastPage = Number(meta.last_page ?? meta.total_pages ?? 1);

            if (list.length === 0 && resolvedLastPage > 0 && activePage > resolvedLastPage) {
                activePage = resolvedLastPage;
                res = await fetchComplaints({
                    search: searchText,
                    status,
                    page: activePage,
                    per_page: PER_PAGE,
                });
                if (reqId !== requestSeqRef.current) return;
                list = Array.isArray(res?.data) ? res.data : [];
                meta = res?.meta || {};
                resolvedLastPage = Number(meta.last_page ?? meta.total_pages ?? 1);
            }

            const total = Number(meta.total ?? res?.total_complaints ?? list.length);
            const resolvedPage = Number(meta.page ?? meta.current_page ?? activePage);

            setComplaints(list);
            setTotalCount(total);
            setCounts({
                total: Number(res?.total_complaints ?? total),
                pending: Number(res?.pending_complaints ?? 0),
                solved: Number(res?.solved_complaints ?? 0),
                rejected: Number(res?.rejected_complaints ?? 0),
            });
            setPage(resolvedPage);
            setLastPage(resolvedLastPage);
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            setError(err?.message || 'Unable to load complaints.');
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
                loadComplaints({ targetPage: 1 });
                return;
            }
            loadComplaints();
        }, [loadComplaints])
    );

    const handleSearchChange = (text) => {
        setSearch(text);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => {
            loadComplaints({ searchText: text, status: statusFilter, targetPage: 1 });
        }, 350);
    };

    const handleFilterChange = (nextStatus) => {
        setStatusFilter(nextStatus);
        loadComplaints({ searchText: search, status: nextStatus, targetPage: 1 });
    };

    const handlePageChange = (targetPage) => {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        loadComplaints({
            searchText: search,
            status: statusFilter,
            targetPage,
            isPageSwitch: true,
        });
    };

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
                        <TouchableOpacity style={styles.backIconBtn} onPress={() => navigation.goBack()}>
                            <Ionicons name="arrow-back" size={20} color={colors.white} />
                        </TouchableOpacity>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.headerTitle}>
                                {counts.total} {counts.total === 1 ? 'complaint' : 'complaints'}
                            </Text>
                            <Text style={styles.headerSub} numberOfLines={1}>
                                {counts.pending} pending • {counts.solved} approved • {counts.rejected} rejected
                            </Text>
                        </View>
                    </View>
                </LinearGradient>
            </Animated.View>

            {/* --- SEARCH & FILTERS --- */}
            <Animated.View style={[styles.searchSection, { opacity: fadeAnim }]}>
                <View style={styles.searchBox}>
                    <Ionicons name="search-outline" size={20} color={colors.muted} style={{ marginRight: 8 }} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search customer, mobile, product, issue..."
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

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterRow}
                >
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
                </ScrollView>
            </Animated.View>

            {/* --- LIST --- */}
            <KeyboardAwareScrollView
                ref={scrollRef}
                contentContainerStyle={{ paddingBottom: 100, paddingTop: 4 }}
                showsVerticalScrollIndicator={false}
                keyboardDismissMode="on-drag"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadComplaints({
                            searchText: search,
                            status: statusFilter,
                            targetPage: page,
                            isRefresh: true,
                        })}
                        tintColor={colors.primary}
                    />
                }
            >
                {loading && complaints.length === 0 ? (
                    <View style={styles.centerState}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : error && complaints.length === 0 ? (
                    <View style={styles.centerState}>
                        <Text style={[styles.footerText, { color: colors.error, marginBottom: 12 }]}>{error}</Text>
                        <TouchableOpacity
                            style={styles.retryBtn}
                            onPress={() => loadComplaints({ searchText: search, status: statusFilter, targetPage: 1 })}
                        >
                            <Text style={styles.retryText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : complaints.length === 0 ? (
                    <View style={styles.centerState}>
                        <View style={styles.emptyIconWrap}>
                            <Ionicons name="checkmark-done-circle-outline" size={28} color={colors.primary} />
                        </View>
                        <Text style={styles.emptyTitle}>No complaints found</Text>
                        <Text style={styles.emptySub}>
                            Tap the + button below to log a new customer complaint.
                        </Text>
                    </View>
                ) : (
                    complaints.map((item, index) => {
                        const avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length];
                        const statusMeta = getComplaintStatusMeta(item.status, item.status_label);
                        const customerName = item.name || 'Customer';

                        return (
                            <Animated.View key={item.id ?? index} style={[styles.card, { opacity: fadeAnim }]}>
                                <TouchableOpacity
                                    activeOpacity={0.75}
                                    onPress={() => navigation.navigate('ComplaintDetails', {
                                        complaint: item,
                                        complaintId: item.id,
                                    })}
                                >
                                    <View style={styles.cardHeader}>
                                        <View style={styles.customerRow}>
                                            <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
                                                <Text style={styles.avatarText}>{getInitials(customerName)}</Text>
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.customerName} numberOfLines={1}>
                                                    {customerName}
                                                </Text>
                                                <Text style={styles.customerPhone}>{item.mobile || '-'}</Text>
                                            </View>
                                        </View>
                                        <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
                                            <View style={[styles.statusDot, { backgroundColor: statusMeta.color }]} />
                                            <Text style={[styles.statusText, { color: statusMeta.color }]}>
                                                {statusMeta.label}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.divider} />

                                    <View style={styles.bodySection}>
                                        <View style={styles.productRow}>
                                            <Ionicons name="cube-outline" size={15} color={colors.muted} />
                                            <Text style={styles.productText} numberOfLines={1}>
                                                {item.product_name || '-'}
                                                {item.serial_number ? ` (${item.serial_number})` : ''}
                                            </Text>
                                        </View>
                                        <View style={styles.issueRow}>
                                            <Ionicons name="warning-outline" size={15} color="#F59E0B" />
                                            <Text style={styles.issueText} numberOfLines={2}>
                                                {item.issue || item.complain_details || '-'}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.cardFooter}>
                                        <View style={styles.idPill}>
                                            <Text style={styles.idPillText}>#{item.id}</Text>
                                        </View>
                                        <View style={styles.dateWrap}>
                                            <Ionicons name="calendar-outline" size={13} color={colors.muted} />
                                            <Text style={styles.dateText}>{formatDate(item.created_at)}</Text>
                                        </View>
                                    </View>
                                </TouchableOpacity>
                            </Animated.View>
                        );
                    })
                )}

                {complaints.length > 0 ? (
                    <PaginationBar
                        page={page}
                        lastPage={lastPage}
                        totalCount={totalCount}
                        currentCount={complaints.length}
                        perPage={PER_PAGE}
                        loading={loadingPage}
                        onPageChange={handlePageChange}
                        itemLabel="complaints"
                    />
                ) : null}
            </KeyboardAwareScrollView>

            {/* --- STICKY ADD BUTTON --- */}
            <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.fab, { bottom: Math.max(insets.bottom, 16) + 8 }]}
                onPress={() => {
                    resetPageOnFocusRef.current = true;
                    navigation.navigate('ComplaintForm');
                }}
            >
                <Ionicons name="add" size={28} color={colors.white} />
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    header: {
        paddingHorizontal: 20,
        paddingBottom: 46,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    headerTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    backIconBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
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
    searchInput: {
        flex: 1,
        fontSize: 14,
        fontFamily: fonts.medium,
        color: colors.text,
        height: '100%',
    },
    filterRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 12,
        paddingRight: 8,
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
    filterText: {
        fontSize: 12,
        fontFamily: fonts.semiBold,
        color: colors.muted,
    },
    filterTextActive: {
        color: colors.white,
    },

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
    customerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 10,
    },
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
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 12,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        marginRight: 6,
    },
    statusText: { fontSize: 11, fontFamily: fonts.bold },

    divider: {
        height: 1,
        backgroundColor: colors.border,
        marginHorizontal: 16,
        opacity: 0.5,
    },
    bodySection: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 6,
    },
    productRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    productText: {
        flex: 1,
        fontSize: 13,
        fontFamily: fonts.semiBold,
        color: colors.text,
    },
    issueRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 7,
    },
    issueText: {
        flex: 1,
        fontSize: 13,
        fontFamily: fonts.regular,
        color: colors.muted,
        lineHeight: 18,
    },

    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: colors.background,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderBottomLeftRadius: 16,
        borderBottomRightRadius: 16,
    },
    idPill: {
        backgroundColor: colors.white,
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    idPillText: {
        fontSize: 11,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    dateWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    dateText: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
    },

    centerState: {
        paddingVertical: 48,
        paddingHorizontal: 28,
        alignItems: 'center',
    },
    emptyIconWrap: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#E0EEFF',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    emptyTitle: {
        fontSize: 16,
        fontFamily: fonts.bold,
        color: colors.text,
        marginBottom: 4,
    },
    emptySub: {
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.muted,
        textAlign: 'center',
    },
    footerText: {
        textAlign: 'center',
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
    },
    retryBtn: {
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 12,
    },
    retryText: {
        fontSize: 13,
        fontFamily: fonts.bold,
        color: colors.primary,
    },
    fab: {
        position: 'absolute',
        right: 20,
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
