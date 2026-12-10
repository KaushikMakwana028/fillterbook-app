import React, { useCallback, useEffect, useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    Animated,
    ActivityIndicator,
    Linking,
    RefreshControl,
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
import { deleteAmc, fetchAmcDetails } from '../services/amcService';

const formatAmcDate = (dateStr) => {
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

const diffDays = (startStr, endStr) => {
    if (!startStr || !endStr) return 0;
    const s = new Date(startStr).getTime();
    const e = new Date(endStr).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
    return Math.floor((e - s) / 86400000);
};

export default function AmcDetailsScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const routeAmc = route?.params?.amc || null;
    const amcId = Number(route?.params?.amcId || routeAmc?.id || routeAmc?.amc_id || 0);

    const [amc, setAmc] = useState(routeAmc || {});
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadDetails = useCallback(async (isRefresh = false) => {
        if (!amcId) {
            setLoading(false);
            return;
        }
        if (isRefresh) setRefreshing(true);
        else if (!routeAmc) setLoading(true);

        try {
            const res = await fetchAmcDetails(amcId);
            if (res?.data) {
                setAmc(res.data);
            }
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to load AMC details.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [amcId, clearSession, routeAmc]);

    useFocusEffect(
        useCallback(() => {
            loadDetails(false);
        }, [loadDetails])
    );

    const getInitials = (name) => {
        const parts = String(name || 'C').trim().split(/\s+/).filter(Boolean);
        if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
        return (parts[0] || 'C').substring(0, 2).toUpperCase();
    };

    const customerName = amc?.customer_name || amc?.customer || 'Customer';
    const customerMobile = amc?.customer_mobile || amc?.phone || '-';
    const customerAddress = amc?.customer_address || '-';
    const productName = amc?.product_name || amc?.product || '-';
    const productModel = amc?.product_modal || '-';
    const startDateLabel = formatAmcDate(amc?.start_date || amc?.startDate);
    const endDateLabel = formatAmcDate(amc?.end_date || amc?.endDate);
    const amountLabel = formatRupees(amc?.amc_amount ?? amc?.value ?? 0);
    const statusLabel = amc?.status_label || (Number(amc?.status) === 1 ? 'Active' : 'Expired');
    const isActive = statusLabel.toLowerCase() === 'active';
    const statusColor = isActive ? '#059669' : '#DC2626';
    const statusBg = isActive ? '#D1FAE5' : '#FEE2E2';
    const statusDot = isActive ? '#059669' : '#EF4444';

    const totalDays = amc?.total_days ?? diffDays(amc?.start_date, amc?.end_date);
    const daysRemaining = amc?.days_left ?? Math.max(0, diffDays(new Date().toISOString().slice(0, 10), amc?.end_date));

    const handleDelete = () => {
        if (!amcId) return;
        appAlert(
            'Delete AMC Contract',
            `Are you sure you want to delete AMC Contract #${amcId}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteAmc(amcId);
                            navigation.goBack();
                        } catch (err) {
                            if (err?.isStaleSession || err?.isPlanExpired) return;
                            if (err?.status === 401) {
                                await clearSession();
                                return;
                            }
                            appAlert('Delete Failed', err?.message || 'Unable to delete AMC contract.');
                        }
                    },
                },
            ]
        );
    };

    const handleWhatsApp = () => {
        const digits = String(customerMobile).replace(/\D/g, '');
        if (!digits) {
            appAlert('No Mobile Number', 'Customer mobile number is not available for WhatsApp.');
            return;
        }
        const waNumber = digits.length === 10 ? `91${digits}` : digits;
        Linking.openURL(`https://wa.me/${waNumber}`);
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
                            <Text style={styles.backBtnText}>Back to AMC</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.headerDeleteBtn}
                            activeOpacity={0.8}
                            onPress={handleDelete}
                            accessibilityLabel="Delete AMC contract"
                        >
                            <Ionicons name="trash-outline" size={18} color="#FEE2E2" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.titleRow}>
                        <View style={styles.avatarWrap}>
                            <Text style={styles.avatarText}>{getInitials(customerName)}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.headerTitle}>AMC Contract #{amcId || '-'}</Text>
                            <Text style={styles.headerSub}>{customerName} • {productName}</Text>
                        </View>
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.actionRow}>
                        <TouchableOpacity
                            activeOpacity={0.85}
                            style={[styles.actionBtn, styles.actionBtnEdit]}
                            onPress={() => navigation.navigate('AmcForm', { mode: 'edit', amc })}
                        >
                            <View style={styles.editIconPill}>
                                <Ionicons name="create-outline" size={15} color={colors.primary} />
                            </View>
                            <Text style={styles.actionBtnEditText}>Edit Contract</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            activeOpacity={0.85}
                            style={[styles.actionBtn, styles.actionBtnWhatsapp]}
                            onPress={handleWhatsApp}
                        >
                            <View style={styles.waIconPill}>
                                <Ionicons name="logo-whatsapp" size={15} color={colors.white} />
                            </View>
                            <Text style={styles.actionBtnWaText}>WhatsApp</Text>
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
                {loading && !amc?.customer_name && !amc?.customer ? (
                    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : (
                    <>
                        {/* --- UNIFIED CONTRACT OVERVIEW CARD --- */}
                        <Animated.View style={[styles.overviewCard, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={[styles.overviewRow, styles.overviewRowDivider]}>
                                <View style={[styles.overviewTile, styles.overviewTileBorder]}>
                                    <View style={[styles.overviewIconWrap, { backgroundColor: '#E0F2FE' }]}>
                                        <Ionicons name="wallet-outline" size={18} color="#0284C7" />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.overviewLabel}>Contract Amount</Text>
                                        <Text style={styles.overviewValue} numberOfLines={1}>{amountLabel}</Text>
                                    </View>
                                </View>
                                <View style={styles.overviewTile}>
                                    <View style={[styles.overviewIconWrap, { backgroundColor: statusBg }]}>
                                        <Ionicons name="shield-checkmark-outline" size={18} color={statusColor} />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.overviewLabel}>Contract Status</Text>
                                        <View style={[styles.badgeGreen, { backgroundColor: statusBg, alignSelf: 'flex-start' }]}>
                                            <View style={[styles.badgeDotGreen, { backgroundColor: statusDot }]} />
                                            <Text style={[styles.badgeTextGreen, { color: statusColor }]}>{statusLabel}</Text>
                                        </View>
                                    </View>
                                </View>
                            </View>

                            <View style={styles.overviewRow}>
                                <View style={[styles.overviewTile, styles.overviewTileBorder]}>
                                    <View style={[styles.overviewIconWrap, { backgroundColor: '#FEF3C7' }]}>
                                        <Ionicons name="calendar-outline" size={18} color="#D97706" />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.overviewLabel}>Total Duration</Text>
                                        <Text style={styles.overviewValue}>{totalDays} Days</Text>
                                    </View>
                                </View>
                                <View style={styles.overviewTile}>
                                    <View style={[styles.overviewIconWrap, { backgroundColor: '#EFF6FF' }]}>
                                        <Ionicons name="hourglass-outline" size={18} color="#2563EB" />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.overviewLabel}>Days Remaining</Text>
                                        <Text style={styles.overviewValue}>{daysRemaining} Days</Text>
                                    </View>
                                </View>
                            </View>
                        </Animated.View>

                        {/* --- CUSTOMER INFORMATION --- */}
                        <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={styles.cardHeader}>
                                <View style={[styles.iconWrap, { backgroundColor: '#E0F2FE' }]}>
                                    <Ionicons name="person-outline" size={16} color="#0284C7" />
                                </View>
                                <Text style={styles.cardTitle}>Customer Information</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Customer Name</Text>
                                <Text style={styles.listValue}>{customerName}</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Mobile Number</Text>
                                <Text style={styles.listValue}>{customerMobile}</Text>
                            </View>
                            <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                                <Text style={styles.listLabel}>Address</Text>
                                <Text style={styles.listValue}>{customerAddress}</Text>
                            </View>
                        </Animated.View>

                        {/* --- CONTRACT & PRODUCT DETAILS --- */}
                        <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                            <View style={styles.cardHeader}>
                                <View style={[styles.iconWrap, { backgroundColor: '#E0F2FE' }]}>
                                    <Ionicons name="document-text-outline" size={16} color="#0284C7" />
                                </View>
                                <Text style={styles.cardTitle}>Contract & Product Details</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Product Name</Text>
                                <Text style={styles.listValue}>{productName}</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Model</Text>
                                <Text style={styles.listValue}>{productModel}</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Start Date</Text>
                                <Text style={styles.listValue}>{startDateLabel}</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>End Date</Text>
                                <Text style={styles.listValue}>{endDateLabel}</Text>
                            </View>
                            <View style={styles.listRow}>
                                <Text style={styles.listLabel}>Total Amount</Text>
                                <Text style={[styles.listValue, { color: '#3B82F6' }]}>{amountLabel}</Text>
                            </View>
                            <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                                <Text style={styles.listLabel}>Special Notes</Text>
                                <Text style={styles.listValue}>{amc?.special_notes || '-'}</Text>
                            </View>
                        </Animated.View>
                    </>
                )}
            </ScrollView>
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
        width: 48, height: 48, borderRadius: 24,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center', justifyContent: 'center', marginRight: 14,
    },
    avatarText: { color: colors.white, fontSize: 18, fontFamily: fonts.bold },
    headerTitle: { color: colors.white, fontSize: 22, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },

    // Action Buttons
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
    actionBtnWhatsapp: { backgroundColor: '#16A34A' },
    editIconPill: {
        width: 24,
        height: 24,
        borderRadius: 8,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    waIconPill: {
        width: 24,
        height: 24,
        borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionBtnEditText: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.primaryDark },
    actionBtnWaText: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.white },

    // Unified 2x2 Contract Overview Card
    overviewCard: {
        backgroundColor: colors.white,
        borderRadius: 20,
        marginHorizontal: 20,
        marginTop: 18,
        marginBottom: 16,
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: '#E6EEF8',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        elevation: 3,
    },
    overviewRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    overviewRowDivider: {
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    overviewTile: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 6,
        gap: 10,
    },
    overviewTileBorder: {
        borderRightWidth: 1,
        borderRightColor: '#F1F5F9',
    },
    overviewIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    overviewLabel: {
        fontSize: 11,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginBottom: 3,
    },
    overviewValue: {
        fontSize: 14.5,
        fontFamily: fonts.extraBold,
        color: colors.text,
    },

    // Detail Cards
    card: {
        backgroundColor: colors.white, borderRadius: 16,
        marginHorizontal: 20, marginBottom: 16, padding: 20,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    iconWrap: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
    cardTitle: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },

    listRow: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.03)',
    },
    listLabel: { fontSize: 13, fontFamily: fonts.medium, color: colors.muted },
    listValue: { fontSize: 13, fontFamily: fonts.semiBold, color: colors.text, maxWidth: '60%', textAlign: 'right' },

    // Badges
    badgeGreen: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#D1FAE5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    badgeDotGreen: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#059669', marginRight: 6 },
    badgeTextGreen: { fontSize: 11, fontFamily: fonts.bold, color: '#059669' },
});