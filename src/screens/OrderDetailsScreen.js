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

const SCHEDULED_SERVICES = [
    { id: '1', name: 'Service #1', date: '27 Oct 2026', status: 'Pending' },
    { id: '2', name: 'Service #2', date: '27 Jan 2027', status: 'Pending' },
    { id: '3', name: 'Service #3', date: '27 Apr 2027', status: 'Pending' },
    { id: '4', name: 'Service #4', date: '27 Jul 2027', status: 'Pending' },
];

export default function OrderDetailsScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();

    // Fallback data if route.params is empty
    const order = route?.params?.order || {
        id: 'ORD-00011',
        customer: 'Dinesh giri',
        phone: '9730909972',
        product: 'Merlin',
        date: '27 Oct 2026',
        price: '₹0.00',
        payment: 'Cash',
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
                        <Text style={styles.backBtnText}>Back to Orders</Text>
                    </TouchableOpacity>

                    <View style={styles.titleRow}>
                        <View style={styles.avatarWrap}>
                            <Text style={styles.avatarText}>{getInitials(order.customer)}</Text>
                        </View>
                        <View>
                            <Text style={styles.headerTitle}>{order.id}</Text>
                            <Text style={styles.headerSub}>Order for {order.product} • {order.customer}</Text>
                        </View>
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.actionRow}>
                        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnEdit]}>
                            <Ionicons name="pencil-outline" size={14} color="#3B82F6" />
                            <Text style={[styles.actionBtnText, { color: '#3B82F6' }]}>Edit Order</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnWhatsapp]}>
                            <Ionicons name="logo-whatsapp" size={14} color="#10B981" />
                            <Text style={[styles.actionBtnText, { color: '#10B981' }]}>WhatsApp</Text>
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
                                <Text style={styles.summaryLabel}>Total Price</Text>
                                <Text style={styles.summaryValue}>{order.price}</Text>
                            </View>
                        </View>
                        <View style={styles.summaryCard}>
                            <View style={[styles.summaryIconWrap, { backgroundColor: '#D1FAE5' }]}>
                                <Ionicons name="checkmark-circle-outline" size={20} color="#059669" />
                            </View>
                            <View>
                                <Text style={styles.summaryLabel}>Services Done</Text>
                                <Text style={styles.summaryValue}>0 / 4</Text>
                            </View>
                        </View>
                        <View style={styles.summaryCard}>
                            <View style={[styles.summaryIconWrap, { backgroundColor: '#FEF3C7' }]}>
                                <Ionicons name="time-outline" size={20} color="#D97706" />
                            </View>
                            <View>
                                <Text style={styles.summaryLabel}>Pending Services</Text>
                                <Text style={styles.summaryValue}>4</Text>
                            </View>
                        </View>
                    </ScrollView>
                </Animated.View>

                {/* --- INFO CARDS --- */}
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeader}>
                        <View style={[styles.iconWrap, { backgroundColor: '#E0F2FE' }]}>
                            <Ionicons name="person-outline" size={16} color="#0284C7" />
                        </View>
                        <Text style={styles.cardTitle}>Customer Information</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Customer Name</Text>
                        <Text style={styles.listValue}>{order.customer}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Mobile Number</Text>
                        <Text style={[styles.listValue, { color: '#3B82F6' }]}>{order.phone}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Address</Text>
                        <Text style={styles.listValue}>Xyx</Text>
                    </View>
                </Animated.View>

                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeader}>
                        <View style={[styles.iconWrap, { backgroundColor: '#E0F2FE' }]}>
                            <Ionicons name="cube-outline" size={16} color="#0284C7" />
                        </View>
                        <Text style={styles.cardTitle}>Product Information</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Product Name</Text>
                        <Text style={styles.listValue}>{order.product}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Model</Text>
                        <Text style={styles.listValue}>-</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Sell Price</Text>
                        <Text style={[styles.listValue, { color: '#3B82F6' }]}>{order.price}</Text>
                    </View>
                </Animated.View>

                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeader}>
                        <View style={[styles.iconWrap, { backgroundColor: '#E0F2FE' }]}>
                            <Ionicons name="card-outline" size={16} color="#0284C7" />
                        </View>
                        <Text style={styles.cardTitle}>Payment Information</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Purchase Date</Text>
                        <Text style={styles.listValue}>{order.date}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Payment Mode</Text>
                        <View style={styles.badgeGreen}>
                            <View style={styles.badgeDotGreen} />
                            <Text style={styles.badgeTextGreen}>Full Payment ({order.payment})</Text>
                        </View>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Status</Text>
                        <View style={styles.badgeGreen}>
                            <View style={styles.badgeDotGreen} />
                            <Text style={styles.badgeTextGreen}>Paid</Text>
                        </View>
                    </View>
                </Animated.View>

                {/* --- SERVICE SCHEDULE --- */}
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.scheduleHeaderRow}>
                        <View style={styles.cardHeader}>
                            <Ionicons name="construct-outline" size={16} color="#0284C7" />
                            <Text style={[styles.cardTitle, { marginLeft: 8 }]}>Service Schedule</Text>
                        </View>
                        <View style={styles.badgeBlue}>
                            <Text style={styles.badgeTextBlue}>4 Scheduled Services</Text>
                        </View>
                    </View>

                    {/* Progress Bar */}
                    <View style={styles.progressContainer}>
                        <Text style={styles.progressTextLabel}>Overall Completion</Text>
                        <Text style={styles.progressTextValue}>0 of 4 (0%)</Text>
                        <View style={styles.progressBarBg}>
                            <View style={[styles.progressBarFill, { width: '0%' }]} />
                        </View>
                    </View>

                    {/* Schedule List */}
                    {SCHEDULED_SERVICES.map((service) => (
                        <View key={service.id} style={styles.serviceItem}>
                            <View style={styles.serviceHeader}>
                                <Text style={styles.serviceName}>{service.name}</Text>
                                <View style={styles.badgeOrange}>
                                    <View style={styles.badgeDotOrange} />
                                    <Text style={styles.badgeTextOrange}>{service.status}</Text>
                                </View>
                            </View>

                            <View style={styles.serviceFooter}>
                                <View style={styles.dateWrap}>
                                    <Ionicons name="calendar-outline" size={14} color={colors.muted} />
                                    <Text style={styles.dateText}>{service.date}</Text>
                                </View>
                                <TouchableOpacity style={styles.markDoneBtn}>
                                    <Ionicons name="checkmark" size={14} color={colors.white} />
                                    <Text style={styles.markDoneText}>Mark Done</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ))}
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
    actionBtnWhatsapp: { backgroundColor: '#ECFDF5' },
    actionBtnDelete: { backgroundColor: '#FEF2F2' },
    actionBtnText: { fontSize: 12, fontFamily: fonts.bold, marginLeft: 4 },

    // Summary Horizontal Scroll
    summaryWrapper: { marginTop: 20, marginBottom: 16 },
    summaryCard: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: colors.white, padding: 16, borderRadius: 16,
        width: 180,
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

    // Badges (Green/Blue/Orange)
    badgeGreen: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#D1FAE5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    badgeDotGreen: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#059669', marginRight: 6 },
    badgeTextGreen: { fontSize: 11, fontFamily: fonts.bold, color: '#059669' },

    badgeBlue: { backgroundColor: '#E0F2FE', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    badgeTextBlue: { fontSize: 11, fontFamily: fonts.bold, color: '#0284C7' },

    badgeOrange: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    badgeDotOrange: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D97706', marginRight: 6 },
    badgeTextOrange: { fontSize: 11, fontFamily: fonts.bold, color: '#D97706' },

    // Service Schedule Specific
    scheduleHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    progressContainer: { marginBottom: 20 },
    progressTextLabel: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginBottom: 4 },
    progressTextValue: { alignSelf: 'flex-end', fontSize: 12, fontFamily: fonts.bold, color: colors.text, marginTop: -18 },
    progressBarBg: { height: 6, backgroundColor: colors.background, borderRadius: 3, marginTop: 8, overflow: 'hidden' },
    progressBarFill: { height: '100%', backgroundColor: '#3B82F6', borderRadius: 3 },

    serviceItem: {
        borderWidth: 1, borderColor: colors.border, borderRadius: 12,
        padding: 12, marginBottom: 10,
    },
    serviceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    serviceName: { fontSize: 14, fontFamily: fonts.bold, color: colors.text },
    serviceFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    dateWrap: { flexDirection: 'row', alignItems: 'center' },
    dateText: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginLeft: 6 },
    markDoneBtn: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#3B82F6',
        paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8,
    },
    markDoneText: { fontSize: 11, fontFamily: fonts.bold, color: colors.white, marginLeft: 4 },
});