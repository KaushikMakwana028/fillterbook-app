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
    Modal,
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
import { addCustomService, fetchServices } from '../services/serviceService';
import MonthYearFilter from '../components/MonthYearFilter';
import PaginationBar from '../components/PaginationBar';
import KeyboardAwareScrollView, { KeyboardAwareModalContainer } from '../components/KeyboardAwareScrollView';

const AVATAR_COLORS = ['#EF4444', '#8B5CF6', '#10B981', '#3B82F6', '#F59E0B', '#EC4899'];
const PER_PAGE = 10;

const STATUS_FILTERS = [
    { key: '', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'completed', label: 'Done' },
];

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

const getTodayIso = () => new Date().toISOString().slice(0, 10);

export default function ServicesScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const [services, setServices] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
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

    // Add Service Modal
    const [addVisible, setAddVisible] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        customer_name: '',
        mobile: '',
        address: '',
        product_name: '',
        total_services: '4',
        service_interval: '3',
        start_service_date: getTodayIso(),
    });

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
            hasItems: services.length > 0,
        };
    });

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadServices = useCallback(async ({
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
            let res = await fetchServices({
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
                res = await fetchServices({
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

            const total = Number(meta.total ?? res?.total_services ?? list.length);
            const resolvedPage = Number(meta.current_page ?? meta.page ?? activePage);

            setServices(list);
            setTotalCount(total);
            setPage(resolvedPage);
            setLastPage(resolvedLastPage);
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            setError(err?.message || 'Unable to load services.');
        } finally {
            setLoading(false);
            setRefreshing(false);
            setLoadingPage(false);
        }
    }, [clearSession]);

    useFocusEffect(
        useCallback(() => {
            loadServices();
        }, [loadServices])
    );

    const handleSearchChange = (text) => {
        setSearch(text);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => {
            loadServices({
                searchText: text,
                status: statusFilter,
                month: monthFilter,
                year: yearFilter,
                targetPage: 1,
            });
        }, 350);
    };

    const handleStatusChange = (nextStatus) => {
        setStatusFilter(nextStatus);
        loadServices({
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
        loadServices({
            searchText: search,
            status: statusFilter,
            month,
            year,
            targetPage: 1,
        });
    };

    const handlePageChange = (targetPage) => {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        loadServices({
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

    const openAddModal = () => {
        setForm({
            customer_name: '',
            mobile: '',
            address: '',
            product_name: '',
            total_services: '4',
            service_interval: '3',
            start_service_date: getTodayIso(),
        });
        setAddVisible(true);
    };

    const handleAddService = async () => {
        if (saving) return;
        const cleanMobile = form.mobile.replace(/\D/g, '');
        if (!form.customer_name.trim() || cleanMobile.length < 10 || !form.address.trim() || !form.product_name.trim()) {
            appAlert('Required Fields', 'Please enter customer name, 10-digit mobile number, address, and product name.');
            return;
        }
        const totalSrv = parseInt(form.total_services, 10) || 0;
        const intervalMonths = parseInt(form.service_interval, 10) || 0;
        if (totalSrv <= 0 || intervalMonths <= 0) {
            appAlert('Validation', 'Total services and interval (months) must be greater than 0.');
            return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(form.start_service_date.trim())) {
            appAlert('Validation', 'Start date must be in YYYY-MM-DD format.');
            return;
        }

        setSaving(true);
        try {
            const res = await addCustomService({
                customer_name: form.customer_name.trim(),
                mobile: cleanMobile.slice(-10),
                address: form.address.trim(),
                product_name: form.product_name.trim(),
                total_services: totalSrv,
                service_interval: intervalMonths,
                start_service_date: form.start_service_date.trim(),
            });
            setAddVisible(false);
            setSearch('');
            appAlert('Added', res?.message || 'Service schedule added successfully.');
            loadServices({ searchText: '', targetPage: 1 });
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to add service schedule.');
        } finally {
            setSaving(false);
        }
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
                    style={[styles.header, { paddingTop: insets.top + 20 }]}
                >
                    <View style={styles.headerTopRow}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                            <Text style={styles.headerTitle}>
                                {totalCount} {totalCount === 1 ? 'service' : 'services'}
                            </Text>
                            <Text style={styles.headerSub} numberOfLines={1}>
                                Track and manage service schedules
                            </Text>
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

                <View style={styles.filterRow}>
                    {STATUS_FILTERS.map((f) => {
                        const active = statusFilter === f.key;
                        return (
                            <TouchableOpacity
                                key={f.label}
                                style={[styles.filterPill, active && styles.filterPillActive]}
                                onPress={() => handleStatusChange(f.key)}
                            >
                                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                                    {f.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </Animated.View>

            {/* --- SERVICE LIST --- */}
            <KeyboardAwareScrollView
                ref={scrollRef}
                contentContainerStyle={{ paddingBottom: 96, paddingTop: 4 }}
                showsVerticalScrollIndicator={false}
                keyboardDismissMode="on-drag"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadServices({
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
                {loading && services.length === 0 ? (
                    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : error && services.length === 0 ? (
                    <View style={{ paddingVertical: 32, paddingHorizontal: 24, alignItems: 'center' }}>
                        <Text style={[styles.footerText, { color: colors.error, marginBottom: 12 }]}>{error}</Text>
                        <TouchableOpacity
                            style={styles.retryBtn}
                            onPress={() => loadServices({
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
                ) : services.length === 0 ? (
                    <Text style={styles.footerText}>No services found</Text>
                ) : (
                    services.map((item, index) => {
                        const avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length];
                        const isDone = Number(item.status) === 1;
                        const statusLabel = item.status_label || (isDone ? 'Done' : 'Pending');
                        const statusColor = isDone ? '#10B981' : '#F59E0B';
                        const statusBg = isDone ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.1)';
                        const customerName = item.customer_name || item.customer || 'Customer';
                        const phone = item.customer_mobile || item.phone || '-';
                        const product = item.product_name || item.product || '-';
                        const serviceNoLabel = `# Service ${item.service_number || 1}`;
                        const dateLabel = formatServiceDate(item.service_date || item.date);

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
                                    onPress={() => navigation.navigate('ServiceDetails', { service: item, serviceId: item.id })}
                                >
                                    {/* Card Header (Customer & Status) */}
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

                                    {/* Product Info Row */}
                                    <View style={styles.detailsRow}>
                                        <Ionicons name="cube-outline" size={16} color={colors.primary} />
                                        <Text style={styles.detailText}>{product}</Text>
                                    </View>

                                    {/* Service No & Date Row */}
                                    <View style={styles.bottomRow}>
                                        <View style={styles.serviceBadge}>
                                            <Text style={styles.serviceBadgeText}>{serviceNoLabel}</Text>
                                        </View>
                                        <View style={styles.dateWrap}>
                                            <Ionicons name="calendar-outline" size={14} color={colors.muted} />
                                            <Text style={styles.dateText}>{dateLabel}</Text>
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
                    currentCount={services.length}
                    perPage={PER_PAGE}
                    loading={loadingPage}
                    onPageChange={handlePageChange}
                    itemLabel={totalCount === 1 ? 'service' : 'services'}
                />
            </KeyboardAwareScrollView>

            {/* --- STICKY ADD SERVICE BUTTON ABOVE BOTTOM BAR --- */}
            <TouchableOpacity
                activeOpacity={0.85}
                style={styles.fab}
                onPress={openAddModal}
            >
                <Ionicons name="add" size={28} color={colors.white} />
            </TouchableOpacity>

            {/* --- ADD SERVICE MODAL --- */}
            <Modal visible={addVisible} transparent animationType="fade" onRequestClose={() => setAddVisible(false)}>
                <KeyboardAwareModalContainer
                    backdropStyle={styles.modalBackdrop}
                    scrollContentStyle={styles.modalScroll}
                >
                        <View style={styles.modalCard}>
                            <Text style={styles.modalTitle}>Add Service Schedule</Text>

                            <Text style={styles.modalLabel}>Customer Name *</Text>
                            <TextInput
                                style={styles.modalInput}
                                value={form.customer_name}
                                onChangeText={(t) => setForm((p) => ({ ...p, customer_name: t }))}
                                placeholder="Customer name"
                                placeholderTextColor="#9FB0C5"
                            />

                            <Text style={styles.modalLabel}>Mobile Number *</Text>
                            <TextInput
                                style={styles.modalInput}
                                value={form.mobile}
                                onChangeText={(t) => setForm((p) => ({ ...p, mobile: t.replace(/\D/g, '') }))}
                                keyboardType="number-pad"
                                maxLength={10}
                                placeholder="10-digit mobile number"
                                placeholderTextColor="#9FB0C5"
                            />

                            <Text style={styles.modalLabel}>Address *</Text>
                            <TextInput
                                style={styles.modalInput}
                                value={form.address}
                                onChangeText={(t) => setForm((p) => ({ ...p, address: t }))}
                                placeholder="Customer address"
                                placeholderTextColor="#9FB0C5"
                            />

                            <Text style={styles.modalLabel}>Product Name *</Text>
                            <TextInput
                                style={styles.modalInput}
                                value={form.product_name}
                                onChangeText={(t) => setForm((p) => ({ ...p, product_name: t }))}
                                placeholder="e.g. Aqua guard"
                                placeholderTextColor="#9FB0C5"
                            />

                            <View style={styles.modalRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.modalLabel}>Total Services *</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        value={form.total_services}
                                        onChangeText={(t) => setForm((p) => ({ ...p, total_services: t.replace(/\D/g, '') }))}
                                        keyboardType="number-pad"
                                        placeholder="4"
                                        placeholderTextColor="#9FB0C5"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.modalLabel}>Interval (Months) *</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        value={form.service_interval}
                                        onChangeText={(t) => setForm((p) => ({ ...p, service_interval: t.replace(/\D/g, '') }))}
                                        keyboardType="number-pad"
                                        placeholder="3"
                                        placeholderTextColor="#9FB0C5"
                                    />
                                </View>
                            </View>

                            <Text style={styles.modalLabel}>Start Date (YYYY-MM-DD) *</Text>
                            <TextInput
                                style={styles.modalInput}
                                value={form.start_service_date}
                                onChangeText={(t) => setForm((p) => ({ ...p, start_service_date: t }))}
                                placeholder="2026-12-02"
                                placeholderTextColor="#9FB0C5"
                            />

                            <View style={styles.modalActions}>
                                <TouchableOpacity
                                    style={styles.modalCancelBtn}
                                    disabled={saving}
                                    onPress={() => setAddVisible(false)}
                                >
                                    <Text style={styles.modalCancelText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.modalSaveBtn}
                                    disabled={saving}
                                    onPress={handleAddService}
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
        paddingBottom: 50,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    headerTitle: { color: colors.white, fontSize: 24, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 6, fontSize: 13, fontFamily: fonts.medium },

    // Search Section
    searchSection: {
        paddingHorizontal: 20,
        marginTop: -26,
        marginBottom: 12,
    },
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
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        paddingBottom: 12,
    },

    // Customer Row
    customerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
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

    // Status Badge
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#F59E0B',
        marginRight: 6,
    },
    statusText: { fontSize: 11, fontFamily: fonts.bold, color: '#F59E0B' },

    divider: {
        height: 1,
        backgroundColor: colors.border,
        marginHorizontal: 16,
        opacity: 0.5,
    },

    // Details
    detailsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 12,
        marginBottom: 12,
        paddingHorizontal: 16,
    },
    detailText: {
        fontSize: 13,
        fontFamily: fonts.semiBold,
        color: colors.text,
        marginLeft: 8,
    },

    // Bottom Row (Service No & Date)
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
    serviceBadge: {
        backgroundColor: colors.white,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
    },
    serviceBadgeText: {
        fontSize: 11,
        fontFamily: fonts.bold,
        color: colors.primaryDark,
    },
    dateWrap: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    dateText: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginLeft: 6,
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
    retryBtn: {
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        paddingHorizontal: 14,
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

    // Modal
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        justifyContent: 'center',
    },
    modalScroll: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingHorizontal: 20,
        paddingVertical: 30,
    },
    modalCard: {
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 20,
    },
    modalTitle: { fontSize: 18, fontFamily: fonts.bold, color: colors.text, marginBottom: 10 },
    modalLabel: { fontSize: 12, fontFamily: fonts.semiBold, color: colors.muted, marginBottom: 6, marginTop: 10 },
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
    modalRow: { flexDirection: 'row', gap: 10 },
    modalActions: { flexDirection: 'row', gap: 10, marginTop: 20 },
    modalCancelBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalCancelText: { fontSize: 14, fontFamily: fonts.bold, color: colors.muted },
    modalSaveBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalSaveText: { fontSize: 14, fontFamily: fonts.bold, color: colors.white },
});