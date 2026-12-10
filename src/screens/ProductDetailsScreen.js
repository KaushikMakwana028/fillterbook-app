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
    deleteProduct,
    fetchCategories,
    fetchProductDetails,
    updateProduct,
} from '../services/productService';

const formatRupees = (value, fallback = '₹0') => {
    if (value === null || value === undefined || value === '') return fallback;
    const num = Number(value);
    if (Number.isNaN(num)) return fallback;
    return `₹${Math.round(num).toLocaleString('en-IN')}`;
};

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

const getStockBadge = (qty) => {
    const count = Number(qty || 0);
    if (count <= 0) {
        return { label: 'Out of Stock', bg: '#FEE2E2', text: '#DC2626', dot: '#EF4444' };
    }
    if (count <= 5) {
        return { label: 'Low Stock', bg: '#FEF3C7', text: '#D97706', dot: '#F59E0B' };
    }
    return { label: 'In Stock', bg: '#D1FAE5', text: '#059669', dot: '#10B981' };
};

export default function ProductDetailsScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const routeProduct = route?.params?.product || null;
    const productId = Number(route?.params?.productId || routeProduct?.id || 0);

    const [product, setProduct] = useState(routeProduct || {});
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Edit Modal state
    const [editVisible, setEditVisible] = useState(false);
    const [categories, setCategories] = useState([]);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        name: '',
        category_id: 0,
        brand: '',
        unit: 'pcs',
        quantity: '0',
        purchase_price: '0',
        sell_price: '',
    });

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadDetails = useCallback(async (isRefresh = false) => {
        if (!productId) {
            setLoading(false);
            return;
        }
        if (isRefresh) setRefreshing(true);
        else if (!routeProduct) setLoading(true);

        try {
            const res = await fetchProductDetails(productId);
            if (res?.data) {
                setProduct(res.data);
            }
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to load product details.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [clearSession, productId, routeProduct]);

    useFocusEffect(
        useCallback(() => {
            loadDetails(false);
        }, [loadDetails])
    );

    const displayName = product?.name || 'Product';
    const displayCode = product?.id ? `PRD-${String(product.id).padStart(5, '0')}` : '';
    const displayCategory = product?.category_name || '-';
    const displayBrand = product?.brand || '-';
    const displayUnit = product?.unit || 'pcs';
    const quantity = Number(product?.quantity ?? 0);
    const purchasePrice = Number(product?.purchase_price ?? 0);
    const hasSellPrice = product?.sell_price !== null && product?.sell_price !== undefined;
    const sellPrice = hasSellPrice ? Number(product.sell_price) : null;
    const stockBadge = getStockBadge(quantity);
    const estimatedStockValue = quantity * (sellPrice !== null ? sellPrice : purchasePrice);

    const openEditModal = async () => {
        setForm({
            name: product?.name || '',
            category_id: Number(product?.category_id || 0),
            brand: product?.brand || '',
            unit: product?.unit || 'pcs',
            quantity: String(product?.quantity ?? 0),
            purchase_price: String(product?.purchase_price ?? 0),
            sell_price: hasSellPrice ? String(product.sell_price) : '',
        });
        setEditVisible(true);
        try {
            const res = await fetchCategories({ page: 1, per_page: 100 });
            if (Array.isArray(res?.data)) setCategories(res.data);
        } catch {
            // Optional categories list
        }
    };

    const handleSaveEdit = async () => {
        if (saving) return;
        if (!form.name.trim()) {
            appAlert('Validation', 'Product name is required.');
            return;
        }
        setSaving(true);
        try {
            const res = await updateProduct(productId, {
                name: form.name.trim(),
                category_id: form.category_id || 0,
                brand: form.brand.trim(),
                unit: form.unit.trim() || 'pcs',
                quantity: form.quantity.trim() || '0',
                purchase_price: form.purchase_price.trim() || '0',
                sell_price: form.sell_price.trim(),
            });
            if (res?.data) setProduct(res.data);
            setEditVisible(false);
            appAlert('Updated', res?.message || 'Product updated successfully.');
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Update Failed', err?.message || 'Unable to update product.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = () => {
        if (!productId) return;
        appAlert(
            'Delete Product',
            `Are you sure you want to delete ${displayName}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteProduct(productId);
                            navigation.goBack();
                        } catch (err) {
                            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
                            if (err?.status === 401) {
                                await clearSession();
                                return;
                            }
                            appAlert('Delete Failed', err?.message || 'Unable to delete product.');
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
                            <Text style={styles.backBtnText}>Back to Products</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.headerDeleteBtn}
                            activeOpacity={0.8}
                            onPress={handleDelete}
                            accessibilityLabel="Delete product"
                        >
                            <Ionicons name="trash-outline" size={18} color="#FEE2E2" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.titleRow}>
                        <View style={styles.avatarWrap}>
                            <Ionicons name="cube-outline" size={24} color={colors.white} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.headerTitle}>{displayName}</Text>
                            <Text style={styles.headerSub}>
                                {displayCode
                                    ? `${displayCode} • ${product?.category_name || 'Product Inventory'}`
                                    : (product?.category_name || 'Product Inventory')}
                            </Text>
                        </View>
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.actionRow}>
                        <TouchableOpacity activeOpacity={0.85} style={[styles.actionBtn, styles.actionBtnEdit]} onPress={openEditModal}>
                            <View style={styles.editIconPill}>
                                <Ionicons name="create-outline" size={15} color={colors.primary} />
                            </View>
                            <Text style={styles.actionBtnEditText}>Edit Product</Text>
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
                {loading && !product?.name ? (
                    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : (
                    <>
                        {/* --- TOP DETAILS CARDS (Side-by-Side) --- */}
                        <Animated.View style={[styles.gridRow, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>

                            {/* Product Info Card */}
                            <View style={styles.cardHalf}>
                                <View style={styles.cardHeader}>
                                    <View style={styles.iconWrap}><Ionicons name="cube-outline" size={16} color={colors.primary} /></View>
                                    <Text style={styles.cardTitle}>Product Info</Text>
                                </View>
                                <View style={styles.listRow}>
                                    <Text style={styles.listLabel}>Product Name</Text>
                                    <Text style={styles.listValue}>{displayName}</Text>
                                </View>
                                <View style={styles.listRow}>
                                    <Text style={styles.listLabel}>Category</Text>
                                    <Text style={styles.listValue}>{displayCategory}</Text>
                                </View>
                                <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                                    <Text style={styles.listLabel}>Brand</Text>
                                    <Text style={styles.listValue}>{displayBrand}</Text>
                                </View>
                            </View>

                            {/* Pricing & Stock Card */}
                            <View style={styles.cardHalf}>
                                <View style={styles.cardHeader}>
                                    <View style={styles.iconWrap}><Ionicons name="pricetag-outline" size={16} color={colors.primary} /></View>
                                    <Text style={styles.cardTitle}>Pricing & Stock</Text>
                                </View>
                                <View style={styles.listRow}>
                                    <Text style={styles.listLabel}>Purchase Price</Text>
                                    <Text style={styles.listValue}>{formatRupees(purchasePrice)}</Text>
                                </View>
                                <View style={styles.listRow}>
                                    <Text style={styles.listLabel}>Sell Price</Text>
                                    <Text style={[styles.listValue, { color: '#3B82F6' }]}>
                                        {hasSellPrice ? formatRupees(sellPrice) : 'Not set'}
                                    </Text>
                                </View>
                                <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                                    <Text style={styles.listLabel}>Stock</Text>
                                    <View style={[styles.badgeGreen, { backgroundColor: stockBadge.bg, alignSelf: 'flex-start', marginTop: 2 }]}>
                                        <View style={[styles.badgeDotGreen, { backgroundColor: stockBadge.dot }]} />
                                        <Text style={[styles.badgeTextGreen, { color: stockBadge.text }]}>
                                            {quantity} {displayUnit}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        </Animated.View>

                        {/* --- INVENTORY SUMMARY --- */}
                        <Animated.View style={[styles.cardFull, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={styles.cardHeaderRow}>
                                <Text style={styles.cardTitleFull}>Inventory Summary</Text>
                                <View style={[styles.badgeBlue, { backgroundColor: stockBadge.bg }]}>
                                    <Text style={[styles.badgeTextBlue, { color: stockBadge.text }]}>{stockBadge.label}</Text>
                                </View>
                            </View>

                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Product Code</Text>
                                <Text style={styles.summaryValue}>{displayCode || '-'}</Text>
                            </View>
                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Unit</Text>
                                <Text style={styles.summaryValue}>{displayUnit}</Text>
                            </View>
                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Estimated Stock Value</Text>
                                <Text style={styles.summaryValue}>{formatRupees(estimatedStockValue)}</Text>
                            </View>
                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Added By</Text>
                                <Text style={styles.summaryValue}>{product?.user_name || '-'}</Text>
                            </View>
                            <View style={[styles.summaryRow, { borderBottomWidth: 0 }]}>
                                <Text style={styles.summaryLabel}>Created On</Text>
                                <Text style={styles.summaryValue}>{formatDate(product?.created_at)}</Text>
                            </View>
                        </Animated.View>
                    </>
                )}
            </ScrollView>

            {/* --- EDIT PRODUCT MODAL --- */}
            <Modal visible={editVisible} transparent animationType="fade" onRequestClose={() => setEditVisible(false)}>
                <KeyboardAwareModalContainer
                    backdropStyle={styles.modalBackdrop}
                    scrollContentStyle={styles.modalScroll}
                >
                        <View style={styles.modalCard}>
                            <Text style={styles.modalTitle}>Edit Product</Text>

                            <Text style={styles.modalLabel}>Product Name *</Text>
                            <TextInput
                                style={styles.modalInput}
                                value={form.name}
                                onChangeText={(t) => setForm((p) => ({ ...p, name: t }))}
                                placeholder="Product name"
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
        width: 48,
        height: 48,
        borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 14,
    },
    headerTitle: { color: colors.white, fontSize: 22, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },

    // Actions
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
    editIconPill: {
        width: 24,
        height: 24,
        borderRadius: 8,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionBtnEditText: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.primaryDark },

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
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },

    // Full Width Card
    cardFull: {
        backgroundColor: colors.white,
        borderRadius: 16,
        marginHorizontal: 20,
        marginTop: 16,
        padding: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },

    // Card Typography
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    iconWrap: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 8,
    },
    cardTitle: { flex: 1, fontSize: 13, fontFamily: fonts.bold, color: colors.text },
    cardTitleFull: { fontSize: 14, fontFamily: fonts.bold, color: colors.text },

    listRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.04)' },
    listLabel: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted, marginBottom: 3 },
    listValue: { fontSize: 13, fontFamily: fonts.semiBold, color: colors.text },

    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 11,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.04)',
    },
    summaryLabel: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted },
    summaryValue: { fontSize: 13, fontFamily: fonts.bold, color: colors.text },

    // Badges
    badgeGreen: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    badgeDotGreen: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    badgeTextGreen: { fontSize: 11, fontFamily: fonts.bold },
    badgeBlue: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
    badgeTextBlue: { fontSize: 11, fontFamily: fonts.bold },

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
