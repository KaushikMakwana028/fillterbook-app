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
import { addProduct, fetchCategories, fetchProducts } from '../services/productService';
import PaginationBar from '../components/PaginationBar';
import KeyboardAwareScrollView, { KeyboardAwareModalContainer } from '../components/KeyboardAwareScrollView';

const ICON_COLORS = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899', '#14B8A6'];
const PER_PAGE = 10;

const formatPrice = (value) => {
    if (value === null || value === undefined || value === '') return '₹0';
    const num = Number(value);
    if (Number.isNaN(num)) return '₹0';
    return `₹${Math.round(num).toLocaleString('en-IN')}`;
};

const getStockStatus = (qty) => {
    const count = Number(qty || 0);
    if (count <= 0) {
        return { label: 'Out of Stock', bg: '#FEE2E2', text: '#DC2626', dot: '#EF4444' };
    }
    if (count <= 5) {
        return { label: 'Low Stock', bg: '#FEF3C7', text: '#D97706', dot: '#F59E0B' };
    }
    return { label: 'In Stock', bg: '#D1FAE5', text: '#059669', dot: '#10B981' };
};

export default function ProductsScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const [products, setProducts] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingPage, setLoadingPage] = useState(false);
    const [error, setError] = useState('');

    // Add modal state
    const [addVisible, setAddVisible] = useState(false);
    const [categories, setCategories] = useState([]);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        name: '',
        category_id: 0,
        brand: '',
        unit: 'pcs',
        quantity: '',
        purchase_price: '',
        sell_price: '',
    });

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));
    const searchTimer = useRef(null);
    const scrollRef = useRef(null);
    const requestSeqRef = useRef(0);
    const stateRef = useRef({ search: '', page: 1, hasItems: false });
    useEffect(() => {
        stateRef.current = { search, page, hasItems: products.length > 0 };
    });

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadProducts = useCallback(async ({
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
            let res = await fetchProducts({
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
                res = await fetchProducts({
                    search: searchText,
                    page: activePage,
                    per_page: PER_PAGE,
                });
                if (reqId !== requestSeqRef.current) return;
                list = Array.isArray(res?.data) ? res.data : [];
                meta = res?.meta || {};
                resolvedLastPage = Number(meta.last_page ?? 1);
            }

            const total = Number(meta.total ?? list.length);
            const resolvedPage = Number(meta.page ?? activePage);

            setProducts(list);
            setTotalCount(total);
            setPage(resolvedPage);
            setLastPage(resolvedLastPage);
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            setError(err?.message || 'Unable to load products.');
        } finally {
            setLoading(false);
            setRefreshing(false);
            setLoadingPage(false);
        }
    }, [clearSession]);

    useFocusEffect(
        useCallback(() => {
            loadProducts();
        }, [loadProducts])
    );

    const handleSearchChange = (text) => {
        setSearch(text);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => {
            loadProducts({ searchText: text, targetPage: 1 });
        }, 350);
    };

    const handlePageChange = (targetPage) => {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        loadProducts({ searchText: search, targetPage, isPageSwitch: true });
    };

    useEffect(() => {
        return () => {
            if (searchTimer.current) clearTimeout(searchTimer.current);
        };
    }, []);

    const openAddModal = async () => {
        setForm({
            name: '',
            category_id: 0,
            brand: '',
            unit: 'pcs',
            quantity: '',
            purchase_price: '',
            sell_price: '',
        });
        setAddVisible(true);
        try {
            const res = await fetchCategories({ page: 1, per_page: 100 });
            if (Array.isArray(res?.data)) setCategories(res.data);
        } catch {
            // Optional categories list
        }
    };

    const handleAddProduct = async () => {
        if (saving) return;
        if (!form.name.trim()) {
            appAlert('Required', 'Please enter a product name.');
            return;
        }
        setSaving(true);
        try {
            const res = await addProduct({
                name: form.name.trim(),
                category_id: form.category_id || 0,
                brand: form.brand.trim(),
                unit: form.unit.trim() || 'pcs',
                quantity: form.quantity.trim() || '0',
                purchase_price: form.purchase_price.trim() || '0',
                sell_price: form.sell_price.trim(),
            });
            setAddVisible(false);
            setSearch('');
            appAlert('Added', res?.message || 'Product added successfully.');
            loadProducts({ searchText: '', targetPage: 1 });
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to add product.');
        } finally {
            setSaving(false);
        }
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
                                    {totalCount} {totalCount === 1 ? 'product' : 'products'}
                                </Text>
                                <Text style={styles.headerSub}>All products in your inventory</Text>
                            </View>
                        </View>
                    </View>
                </LinearGradient>
            </Animated.View>

            {/* --- SEARCH BAR --- */}
            <Animated.View style={[styles.searchSection, { opacity: fadeAnim }]}>
                <View style={styles.searchBox}>
                    <Ionicons name="search-outline" size={20} color={colors.muted} style={{ marginRight: 8 }} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Find a product by name, brand, category..."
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

            {/* --- PRODUCT LIST --- */}
            <KeyboardAwareScrollView
                ref={scrollRef}
                contentContainerStyle={{ paddingBottom: 96, paddingTop: 8 }}
                showsVerticalScrollIndicator={false}
                keyboardDismissMode="on-drag"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadProducts({ searchText: search, targetPage: page, isRefresh: true })}
                        tintColor={colors.primary}
                    />
                }
            >
                {loading && products.length === 0 ? (
                    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : error && products.length === 0 ? (
                    <View style={{ paddingVertical: 32, paddingHorizontal: 24, alignItems: 'center' }}>
                        <Text style={[styles.footerText, { color: colors.error, marginBottom: 12 }]}>{error}</Text>
                        <TouchableOpacity
                            style={styles.retryBtn}
                            onPress={() => loadProducts({ searchText: search, targetPage: 1, append: false })}
                        >
                            <Text style={styles.retryBtnText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : products.length === 0 ? (
                    <Text style={styles.footerText}>No products found</Text>
                ) : (
                    products.map((item, index) => {
                        const iconBg = ICON_COLORS[index % ICON_COLORS.length];
                        const stock = getStockStatus(item.quantity);
                        const qtyLabel = `${item.quantity ?? 0} ${item.unit || 'pcs'}`;
                        const displaySell = item.sell_price !== null && item.sell_price !== undefined
                            ? formatPrice(item.sell_price)
                            : 'Not set';

                        return (
                            <Animated.View key={item.id ?? index} style={[styles.card, { opacity: fadeAnim }]}>
                                <TouchableOpacity
                                    activeOpacity={0.7}
                                    onPress={() => navigation.navigate('ProductDetails', { product: item, productId: item.id })}
                                >
                                    <View style={styles.cardHeader}>
                                        <View style={[styles.productIconWrap, { backgroundColor: `${iconBg}18` }]}>
                                            <Ionicons name="cube-outline" size={22} color={iconBg} />
                                        </View>
                                        <View style={styles.nameWrap}>
                                            <Text style={styles.productName}>{item.name || 'Product'}</Text>
                                            <View style={styles.badgeRow}>
                                                <View style={[styles.stockBadge, { backgroundColor: stock.bg }]}>
                                                    <View style={[styles.stockDot, { backgroundColor: stock.dot }]} />
                                                    <Text style={[styles.stockText, { color: stock.text }]}>{stock.label}</Text>
                                                </View>
                                                {item.category_name ? (
                                                    <View style={styles.categoryBadge}>
                                                        <Text style={styles.categoryText} numberOfLines={1}>
                                                            {item.category_name}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                            </View>
                                        </View>
                                    </View>

                                    <View style={styles.divider} />

                                    <View style={styles.metaRow}>
                                        <View style={styles.metaCol}>
                                            <Text style={styles.metaLabel}>Brand</Text>
                                            <Text style={styles.metaValue} numberOfLines={1}>{item.brand || '-'}</Text>
                                        </View>
                                        <View style={styles.metaCol}>
                                            <Text style={styles.metaLabel}>Quantity</Text>
                                            <Text style={styles.metaValue}>{qtyLabel}</Text>
                                        </View>
                                        <View style={[styles.metaCol, { alignItems: 'flex-end' }]}>
                                            <Text style={styles.metaLabel}>Sell Price</Text>
                                            <Text style={[styles.metaValue, { color: colors.primary }]}>{displaySell}</Text>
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
                    currentCount={products.length}
                    perPage={PER_PAGE}
                    loading={loadingPage}
                    onPageChange={handlePageChange}
                    itemLabel={totalCount === 1 ? 'product' : 'products'}
                />
            </KeyboardAwareScrollView>

            {/* --- STICKY ADD PRODUCT BUTTON --- */}
            <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.fab, { bottom: Math.max(insets.bottom, 16) + 8 }]}
                onPress={openAddModal}
            >
                <Ionicons name="add" size={28} color={colors.white} />
            </TouchableOpacity>

            {/* --- ADD PRODUCT MODAL --- */}
            <Modal visible={addVisible} transparent animationType="fade" onRequestClose={() => setAddVisible(false)}>
                <KeyboardAwareModalContainer
                    backdropStyle={styles.modalBackdrop}
                    scrollContentStyle={styles.modalScroll}
                >
                        <View style={styles.modalCard}>
                            <Text style={styles.modalTitle}>Add Product</Text>

                            <Text style={styles.modalLabel}>Product Name *</Text>
                            <TextInput
                                style={styles.modalInput}
                                value={form.name}
                                onChangeText={(t) => setForm((p) => ({ ...p, name: t }))}
                                placeholder="e.g. RO Membrane 80 GPD"
                                placeholderTextColor="#9FB0C5"
                            />

                            {categories.length > 0 ? (
                                <>
                                    <Text style={styles.modalLabel}>Category</Text>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 2 }}>
                                        <View style={{ flexDirection: 'row', gap: 8 }}>
                                            <TouchableOpacity
                                                style={[styles.catChip, form.category_id === 0 && styles.catChipActive]}
                                                onPress={() => setForm((p) => ({ ...p, category_id: 0 }))}
                                            >
                                                <Text style={[styles.catChipText, form.category_id === 0 && styles.catChipTextActive]}>
                                                    None
                                                </Text>
                                            </TouchableOpacity>
                                            {categories.map((cat) => (
                                                <TouchableOpacity
                                                    key={cat.id}
                                                    style={[styles.catChip, form.category_id === cat.id && styles.catChipActive]}
                                                    onPress={() => setForm((p) => ({ ...p, category_id: cat.id }))}
                                                >
                                                    <Text style={[styles.catChipText, form.category_id === cat.id && styles.catChipTextActive]}>
                                                        {cat.name}
                                                    </Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    </ScrollView>
                                </>
                            ) : null}

                            <View style={styles.modalRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.modalLabel}>Brand</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        value={form.brand}
                                        onChangeText={(t) => setForm((p) => ({ ...p, brand: t }))}
                                        placeholder="Brand"
                                        placeholderTextColor="#9FB0C5"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.modalLabel}>Unit</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        value={form.unit}
                                        onChangeText={(t) => setForm((p) => ({ ...p, unit: t }))}
                                        placeholder="pcs"
                                        placeholderTextColor="#9FB0C5"
                                    />
                                </View>
                            </View>

                            <View style={styles.modalRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.modalLabel}>Quantity</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        value={form.quantity}
                                        onChangeText={(t) => setForm((p) => ({ ...p, quantity: t.replace(/\D/g, '') }))}
                                        keyboardType="number-pad"
                                        placeholder="0"
                                        placeholderTextColor="#9FB0C5"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.modalLabel}>Purchase Price</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        value={form.purchase_price}
                                        onChangeText={(t) => setForm((p) => ({ ...p, purchase_price: t.replace(/\D/g, '') }))}
                                        keyboardType="number-pad"
                                        placeholder="0"
                                        placeholderTextColor="#9FB0C5"
                                    />
                                </View>
                            </View>

                            <Text style={styles.modalLabel}>Sell Price</Text>
                            <TextInput
                                style={styles.modalInput}
                                value={form.sell_price}
                                onChangeText={(t) => setForm((p) => ({ ...p, sell_price: t.replace(/[^0-9.]/g, '') }))}
                                keyboardType="decimal-pad"
                                placeholder="Optional"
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
                                    onPress={handleAddProduct}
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
    headerTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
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

    // Search Section
    searchSection: {
        paddingHorizontal: 20,
        marginTop: -26,
        marginBottom: 16,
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
    productIconWrap: {
        width: 46,
        height: 46,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 14,
    },
    nameWrap: { flex: 1 },
    productName: { fontSize: 16, fontFamily: fonts.bold, color: colors.text },
    badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 6 },
    stockBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    stockDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    stockText: { fontSize: 11, fontFamily: fonts.bold },
    categoryBadge: {
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        maxWidth: 140,
    },
    categoryText: { fontSize: 11, fontFamily: fonts.bold, color: '#3B82F6' },

    divider: {
        height: 1,
        backgroundColor: colors.border,
        marginHorizontal: 16,
        opacity: 0.5,
    },
    metaRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 8,
    },
    metaCol: { flex: 1 },
    metaLabel: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted, marginBottom: 2 },
    metaValue: { fontSize: 13, fontFamily: fonts.bold, color: colors.text },

    retryBtn: {
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 12,
    },
    retryBtnText: { fontSize: 13, fontFamily: fonts.bold, color: colors.primary },

    // Footer
    footerText: {
        textAlign: 'center',
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 10,
        marginBottom: 20,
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
    catChip: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
    },
    catChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    catChipText: { fontSize: 12, fontFamily: fonts.semiBold, color: colors.text },
    catChipTextActive: { color: colors.white },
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
