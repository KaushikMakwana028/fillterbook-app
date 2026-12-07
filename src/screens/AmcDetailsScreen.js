import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    View,
    Text,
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

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;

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
            if (err?.isStaleSession) return;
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
                            if (err?.isStaleSession) return;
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
                    <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                        <Ionicons name="arrow-back" size={20} color={colors.white} />
                        <Text style={styles.backBtnText}>Back to AMC</Text>
                    </TouchableOpacity>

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
                            style={[styles.actionBtn, styles.actionBtnEdit]}
                            onPress={() => navigation.navigate('AmcForm', { mode: 'edit', amc })}
                        >
                            <Ionicons name="pencil-outline" size={14} color="#3B82F6" />
                            <Text style={[styles.actionBtnText, { color: '#3B82F6' }]}>Edit Contract</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnDelete]} onPress={handleDelete}>
                            <Ionicons name="trash-outline" size={14} color="#EF4444" />
                            <Text style={[styles.actionBtnText, { color: '#EF4444' }]}>Delete</Text>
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
                        {/* --- SUMMARY CARDS (Horizontal) --- */}
                        <Animated.View style={[styles.summaryWrapper, { opacity: fadeAnim }]}>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
                                <View style={styles.summaryCard}>
                                    <View style={[styles.summaryIconWrap, { backgroundColor: '#E0F2FE' }]}>
                                        <Ionicons name="wallet-outline" size={20} color="#0284C7" />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.summaryLabel}>Contract Amount</Text>
                                        <Text style={styles.summaryValue}>{amountLabel}</Text>
                                    </View>
                                </View>
                                <View style={styles.summaryCard}>
                                    <View style={[styles.summaryIconWrap, { backgroundColor: statusBg }]}>
                                        <Ionicons name="shield-checkmark-outline" size={20} color={statusColor} />
                                    </View>
                                    <View>
                                        <Text style={styles.summaryLabel}>Contract Status</Text>
                                        <View style={[styles.badgeGreen, { backgroundColor: statusBg }]}>
                                            <View style={[styles.badgeDotGreen, { backgroundColor: statusDot }]} />
                                            <Text style={[styles.badgeTextGreen, { color: statusColor }]}>{statusLabel}</Text>
                                        </View>
                                    </View>
                                </View>
                                <View style={styles.summaryCard}>
                                    <View style={[styles.summaryIconWrap, { backgroundColor: '#FEF3C7' }]}>
                                        <Ionicons name="calendar-outline" size={20} color="#D97706" />
                                    </View>
                                    <View>
                                        <Text style={styles.summaryLabel}>Total Duration</Text>
                                        <Text style={styles.summaryValue}>{totalDays} Days</Text>
                                    </View>
                                </View>
                                <View style={styles.summaryCard}>
                                    <View style={[styles.summaryIconWrap, { backgroundColor: '#E0F2FE' }]}>
                                        <Ionicons name="hourglass-outline" size={20} color="#0284C7" />
                                    </View>
                                    <View>
                                        <Text style={styles.summaryLabel}>Days Remaining</Text>
                                        <Text style={styles.summaryValue}>{daysRemaining} Days</Text>
                                    </View>
                                </View>
                            </ScrollView>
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
    backBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginBottom: 16,
        paddingVertical: 6,
        paddingHorizontal: 12,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
    },
    backBtnText: { color: colors.white, fontSize: 13, fontFamily: fonts.semiBold, marginLeft: 6 },
    titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
    avatarWrap: {
        width: 48, height: 48, borderRadius: 24,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center', justifyContent: 'center', marginRight: 14,
    },
    avatarText: { color: colors.white, fontSize: 18, fontFamily: fonts.bold },
    headerTitle: { color: colors.white, fontSize: 22, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },

    // Action Buttons
    actionRow: { flexDirection: 'row', gap: 8 },
    actionBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, flex: 1,
    },
    actionBtnEdit: { backgroundColor: colors.white },
    actionBtnDelete: { backgroundColor: '#FEF2F2' },
    actionBtnText: { fontSize: 12, fontFamily: fonts.bold, marginLeft: 4 },

    // Summary Horizontal Scroll
    summaryWrapper: { marginTop: 20, marginBottom: 16 },
    summaryCard: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: colors.white, padding: 16, borderRadius: 16,
        width: 200,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
    },
    summaryIconWrap: {
        width: 36, height: 36, borderRadius: 10,
        alignItems: 'center', justifyContent: 'center', marginRight: 12,
    },
    summaryLabel: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted, marginBottom: 4 },
    summaryValue: { fontSize: 15, fontFamily: fonts.extraBold, color: colors.text },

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