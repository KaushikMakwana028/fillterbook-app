import React, { useEffect, useRef, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    Animated,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { useAuth } from '../context/AuthContext';
import { addOrder, updateOrder } from '../services/orderService';
import { searchCustomersWithProducts } from '../services/amcService';
import { fetchProducts } from '../services/productService';

const getTodayIso = () => new Date().toISOString().slice(0, 10);

const SERVICE_COUNT_PRESETS = ['0', '2', '4', '6'];
const INTERVAL_PRESETS = ['3', '4', '6', '12'];
const EMI_DURATION_PRESETS = ['3', '6', '9', '12'];

export default function OrderFormScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const mode = route?.params?.mode === 'edit' ? 'edit' : 'add';
    const existingOrder = route?.params?.order || null;
    const isEdit = mode === 'edit' && Boolean(existingOrder?.id);
    const orderId = Number(existingOrder?.id || 0);

    const [form, setForm] = useState(() => ({
        customer_id: isEdit ? Number(existingOrder?.customer_id || 0) : 0,
        customer_name: existingOrder?.customer_name || existingOrder?.customer || '',
        customer_mobile: existingOrder?.customer_mobile || existingOrder?.phone || '',
        address: existingOrder?.customer_address || '',
        product_name: existingOrder?.product_name || existingOrder?.product || '',
        product_modal: existingOrder?.product_modal || '',
        price:
            existingOrder?.price !== undefined && existingOrder?.price !== null
                ? String(existingOrder.price)
                : '',
        down_payment:
            existingOrder?.down_payment !== undefined && existingOrder?.down_payment !== null
                ? String(existingOrder.down_payment)
                : '0',
        payment_type: Number(existingOrder?.payment_type) === 1 ? '1' : '0',
        emi_month:
            existingOrder?.emi_duration && Number(existingOrder.emi_duration) > 0
                ? String(existingOrder.emi_duration)
                : '6',
        emi_date: existingOrder?.emi_start_date || getTodayIso(),
        date_of_purchase: existingOrder?.date_of_purchase || getTodayIso(),
        total_services:
            existingOrder?.total_services !== undefined && existingOrder?.total_services !== null
                ? String(existingOrder.total_services)
                : '4',
        service_interval:
            existingOrder?.service_interval !== undefined && existingOrder?.service_interval !== null
                ? String(existingOrder.service_interval)
                : '3',
        start_service_date: existingOrder?.start_service_date || '',
    }));

    const [customerSearch, setCustomerSearch] = useState('');
    const [customerResults, setCustomerResults] = useState([]);
    const [searchingCustomers, setSearchingCustomers] = useState(false);
    const [inventoryProducts, setInventoryProducts] = useState([]);
    const [saving, setSaving] = useState(false);

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;
    const searchTimer = useRef(null);

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();

        fetchProducts({ page: 1, per_page: 25 })
            .then((res) => {
                if (Array.isArray(res?.data)) setInventoryProducts(res.data);
            })
            .catch(() => {
                // Quick product suggestions are optional
            });

        return () => {
            if (searchTimer.current) clearTimeout(searchTimer.current);
        };
    }, []);

    const handleCustomerSearch = (text) => {
        setCustomerSearch(text);
        if (searchTimer.current) clearTimeout(searchTimer.current);

        if (!text.trim()) {
            setCustomerResults([]);
            return;
        }

        searchTimer.current = setTimeout(async () => {
            setSearchingCustomers(true);
            try {
                const res = await searchCustomersWithProducts(text);
                setCustomerResults(Array.isArray(res?.data) ? res.data : []);
            } catch (err) {
                if (err?.status === 401) {
                    await clearSession();
                }
            } finally {
                setSearchingCustomers(false);
            }
        }, 300);
    };

    const handleSelectCustomer = (item) => {
        setForm((prev) => ({
            ...prev,
            customer_id: Number(item.id || 0),
            customer_name: item.name || '',
            customer_mobile: item.mobile || '',
            address: item.address || '',
        }));
        setCustomerResults([]);
        setCustomerSearch('');
    };

    const handleClearCustomer = () => {
        setForm((prev) => ({
            ...prev,
            customer_id: 0,
            customer_name: '',
            customer_mobile: '',
            address: '',
        }));
    };

    const handleSelectInventoryProduct = (prod) => {
        const suggestedPrice =
            prod.sell_price !== null && prod.sell_price !== undefined && Number(prod.sell_price) > 0
                ? String(prod.sell_price)
                : Number(prod.purchase_price) > 0
                    ? String(prod.purchase_price)
                    : form.price;

        setForm((prev) => ({
            ...prev,
            product_name: prod.name || prev.product_name,
            product_modal: prod.brand || prev.product_modal,
            price: suggestedPrice || prev.price,
        }));
    };

    const handleSubmit = async () => {
        if (saving) return;

        const cleanMobile = form.customer_mobile.replace(/\D/g, '');
        if (!isEdit && !form.customer_id) {
            if (!form.customer_name.trim() || cleanMobile.length < 10) {
                Alert.alert('Required Fields', 'Select an existing customer or enter customer name and 10-digit mobile.');
                return;
            }
        }
        if (!form.product_name.trim()) {
            Alert.alert('Required Fields', 'Please enter a product name.');
            return;
        }
        const priceNum = Number(form.price);
        if (form.price.trim() === '' || Number.isNaN(priceNum) || priceNum <= 0) {
            Alert.alert('Invalid Price', 'Please enter an order price greater than 0.');
            return;
        }
        const downNum = Number(form.down_payment || 0);
        if (Number.isNaN(downNum) || downNum < 0 || downNum > priceNum) {
            Alert.alert('Invalid Amount', 'Down payment must be between 0 and the order price.');
            return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date_of_purchase.trim())) {
            Alert.alert('Invalid Date', 'Purchase date must be in YYYY-MM-DD format.');
            return;
        }
        if (form.start_service_date.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(form.start_service_date.trim())) {
            Alert.alert('Invalid Date', 'Start service date must be in YYYY-MM-DD format.');
            return;
        }

        const isEmiOrder = form.payment_type === '1';
        const emiMonthsNum = Math.max(0, parseInt(form.emi_month || '0', 10) || 0);
        if (isEmiOrder) {
            if (emiMonthsNum <= 0) {
                Alert.alert('Invalid EMI Duration', 'Please enter EMI duration in months greater than 0.');
                return;
            }
            if (!isEdit && !/^\d{4}-\d{2}-\d{2}$/.test(form.emi_date.trim())) {
                Alert.alert('Invalid Date', 'First EMI date must be in YYYY-MM-DD format.');
                return;
            }
        }

        setSaving(true);
        try {
            if (isEdit) {
                const res = await updateOrder(orderId, {
                    product_name: form.product_name.trim(),
                    product_modal: form.product_modal.trim(),
                    date_of_purchase: form.date_of_purchase.trim(),
                    price: priceNum,
                    down_payment: downNum,
                    payment_type: isEmiOrder ? 1 : 0,
                    emi_month: isEmiOrder ? emiMonthsNum : 0,
                    total_services: Math.max(0, parseInt(form.total_services || '0', 10) || 0),
                    service_interval: Math.max(0, parseInt(form.service_interval || '0', 10) || 0),
                });
                Alert.alert('Updated', res?.message || 'Order updated successfully.', [
                    { text: 'OK', onPress: () => navigation.goBack() },
                ]);
            } else {
                const payload = {
                    product_name: form.product_name.trim(),
                    product_modal: form.product_modal.trim(),
                    date_of_purchase: form.date_of_purchase.trim(),
                    price: priceNum,
                    down_payment: downNum,
                    payment_type: isEmiOrder ? 1 : 0,
                    emi_month: isEmiOrder ? emiMonthsNum : 0,
                    emi_date: isEmiOrder ? form.emi_date.trim() : '',
                    total_services: Math.max(0, parseInt(form.total_services || '0', 10) || 0),
                    service_interval: Math.max(0, parseInt(form.service_interval || '0', 10) || 0),
                };
                if (form.start_service_date.trim()) {
                    payload.start_service_date = form.start_service_date.trim();
                }
                if (form.customer_id > 0) {
                    payload.customer_id = form.customer_id;
                    payload.customer_mobile = cleanMobile.slice(-10);
                } else {
                    payload.customer_name = form.customer_name.trim();
                    payload.customer_mobile = cleanMobile.slice(-10);
                    payload.address = form.address.trim();
                }

                const res = await addOrder(payload);
                Alert.alert('Order Created', res?.message || 'Order added successfully.', [
                    { text: 'OK', onPress: () => navigation.goBack() },
                ]);
            }
        } catch (err) {
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            Alert.alert(isEdit ? 'Update Failed' : 'Create Failed', err?.message || 'Unable to save order.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <StatusBar style="light" />

            {/* --- HEADER --- */}
            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                <LinearGradient
                    colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 10 }]}
                >
                    <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                        <Ionicons name="arrow-back" size={20} color={colors.white} />
                        <Text style={styles.backBtnText}>Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>
                        {isEdit
                            ? `Edit ${existingOrder?.order_code || `ORD-${String(orderId).padStart(5, '0')}`}`
                            : 'Create New Order'}
                    </Text>
                    <Text style={styles.headerSub}>
                        {isEdit
                            ? 'Update product, pricing, and service schedule settings'
                            : 'Add customer order and automatically generate service schedule'}
                    </Text>
                </LinearGradient>
            </Animated.View>

            <ScrollView
                contentContainerStyle={{ paddingBottom: 40 }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                {/* --- STEP 1: CUSTOMER --- */}
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeader}>
                        <View style={styles.cardHeaderLeft}>
                            <View style={styles.stepIcon}>
                                <Ionicons name="person-outline" size={16} color={colors.primary} />
                            </View>
                            <Text style={styles.cardTitle}>Customer Information</Text>
                        </View>
                        {!isEdit && form.customer_id > 0 ? (
                            <TouchableOpacity onPress={handleClearCustomer}>
                                <Text style={styles.clearLink}>Change</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    {isEdit ? (
                        <View style={styles.selectedBox}>
                            <Text style={styles.selectedName}>{form.customer_name || 'Customer'}</Text>
                            <Text style={styles.selectedSub}>{form.customer_mobile || '-'}</Text>
                        </View>
                    ) : (
                        <>
                            <Text style={styles.inputLabel}>Search Existing Customer</Text>
                            <View style={styles.inputBox}>
                                <Ionicons name="search-outline" size={18} color={colors.muted} />
                                <TextInput
                                    style={styles.input}
                                    placeholder="Search by name or mobile..."
                                    placeholderTextColor="#9FB0C5"
                                    value={customerSearch}
                                    onChangeText={handleCustomerSearch}
                                />
                                {searchingCustomers ? <ActivityIndicator size="small" color={colors.primary} /> : null}
                            </View>

                            {customerResults.length > 0 ? (
                                <View style={styles.dropdownBox}>
                                    {customerResults.map((c) => (
                                        <TouchableOpacity
                                            key={c.id}
                                            style={styles.dropdownItem}
                                            onPress={() => handleSelectCustomer(c)}
                                        >
                                            <Text style={styles.dropdownName}>{c.name}</Text>
                                            <Text style={styles.dropdownMeta}>
                                                {c.mobile}{c.address ? ` • ${c.address}` : ''}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            ) : null}

                            <Text style={styles.inputLabel}>Customer Name <Text style={styles.required}>*</Text></Text>
                            <View style={styles.inputBox}>
                                <Ionicons name="person-outline" size={18} color={colors.muted} />
                                <TextInput
                                    style={styles.input}
                                    placeholder="Full name"
                                    placeholderTextColor="#9FB0C5"
                                    editable={form.customer_id === 0}
                                    value={form.customer_name}
                                    onChangeText={(t) => setForm((p) => ({ ...p, customer_name: t }))}
                                />
                            </View>

                            <Text style={styles.inputLabel}>Mobile Number <Text style={styles.required}>*</Text></Text>
                            <View style={styles.inputBox}>
                                <Ionicons name="call-outline" size={18} color={colors.muted} />
                                <TextInput
                                    style={styles.input}
                                    placeholder="10-digit mobile number"
                                    placeholderTextColor="#9FB0C5"
                                    keyboardType="number-pad"
                                    maxLength={10}
                                    editable={form.customer_id === 0}
                                    value={form.customer_mobile}
                                    onChangeText={(t) => setForm((p) => ({ ...p, customer_mobile: t.replace(/\D/g, '') }))}
                                />
                            </View>

                            <Text style={styles.inputLabel}>Address</Text>
                            <View style={styles.inputBox}>
                                <Ionicons name="location-outline" size={18} color={colors.muted} />
                                <TextInput
                                    style={styles.input}
                                    placeholder="Customer address"
                                    placeholderTextColor="#9FB0C5"
                                    editable={form.customer_id === 0}
                                    value={form.address}
                                    onChangeText={(t) => setForm((p) => ({ ...p, address: t }))}
                                />
                            </View>
                        </>
                    )}
                </Animated.View>

                {/* --- STEP 2: PRODUCT & PRICING --- */}
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeader}>
                        <View style={styles.cardHeaderLeft}>
                            <View style={styles.stepIcon}>
                                <Ionicons name="cube-outline" size={16} color={colors.primary} />
                            </View>
                            <Text style={styles.cardTitle}>Product & Pricing</Text>
                        </View>
                        <View style={[styles.cashBadge, form.payment_type === '1' && { backgroundColor: '#E0F2FE' }]}>
                            <View style={[styles.cashDot, form.payment_type === '1' && { backgroundColor: '#0284C7' }]} />
                            <Text style={[styles.cashText, form.payment_type === '1' && { color: '#0284C7' }]}>
                                {form.payment_type === '1' ? 'EMI' : 'Cash'}
                            </Text>
                        </View>
                    </View>

                    {inventoryProducts.length > 0 ? (
                        <>
                            <Text style={styles.inputLabel}>Quick Pick from Inventory</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                    {inventoryProducts.map((prod) => (
                                        <TouchableOpacity
                                            key={prod.id}
                                            style={[styles.chip, form.product_name === prod.name && styles.chipActive]}
                                            onPress={() => handleSelectInventoryProduct(prod)}
                                        >
                                            <Text style={[styles.chipText, form.product_name === prod.name && styles.chipTextActive]}>
                                                {prod.name}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </ScrollView>
                        </>
                    ) : null}

                    <Text style={styles.inputLabel}>Product Name <Text style={styles.required}>*</Text></Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="cube-outline" size={18} color={colors.muted} />
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. Aqua guard"
                            placeholderTextColor="#9FB0C5"
                            value={form.product_name}
                            onChangeText={(t) => setForm((p) => ({ ...p, product_name: t }))}
                        />
                    </View>

                    <Text style={styles.inputLabel}>Model / Brand</Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="pricetag-outline" size={18} color={colors.muted} />
                        <TextInput
                            style={styles.input}
                            placeholder="Optional model or variant"
                            placeholderTextColor="#9FB0C5"
                            value={form.product_modal}
                            onChangeText={(t) => setForm((p) => ({ ...p, product_modal: t }))}
                        />
                    </View>

                    <View style={styles.twoCol}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>Order Price (₹) <Text style={styles.required}>*</Text></Text>
                            <View style={styles.inputBox}>
                                <TextInput
                                    style={styles.input}
                                    placeholder="12000"
                                    placeholderTextColor="#9FB0C5"
                                    keyboardType="decimal-pad"
                                    value={form.price}
                                    onChangeText={(t) => setForm((p) => ({ ...p, price: t.replace(/[^0-9.]/g, '') }))}
                                />
                            </View>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>Down Payment (₹)</Text>
                            <View style={styles.inputBox}>
                                <TextInput
                                    style={styles.input}
                                    placeholder="0"
                                    placeholderTextColor="#9FB0C5"
                                    keyboardType="decimal-pad"
                                    value={form.down_payment}
                                    onChangeText={(t) => setForm((p) => ({ ...p, down_payment: t.replace(/[^0-9.]/g, '') }))}
                                />
                            </View>
                        </View>
                    </View>

                    <Text style={styles.inputLabel}>Purchase Date (YYYY-MM-DD) <Text style={styles.required}>*</Text></Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="calendar-outline" size={18} color={colors.muted} />
                        <TextInput
                            style={styles.input}
                            placeholder="2026-12-02"
                            placeholderTextColor="#9FB0C5"
                            value={form.date_of_purchase}
                            onChangeText={(t) => setForm((p) => ({ ...p, date_of_purchase: t }))}
                        />
                    </View>

                    <Text style={styles.inputLabel}>Payment Mode <Text style={styles.required}>*</Text></Text>
                    <View style={styles.paymentToggleRow}>
                        <TouchableOpacity
                            style={[styles.paymentOption, form.payment_type === '0' && styles.paymentOptionActive]}
                            onPress={() => setForm((p) => ({ ...p, payment_type: '0' }))}
                        >
                            <Ionicons
                                name="cash-outline"
                                size={16}
                                color={form.payment_type === '0' ? colors.white : colors.muted}
                            />
                            <Text style={[styles.paymentOptionText, form.payment_type === '0' && styles.paymentOptionTextActive]}>
                                Cash (Full Payment)
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.paymentOption, form.payment_type === '1' && styles.paymentOptionActive]}
                            onPress={() => setForm((p) => ({ ...p, payment_type: '1' }))}
                        >
                            <Ionicons
                                name="card-outline"
                                size={16}
                                color={form.payment_type === '1' ? colors.white : colors.muted}
                            />
                            <Text style={[styles.paymentOptionText, form.payment_type === '1' && styles.paymentOptionTextActive]}>
                                EMI Plan
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {form.payment_type === '1' ? (
                        <View style={styles.emiSection}>
                            <View style={styles.twoCol}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>EMI Months <Text style={styles.required}>*</Text></Text>
                                    <View style={styles.inputBox}>
                                        <TextInput
                                            style={styles.input}
                                            keyboardType="number-pad"
                                            placeholder="6"
                                            placeholderTextColor="#9FB0C5"
                                            value={form.emi_month}
                                            onChangeText={(t) => setForm((p) => ({ ...p, emi_month: t.replace(/\D/g, '') }))}
                                        />
                                    </View>
                                </View>
                                {!isEdit ? (
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.inputLabel}>First EMI Date <Text style={styles.required}>*</Text></Text>
                                        <View style={styles.inputBox}>
                                            <TextInput
                                                style={styles.input}
                                                placeholder="YYYY-MM-DD"
                                                placeholderTextColor="#9FB0C5"
                                                value={form.emi_date}
                                                onChangeText={(t) => setForm((p) => ({ ...p, emi_date: t }))}
                                            />
                                        </View>
                                    </View>
                                ) : null}
                            </View>

                            <View style={styles.presetRow}>
                                {EMI_DURATION_PRESETS.map((val) => (
                                    <TouchableOpacity
                                        key={val}
                                        style={[styles.presetChip, form.emi_month === val && styles.chipActive]}
                                        onPress={() => setForm((p) => ({ ...p, emi_month: val }))}
                                    >
                                        <Text style={[styles.presetText, form.emi_month === val && styles.chipTextActive]}>
                                            {val}m
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {(() => {
                                const priceVal = Number(form.price) || 0;
                                const downVal = Number(form.down_payment) || 0;
                                const monthsVal = parseInt(form.emi_month || '0', 10) || 0;
                                const balance = Math.max(0, priceVal - downVal);
                                const monthly = monthsVal > 0 ? balance / monthsVal : 0;
                                return (
                                    <View style={styles.emiPreviewBox}>
                                        <View>
                                            <Text style={styles.emiPreviewLabel}>Financed Amount</Text>
                                            <Text style={styles.emiPreviewVal}>₹{balance.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</Text>
                                        </View>
                                        <View style={{ alignItems: 'flex-end' }}>
                                            <Text style={styles.emiPreviewLabel}>Monthly EMI</Text>
                                            <Text style={[styles.emiPreviewVal, { color: colors.primary }]}>
                                                ₹{monthly.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo
                                            </Text>
                                        </View>
                                    </View>
                                );
                            })()}
                        </View>
                    ) : null}
                </Animated.View>

                {/* --- STEP 3: SERVICE SCHEDULE --- */}
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeader}>
                        <View style={styles.cardHeaderLeft}>
                            <View style={styles.stepIcon}>
                                <Ionicons name="construct-outline" size={16} color={colors.primary} />
                            </View>
                            <Text style={styles.cardTitle}>Service Schedule</Text>
                        </View>
                    </View>

                    <View style={styles.twoCol}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>Total Services</Text>
                            <View style={styles.inputBox}>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="number-pad"
                                    value={form.total_services}
                                    onChangeText={(t) => setForm((p) => ({ ...p, total_services: t.replace(/\D/g, '') }))}
                                />
                            </View>
                            <View style={styles.presetRow}>
                                {SERVICE_COUNT_PRESETS.map((val) => (
                                    <TouchableOpacity
                                        key={val}
                                        style={[styles.presetChip, form.total_services === val && styles.chipActive]}
                                        onPress={() => setForm((p) => ({ ...p, total_services: val }))}
                                    >
                                        <Text style={[styles.presetText, form.total_services === val && styles.chipTextActive]}>
                                            {val}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>Interval (Months)</Text>
                            <View style={styles.inputBox}>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="number-pad"
                                    value={form.service_interval}
                                    onChangeText={(t) => setForm((p) => ({ ...p, service_interval: t.replace(/\D/g, '') }))}
                                />
                            </View>
                            <View style={styles.presetRow}>
                                {INTERVAL_PRESETS.map((val) => (
                                    <TouchableOpacity
                                        key={val}
                                        style={[styles.presetChip, form.service_interval === val && styles.chipActive]}
                                        onPress={() => setForm((p) => ({ ...p, service_interval: val }))}
                                    >
                                        <Text style={[styles.presetText, form.service_interval === val && styles.chipTextActive]}>
                                            {val}m
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    </View>

                    {!isEdit ? (
                        <>
                            <Text style={styles.inputLabel}>First Service Date (Optional, YYYY-MM-DD)</Text>
                            <View style={styles.inputBox}>
                                <Ionicons name="calendar-outline" size={18} color={colors.muted} />
                                <TextInput
                                    style={styles.input}
                                    placeholder="Auto-calculated if left blank"
                                    placeholderTextColor="#9FB0C5"
                                    value={form.start_service_date}
                                    onChangeText={(t) => setForm((p) => ({ ...p, start_service_date: t }))}
                                />
                            </View>
                        </>
                    ) : null}

                    <View style={styles.actionRow}>
                        <TouchableOpacity
                            style={styles.cancelBtn}
                            disabled={saving}
                            onPress={() => navigation.goBack()}
                        >
                            <Text style={styles.cancelBtnText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.saveBtn}
                            disabled={saving}
                            onPress={handleSubmit}
                        >
                            {saving ? (
                                <ActivityIndicator size="small" color={colors.white} />
                            ) : (
                                <>
                                    <Ionicons name="checkmark-outline" size={18} color={colors.white} />
                                    <Text style={styles.saveBtnText}>
                                        {isEdit ? 'Update Order' : 'Create Order'}
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </View>
                </Animated.View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    header: {
        paddingHorizontal: 20,
        paddingBottom: 24,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    backBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginBottom: 14,
        paddingVertical: 6,
        paddingHorizontal: 12,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
    },
    backBtnText: { color: colors.white, fontSize: 13, fontFamily: fonts.semiBold, marginLeft: 6 },
    headerTitle: { color: colors.white, fontSize: 22, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },

    card: {
        backgroundColor: colors.white,
        borderRadius: 20,
        marginHorizontal: 20,
        marginTop: 16,
        padding: 18,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    cardHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    stepIcon: {
        width: 30,
        height: 30,
        borderRadius: 9,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardTitle: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },
    clearLink: { fontSize: 12, fontFamily: fonts.bold, color: colors.primary },

    cashBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#D1FAE5',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    cashDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#059669', marginRight: 6 },
    cashText: { fontSize: 11, fontFamily: fonts.bold, color: '#059669' },

    selectedBox: {
        backgroundColor: colors.inputBg,
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    selectedName: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },
    selectedSub: { fontSize: 13, fontFamily: fonts.medium, color: colors.muted, marginTop: 2 },

    dropdownBox: {
        marginTop: 6,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.white,
        overflow: 'hidden',
    },
    dropdownItem: {
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.04)',
    },
    dropdownName: { fontSize: 13, fontFamily: fonts.bold, color: colors.text },
    dropdownMeta: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted, marginTop: 2 },

    inputLabel: { fontSize: 12, fontFamily: fonts.semiBold, color: colors.muted, marginTop: 12, marginBottom: 6 },
    required: { color: colors.error },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 48,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
        gap: 8,
    },
    input: { flex: 1, fontSize: 14, fontFamily: fonts.medium, color: colors.text, height: '100%' },

    twoCol: { flexDirection: 'row', gap: 10 },
    paymentToggleRow: { flexDirection: 'row', gap: 10 },
    paymentOption: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 46,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
        gap: 6,
    },
    paymentOptionActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    paymentOptionText: { fontSize: 12, fontFamily: fonts.bold, color: colors.muted },
    paymentOptionTextActive: { color: colors.white },
    emiSection: { marginTop: 4 },
    emiPreviewBox: {
        marginTop: 12,
        padding: 12,
        borderRadius: 12,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#DBEAFE',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    emiPreviewLabel: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted },
    emiPreviewVal: { fontSize: 14, fontFamily: fonts.extraBold, color: colors.text, marginTop: 2 },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
    },
    chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: 12, fontFamily: fonts.semiBold, color: colors.text },
    chipTextActive: { color: colors.white },

    presetRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
    presetChip: {
        flex: 1,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
        alignItems: 'center',
    },
    presetText: { fontSize: 11, fontFamily: fonts.bold, color: colors.text },

    actionRow: { flexDirection: 'row', gap: 10, marginTop: 22 },
    cancelBtn: {
        flex: 1,
        height: 48,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelBtnText: { fontSize: 14, fontFamily: fonts.bold, color: colors.muted },
    saveBtn: {
        flex: 1.5,
        height: 48,
        borderRadius: 12,
        backgroundColor: colors.primary,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    saveBtnText: { fontSize: 14, fontFamily: fonts.bold, color: colors.white },
});
