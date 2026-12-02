import React, { useEffect, useRef } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    Animated,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

export default function AmcDetailsScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();

    // Fallback data if route.params is empty
    const amc = route?.params?.amc || {
        customer: 'Customer 2',
        product: 'Test',
        startDate: '30 Sep 2026',
        endDate: '30 Sep 2027',
        value: '₹0.00',
        status: 'Active',
    };

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const getInitials = (name) => {
        const parts = name.trim().split(' ');
        if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
        return name.substring(0, 2).toUpperCase();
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
                            <Text style={styles.avatarText}>{getInitials(amc.customer)}</Text>
                        </View>
                        <View>
                            <Text style={styles.headerTitle}>AMC Contract #2</Text>
                            <Text style={styles.headerSub}>{amc.customer} • {amc.product}</Text>
                        </View>
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.actionRow}>
                        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnEdit]}>
                            <Ionicons name="pencil-outline" size={14} color="#3B82F6" />
                            <Text style={[styles.actionBtnText, { color: '#3B82F6' }]}>Edit Contract</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnDelete]}>
                            <Ionicons name="trash-outline" size={14} color="#EF4444" />
                            <Text style={[styles.actionBtnText, { color: '#EF4444' }]}>Delete</Text>
                        </TouchableOpacity>
                    </View>
                </LinearGradient>
            </Animated.View>

            <ScrollView
                contentContainerStyle={{ paddingBottom: 40 }}
                showsVerticalScrollIndicator={false}
            >
                {/* --- SUMMARY CARDS (Horizontal) --- */}
                <Animated.View style={[styles.summaryWrapper, { opacity: fadeAnim }]}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
                        <View style={styles.summaryCard}>
                            <View style={[styles.summaryIconWrap, { backgroundColor: '#E0F2FE' }]}>
                                <Ionicons name="wallet-outline" size={20} color="#0284C7" />
                            </View>
                            <View>
                                <Text style={styles.summaryLabel}>Contract Amount</Text>
                                <Text style={styles.summaryValue}>{amc.value}</Text>
                            </View>
                        </View>
                        <View style={styles.summaryCard}>
                            <View style={[styles.summaryIconWrap, { backgroundColor: '#D1FAE5' }]}>
                                <Ionicons name="shield-checkmark-outline" size={20} color="#059669" />
                            </View>
                            <View>
                                <Text style={styles.summaryLabel}>Contract Status</Text>
                                <View style={styles.badgeGreen}>
                                    <View style={styles.badgeDotGreen} />
                                    <Text style={styles.badgeTextGreen}>{amc.status}</Text>
                                </View>
                            </View>
                        </View>
                        <View style={styles.summaryCard}>
                            <View style={[styles.summaryIconWrap, { backgroundColor: '#FEF3C7' }]}>
                                <Ionicons name="calendar-outline" size={20} color="#D97706" />
                            </View>
                            <View>
                                <Text style={styles.summaryLabel}>Total Duration</Text>
                                <Text style={styles.summaryValue}>365 Days</Text>
                            </View>
                        </View>
                        <View style={styles.summaryCard}>
                            <View style={[styles.summaryIconWrap, { backgroundColor: '#E0F2FE' }]}>
                                <Ionicons name="hourglass-outline" size={20} color="#0284C7" />
                            </View>
                            <View>
                                <Text style={styles.summaryLabel}>Days Remaining</Text>
                                <Text style={styles.summaryValue}>303 Days</Text>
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
                        <Text style={styles.listValue}>{amc.customer}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Mobile Number</Text>
                        <Text style={styles.listValue}>-</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Address</Text>
                        <Text style={styles.listValue}>-</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Area</Text>
                        <Text style={styles.listValue}>-</Text>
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
                        <Text style={styles.listValue}>{amc.product}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Model</Text>
                        <Text style={styles.listValue}>500</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Serial Number</Text>
                        <Text style={styles.listValue}>-</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Start Date</Text>
                        <Text style={styles.listValue}>{amc.startDate}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>End Date</Text>
                        <Text style={styles.listValue}>{amc.endDate}</Text>
                    </View>
                    <View style={[styles.listRow, { borderBottomWidth: 0 }]}>
                        <Text style={styles.listLabel}>Total Amount</Text>
                        <Text style={[styles.listValue, { color: '#3B82F6' }]}>{amc.value}</Text>
                    </View>
                </Animated.View>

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