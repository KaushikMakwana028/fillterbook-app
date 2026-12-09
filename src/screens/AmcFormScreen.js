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
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import {
    addAmc,
    searchCustomersWithProducts,
    updateAmc,
} from '../services/amcService';

const formatIsoDate = (date) => date.toISOString().slice(0, 10);

const addMonthsToIso = (startIso, months) => {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(startIso) ? new Date(`${startIso}T00:00:00`) : new Date();
    if (Number.isNaN(base.getTime())) return formatIsoDate(new Date());
    const next = new Date(base);
    next.setMonth(next.getMonth() + months);
    return formatIsoDate(next);
};

export default function AmcFormScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const mode = route?.params?.mode === 'edit' ? 'edit' : 'add';
    const existingAmc = route?.params?.amc || null;
    const isEdit = mode === 'edit' && Boolean(existingAmc?.id || existingAmc?.amc_id);
    const amcId = Number(existingAmc?.id || existingAmc?.amc_id || 0);

    const todayIso = formatIsoDate(new Date());
    const defaultEndIso = addMonthsToIso(todayIso, 12);

    const [form, setForm] = useState(() => ({
        customer_id: isEdit ? Number(existingAmc?.customer_id || 0) : 0,
        customer_name: existingAmc?.customer_name || existingAmc?.customer || '',
        mobile: existingAmc?.customer_mobile || existingAmc?.phone || '',
        address: existingAmc?.customer_address || '',
        product_name: existingAmc?.product_name || existingAmc?.product || '',
        start_date: existingAmc?.start_date || todayIso,
        end_date: existingAmc?.end_date || defaultEndIso,
        amc_amount:
            existingAmc?.amc_amount !== undefined && existingAmc?.amc_amount !== null
                ? String(existingAmc.amc_amount)
                : '',
        special_notes: existingAmc?.special_notes || '',
    }));

    const [customerSearch, setCustomerSearch] = useState('');
    const [customerResults, setCustomerResults] = useState([]);
    const [searchingCustomers, setSearchingCustomers] = useState(false);
    const [customerProducts, setCustomerProducts] = useState([]);
    const [saving, setSaving] = useState(false);

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));
    const searchTimer = useRef(null);
    const customerSearchSeqRef = useRef(0);

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();

        return () => {
            if (searchTimer.current) clearTimeout(searchTimer.current);
        };
    }, []);

    const handleCustomerSearch = (text) => {
        setCustomerSearch(text);
        if (searchTimer.current) clearTimeout(searchTimer.current);

        if (!text.trim()) {
            customerSearchSeqRef.current += 1;
            setSearchingCustomers(false);
            setCustomerResults([]);
            return;
        }

        const reqId = ++customerSearchSeqRef.current;
        searchTimer.current = setTimeout(async () => {
            setSearchingCustomers(true);
            try {
                const res = await searchCustomersWithProducts(text);
                if (reqId !== customerSearchSeqRef.current) return;
                setCustomerResults(Array.isArray(res?.data) ? res.data : []);
            } catch (err) {
                if (err?.isStaleSession || reqId !== customerSearchSeqRef.current) return;
                if (err?.status === 401) {
                    await clearSession();
                }
            } finally {
                if (reqId === customerSearchSeqRef.current) {
                    setSearchingCustomers(false);
                }
            }
        }, 300);
    };

    const handleSelectCustomer = (item) => {
        const products = Array.isArray(item.products) ? item.products.filter(Boolean) : [];
        setForm((prev) => ({
            ...prev,
            customer_id: Number(item.id || 0),
            customer_name: item.name || '',
            mobile: item.mobile || '',
            address: item.address || '',
            product_name: prev.product_name || products[0] || '',
        }));
        setCustomerProducts(products);
        setCustomerResults([]);
        setCustomerSearch('');
    };

    const handleClearSelectedCustomer = () => {
        setForm((prev) => ({
            ...prev,
            customer_id: 0,
            customer_name: '',
            mobile: '',
            address: '',
        }));
        setCustomerProducts([]);
    };

    const applyDuration = (months) => {
        const nextEnd = addMonthsToIso(form.start_date, months);
        setForm((prev) => ({ ...prev, end_date: nextEnd }));
    };

    const handleSubmit = async () => {
        if (saving) return;

        const cleanMobile = form.mobile.replace(/\D/g, '');
        if (!isEdit && !form.customer_id) {
            if (!form.customer_name.trim() || cleanMobile.length < 10) {
                appAlert('Required Fields', 'Select an existing customer or enter name and a 10-digit mobile number.');
                return;
            }
        }
        if (!form.product_name.trim()) {
            appAlert('Required Fields', 'Please enter a product name.');
            return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(form.start_date.trim()) || !/^\d{4}-\d{2}-\d{2}$/.test(form.end_date.trim())) {
            appAlert('Invalid Date', 'Start date and end date must be in YYYY-MM-DD format.');
            return;
        }
        if (form.end_date.trim() < form.start_date.trim()) {
            appAlert('Invalid Date', 'End date must be on or after start date.');
            return;
        }
        if (form.amc_amount.trim() === '' || Number.isNaN(Number(form.amc_amount))) {
            appAlert('Required Fields', 'Please enter a valid AMC amount.');
            return;
        }

        setSaving(true);
        try {
            if (isEdit) {
                const res = await updateAmc(amcId, {
                    product_name: form.product_name.trim(),
                    start_date: form.start_date.trim(),
                    end_date: form.end_date.trim(),
                    amc_amount: Number(form.amc_amount),
                    special_notes: form.special_notes.trim(),
                });
                appAlert('Updated', res?.message || 'AMC updated successfully.', [
                    { text: 'OK', onPress: () => navigation.goBack() },
                ]);
            } else {
                const payload = {
                    product_name: form.product_name.trim(),
                    start_date: form.start_date.trim(),
                    end_date: form.end_date.trim(),
                    amc_amount: Number(form.amc_amount),
                    special_notes: form.special_notes.trim(),
                };
                if (form.customer_id > 0) {
                    payload.customer_id = form.customer_id;
                } else {
                    payload.name = form.customer_name.trim();
                    payload.mobile = cleanMobile.slice(-10);
                    payload.address = form.address.trim();
                }

                const res = await addAmc(payload);
                appAlert('Added', res?.message || 'AMC added successfully.', [
                    { text: 'OK', onPress: () => navigation.goBack() },
                ]);
            }
        } catch (err) {
            if (err?.isStaleSession) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert(isEdit ? 'Update Failed' : 'Add Failed', err?.message || 'Unable to save AMC contract.');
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
                        {isEdit ? `Edit AMC #${amcId}` : 'Add AMC Contract'}
                    </Text>
                    <Text style={styles.headerSub}>
                        {isEdit
                            ? 'Update product, validity period, amount, and notes'
                            : 'Create an annual maintenance contract for a customer'}
                    </Text>
                </LinearGradient>
            </Animated.View>

            <ScrollView
                contentContainerStyle={{ paddingBottom: 40 }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                {/* --- CUSTOMER SECTION --- */}
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeader}>
                        <View style={styles.cardHeaderLeft}>
                            <Ionicons name="person-outline" size={18} color={colors.primary} />
                            <Text style={styles.cardTitle}>Customer Information</Text>
                        </View>
                        {!isEdit && form.customer_id > 0 ? (
                            <TouchableOpacity onPress={handleClearSelectedCustomer}>
                                <Text style={styles.clearLink}>Change</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    {isEdit ? (
                        <View style={styles.selectedBox}>
                            <Text style={styles.selectedName}>{form.customer_name || 'Customer'}</Text>
                            <Text style={styles.selectedSub}>{form.mobile || '-'}</Text>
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
                                                {c.mobile}{c.products?.length ? ` • ${c.products.join(', ')}` : ''}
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
                                    placeholder="Enter customer name"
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
                                    value={form.mobile}
                                    onChangeText={(t) => setForm((p) => ({ ...p, mobile: t.replace(/\D/g, '') }))}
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

                {/* --- CONTRACT DETAILS --- */}
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeader}>
                        <View style={styles.cardHeaderLeft}>
                            <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
                            <Text style={styles.cardTitle}>Contract Details</Text>
                        </View>
                    </View>

                    {customerProducts.length > 0 ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                {customerProducts.map((prod, idx) => (
                                    <TouchableOpacity
                                        key={`${prod}-${idx}`}
                                        style={[styles.chip, form.product_name === prod && styles.chipActive]}
                                        onPress={() => setForm((p) => ({ ...p, product_name: prod }))}
                                    >
                                        <Text style={[styles.chipText, form.product_name === prod && styles.chipTextActive]}>
                                            {prod}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </ScrollView>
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

                    <View style={styles.twoCol}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>Start Date <Text style={styles.required}>*</Text></Text>
                            <View style={styles.inputBox}>
                                <TextInput
                                    style={styles.input}
                                    placeholder="YYYY-MM-DD"
                                    placeholderTextColor="#9FB0C5"
                                    value={form.start_date}
                                    onChangeText={(t) => setForm((p) => ({ ...p, start_date: t }))}
                                />
                            </View>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>End Date <Text style={styles.required}>*</Text></Text>
                            <View style={styles.inputBox}>
                                <TextInput
                                    style={styles.input}
                                    placeholder="YYYY-MM-DD"
                                    placeholderTextColor="#9FB0C5"
                                    value={form.end_date}
                                    onChangeText={(t) => setForm((p) => ({ ...p, end_date: t }))}
                                />
                            </View>
                        </View>
                    </View>

                    <View style={styles.durationRow}>
                        <TouchableOpacity style={styles.chip} onPress={() => applyDuration(6)}>
                            <Text style={styles.chipText}>6 Months</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.chip} onPress={() => applyDuration(12)}>
                            <Text style={styles.chipText}>1 Year</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.chip} onPress={() => applyDuration(24)}>
                            <Text style={styles.chipText}>2 Years</Text>
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.inputLabel}>AMC Amount (₹) <Text style={styles.required}>*</Text></Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="wallet-outline" size={18} color={colors.muted} />
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. 4500"
                            placeholderTextColor="#9FB0C5"
                            keyboardType="decimal-pad"
                            value={form.amc_amount}
                            onChangeText={(t) => setForm((p) => ({ ...p, amc_amount: t.replace(/[^0-9.]/g, '') }))}
                        />
                    </View>

                    <Text style={styles.inputLabel}>Special Notes</Text>
                    <View style={[styles.inputBox, { height: 86, alignItems: 'flex-start', paddingTop: 12 }]}>
                        <Ionicons name="document-text-outline" size={18} color={colors.muted} style={{ marginTop: 2 }} />
                        <TextInput
                            style={[styles.input, { height: '100%' }]}
                            placeholder="Optional remarks or contract notes"
                            placeholderTextColor="#9FB0C5"
                            multiline
                            textAlignVertical="top"
                            value={form.special_notes}
                            onChangeText={(t) => setForm((p) => ({ ...p, special_notes: t }))}
                        />
                    </View>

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
                                        {isEdit ? 'Update Contract' : 'Save Contract'}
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
    cardTitle: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },
    clearLink: { fontSize: 12, fontFamily: fonts.bold, color: colors.primary },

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
    durationRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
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
