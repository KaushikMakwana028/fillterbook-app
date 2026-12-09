import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
    KeyboardAvoidingView,
    Platform,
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
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import { addComplaint } from '../services/complaintService';
import { searchCustomersWithProducts } from '../services/amcService';
import { fetchProducts } from '../services/productService';
import { checkForNewNotifications } from '../services/pushNotificationHelper';

const ISSUE_PRESETS = [
    'Water leakage',
    'Low water flow',
    'Bad taste / odor',
    'Filter choked',
    'No power / motor issue',
    'Noise / vibration',
];

export default function ComplaintFormScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const [form, setForm] = useState({
        customer_id: 0,
        name: '',
        mobile: '',
        address: '',
        area: '',
        product_name: '',
        serial_number: '',
        issue: '',
        complain_details: '',
    });

    const [customerSearch, setCustomerSearch] = useState('');
    const [customerResults, setCustomerResults] = useState([]);
    const [customerProducts, setCustomerProducts] = useState([]);
    const [searchingCustomers, setSearchingCustomers] = useState(false);
    const [storeProducts, setStoreProducts] = useState([]);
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

        fetchProducts({ page: 1, per_page: 25 })
            .then((res) => {
                if (Array.isArray(res?.data)) setStoreProducts(res.data);
            })
            .catch(() => {
                // Quick product chips are optional
            });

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

    const selectCustomer = (cust) => {
        const products = Array.isArray(cust?.products) ? cust.products.filter(Boolean) : [];
        const uniqueProducts = [...new Set(products)];
        setCustomerProducts(uniqueProducts);
        setForm((prev) => ({
            ...prev,
            customer_id: Number(cust.id || 0),
            name: cust.name || prev.name,
            mobile: cust.mobile || prev.mobile,
            address: cust.address || prev.address,
            area: cust.address || prev.area,
            product_name: prev.product_name || uniqueProducts[0] || '',
        }));
        setCustomerSearch('');
        setCustomerResults([]);
    };

    const handleSubmit = async () => {
        if (saving) return;
        const cleanMobile = form.mobile.replace(/\D/g, '');
        if (!form.name.trim()) {
            appAlert('Validation', 'Please enter customer name.');
            return;
        }
        if (cleanMobile.length < 10) {
            appAlert('Validation', 'Please enter a valid 10-digit mobile number.');
            return;
        }
        if (!form.product_name.trim()) {
            appAlert('Validation', 'Please enter or select a product name.');
            return;
        }
        if (!form.issue.trim()) {
            appAlert('Validation', 'Please enter the complaint issue.');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                customer_id: form.customer_id || undefined,
                name: form.name.trim(),
                mobile: cleanMobile.slice(-10),
                address: form.address.trim(),
                area: (form.area || form.address).trim(),
                product_name: form.product_name.trim(),
                serial_number: form.serial_number.trim(),
                issue: form.issue.trim(),
                complain_details: form.complain_details.trim(),
            };
            const res = await addComplaint(payload);
            checkForNewNotifications({ notifyIfNew: true }).catch(() => {});
            appAlert('Complaint Added', res?.message || 'Complaint logged successfully.', [
                { text: 'OK', onPress: () => navigation.goBack() },
            ]);
        } catch (err) {
            if (err?.isStaleSession) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to log complaint.');
        } finally {
            setSaving(false);
        }
    };

    const productChips = customerProducts.length > 0
        ? customerProducts
        : storeProducts.map((p) => p.product_name || p.name).filter(Boolean).slice(0, 8);

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            {/* --- HEADER --- */}
            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                <LinearGradient
                    colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 12 }]}
                >
                    <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                        <Ionicons name="arrow-back" size={18} color={colors.white} />
                        <Text style={styles.backBtnText}>Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Log Complaint</Text>
                    <Text style={styles.headerSub}>Record a customer product issue</Text>
                </LinearGradient>
            </Animated.View>

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 24, paddingTop: 16 }}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* --- CUSTOMER SEARCH PICKER --- */}
                    <View style={styles.card}>
                        <Text style={styles.sectionTitle}>Customer Information</Text>

                        <Text style={styles.label}>Find Existing Customer (Optional)</Text>
                        <View style={styles.searchBox}>
                            <Ionicons name="search-outline" size={18} color={colors.muted} style={{ marginRight: 8 }} />
                            <TextInput
                                style={styles.searchInput}
                                placeholder="Search by customer name or mobile..."
                                placeholderTextColor="#9FB0C5"
                                value={customerSearch}
                                onChangeText={handleCustomerSearch}
                            />
                            {searchingCustomers ? (
                                <ActivityIndicator size="small" color={colors.primary} />
                            ) : customerSearch ? (
                                <TouchableOpacity onPress={() => { setCustomerSearch(''); setCustomerResults([]); }}>
                                    <Ionicons name="close-circle" size={18} color={colors.muted} />
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        {customerResults.length > 0 ? (
                            <View style={styles.dropdown}>
                                {customerResults.map((cust) => (
                                    <TouchableOpacity
                                        key={cust.id}
                                        style={styles.dropdownItem}
                                        onPress={() => selectCustomer(cust)}
                                    >
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.dropdownName}>{cust.name}</Text>
                                            <Text style={styles.dropdownSub}>
                                                {cust.mobile}{cust.address ? ` • ${cust.address}` : ''}
                                            </Text>
                                        </View>
                                        <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
                                    </TouchableOpacity>
                                ))}
                            </View>
                        ) : null}

                        <Text style={styles.label}>Customer Name *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Enter customer name"
                            placeholderTextColor="#9FB0C5"
                            value={form.name}
                            onChangeText={(t) => setForm((p) => ({ ...p, name: t, customer_id: 0 }))}
                        />

                        <Text style={styles.label}>Mobile Number *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="10-digit mobile number"
                            placeholderTextColor="#9FB0C5"
                            keyboardType="phone-pad"
                            maxLength={10}
                            value={form.mobile}
                            onChangeText={(t) => setForm((p) => ({ ...p, mobile: t.replace(/\D/g, '') }))}
                        />

                        <Text style={styles.label}>Address / Area</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Customer address or locality"
                            placeholderTextColor="#9FB0C5"
                            value={form.address}
                            onChangeText={(t) => setForm((p) => ({ ...p, address: t, area: t }))}
                        />
                    </View>

                    {/* --- PRODUCT & ISSUE --- */}
                    <View style={styles.card}>
                        <Text style={styles.sectionTitle}>Product & Issue</Text>

                        <Text style={styles.label}>Product Name *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. Aqua Guard RO"
                            placeholderTextColor="#9FB0C5"
                            value={form.product_name}
                            onChangeText={(t) => setForm((p) => ({ ...p, product_name: t }))}
                        />

                        {productChips.length > 0 ? (
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.chipsScroll}
                            >
                                {productChips.map((prod) => {
                                    const active = form.product_name === prod;
                                    return (
                                        <TouchableOpacity
                                            key={prod}
                                            style={[styles.chip, active && styles.chipActive]}
                                            onPress={() => setForm((p) => ({ ...p, product_name: prod }))}
                                        >
                                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                                {prod}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        ) : null}

                        <Text style={styles.label}>Serial / Model Number</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Optional model or serial number"
                            placeholderTextColor="#9FB0C5"
                            value={form.serial_number}
                            onChangeText={(t) => setForm((p) => ({ ...p, serial_number: t }))}
                        />

                        <Text style={styles.label}>Issue Summary *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. Water leakage"
                            placeholderTextColor="#9FB0C5"
                            value={form.issue}
                            onChangeText={(t) => setForm((p) => ({ ...p, issue: t }))}
                        />

                        <View style={styles.chipsWrap}>
                            {ISSUE_PRESETS.map((preset) => {
                                const active = form.issue === preset;
                                return (
                                    <TouchableOpacity
                                        key={preset}
                                        style={[styles.chip, active && styles.chipActive]}
                                        onPress={() => setForm((p) => ({ ...p, issue: preset }))}
                                    >
                                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                            {preset}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <Text style={styles.label}>Additional Details</Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            placeholder="Describe the problem or notes (optional)"
                            placeholderTextColor="#9FB0C5"
                            multiline
                            textAlignVertical="top"
                            value={form.complain_details}
                            onChangeText={(t) => setForm((p) => ({ ...p, complain_details: t }))}
                        />
                    </View>

                    {/* --- SUBMIT --- */}
                    <TouchableOpacity
                        activeOpacity={0.85}
                        style={styles.submitBtnWrap}
                        disabled={saving}
                        onPress={handleSubmit}
                    >
                        <LinearGradient
                            colors={[colors.primary, colors.primaryLight]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.submitBtn}
                        >
                            {saving ? (
                                <ActivityIndicator size="small" color={colors.white} />
                            ) : (
                                <>
                                    <Ionicons name="checkmark-circle-outline" size={20} color={colors.white} />
                                    <Text style={styles.submitText}>Submit Complaint</Text>
                                </>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    header: {
        paddingHorizontal: 20,
        paddingBottom: 22,
        borderBottomLeftRadius: 30,
        borderBottomRightRadius: 30,
    },
    backBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginBottom: 12,
        paddingVertical: 6,
        paddingHorizontal: 12,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
    },
    backBtnText: {
        color: colors.white,
        fontSize: 13,
        fontFamily: fonts.semiBold,
        marginLeft: 6,
    },
    headerTitle: { color: colors.white, fontSize: 24, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },

    card: {
        backgroundColor: colors.white,
        borderRadius: 18,
        marginHorizontal: 20,
        marginBottom: 14,
        padding: 18,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    sectionTitle: {
        fontSize: 16,
        fontFamily: fonts.bold,
        color: colors.text,
        marginBottom: 12,
    },
    label: {
        fontSize: 12,
        fontFamily: fonts.semiBold,
        color: colors.muted,
        marginBottom: 6,
        marginTop: 10,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.inputBg,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 44,
    },
    searchInput: {
        flex: 1,
        fontSize: 13.5,
        fontFamily: fonts.medium,
        color: colors.text,
    },
    dropdown: {
        marginTop: 6,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.white,
        overflow: 'hidden',
    },
    dropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    dropdownName: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.text },
    dropdownSub: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginTop: 1 },

    input: {
        backgroundColor: colors.inputBg,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 11,
        fontSize: 14,
        fontFamily: fonts.medium,
        color: colors.text,
    },
    textArea: {
        minHeight: 88,
        paddingTop: 12,
    },
    chipsScroll: {
        gap: 8,
        paddingTop: 10,
        paddingBottom: 2,
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 10,
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: colors.inputBg,
        borderWidth: 1,
        borderColor: colors.border,
    },
    chipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    chipText: {
        fontSize: 12,
        fontFamily: fonts.semiBold,
        color: colors.muted,
    },
    chipTextActive: {
        color: colors.white,
    },

    submitBtnWrap: {
        marginHorizontal: 20,
        marginTop: 6,
        borderRadius: 16,
        overflow: 'hidden',
    },
    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 15,
    },
    submitText: {
        color: colors.white,
        fontSize: 15,
        fontFamily: fonts.bold,
    },
});
