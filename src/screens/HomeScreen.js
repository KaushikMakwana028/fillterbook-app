import React, { useEffect, useRef, useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    StyleSheet,
    Animated,
    TouchableOpacity,
    Dimensions
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

const { width } = Dimensions.get('window');
const CARD_MARGIN = 10;
// Calculate card width for 2 columns
const CARD_WIDTH = (width - 40 - CARD_MARGIN) / 2;

// Fixed height for the chart bars area
const CHART_HEIGHT = 160;

// ---- Dummy Data ----
const USER_NAME = 'Sahil';

const STATS = [
    { id: '1', label: 'Total customers', value: '7', sub: 'added this month', icon: 'people-outline', color: '#3B82F6' },
    { id: '2', label: 'Total complaints', value: '0', sub: '0 open • 0 resolved', icon: 'warning-outline', color: '#F59E0B' },
    { id: '3', label: 'Total orders', value: '11', sub: 'placed this month', icon: 'cart-outline', color: '#10B981' },
    { id: '4', label: 'AMC contracts', value: '2', sub: '2 active • 0 renewals due', icon: 'shield-checkmark-outline', color: '#8B5CF6' },
];

const CHART_DATA = [
    { month: 'Jul', revenue: 30, orders: 2 },
    { month: 'Aug', revenue: 50, orders: 3 },
    { month: 'Sep', revenue: 100, orders: 5 },
    { month: 'Oct', revenue: 20, orders: 1 },
    { month: 'Nov', revenue: 25, orders: 2 },
    { month: 'Dec', revenue: 40, orders: 3 },
];

const RECENT_COMPLAINTS = [
    { id: '#1', customer: 'Test', phone: '8128977777', product: 'Aqua guard01', issue: 'Water leakage', status: 'In Progress', statusColor: '#F59E0B' },
];

const QUICK_ACTIONS = [
    { id: '1', label: 'Add customer', icon: 'person-add-outline' },
    { id: '2', label: 'New order', icon: 'cart-outline' },
    { id: '3', label: 'Log complaint', icon: 'warning-outline' },
    { id: '4', label: 'Schedule service', icon: 'calendar-outline' },
];

export default function HomeScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const [selectedBar, setSelectedBar] = useState(2); // Default to the highest bar (Sep)

    // Animation values
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;
    const staggerAnims = useRef(Array.from({ length: 10 }, () => new Animated.Value(0))).current;

    // Chart bar animations
    const barAnims = useRef(CHART_DATA.map(() => new Animated.Value(0))).current;

    useEffect(() => {
        // 1. Initial fade and slide
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();

        // 2. Stagger the cards
        Animated.stagger(
            60,
            staggerAnims.map((anim) =>
                Animated.spring(anim, { toValue: 1, friction: 7, tension: 50, useNativeDriver: true })
            )
        ).start();

        // 3. Animate the chart bars growing up (must be native driver: false for height)
        Animated.stagger(
            100,
            barAnims.map((anim) =>
                Animated.spring(anim, { toValue: 1, friction: 6, tension: 40, useNativeDriver: false })
            )
        ).start();
    }, []);

    // Helper for staggered cards
    const getStaggerStyle = (index) => ({
        opacity: staggerAnims[index],
        transform: [
            {
                translateY: staggerAnims[index].interpolate({
                    inputRange: [0, 1],
                    outputRange: [20, 0],
                }),
            },
        ],
    });

    return (
        <View style={styles.container}>
            <StatusBar style="light" />
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 40 }}
            >
                {/* --- HEADER --- */}
                <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                    <LinearGradient
                        colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.banner, { paddingTop: insets.top + 20 }]}
                    >
                        <View style={styles.headerRow}>
                            <View>
                                <Text style={styles.hello}>Good afternoon, {USER_NAME}</Text>
                                <Text style={styles.helloSub}>0 service jobs today, 30 pending services</Text>
                            </View>
                            <TouchableOpacity
                                style={styles.headerIconBtn}
                                onPress={() => navigation.navigate('Notifications')}
                            >
                                <Ionicons name="notifications-outline" size={22} color={colors.white} />
                                {/* Optional: add a small red badge indicator if there are unread notifications */}
                                <View style={styles.notificationBadge} />
                            </TouchableOpacity>
                        </View>
                    </LinearGradient>
                </Animated.View>

                {/* --- STATS 2x2 GRID --- */}
                <View style={styles.statsGrid}>
                    {STATS.map((s, i) => (
                        <Animated.View key={s.id} style={[styles.statCard, getStaggerStyle(i)]}>
                            <View style={styles.statHeader}>
                                <View style={[styles.statIconWrap, { backgroundColor: s.color + '15' }]}>
                                    <Ionicons name={s.icon} size={18} color={s.color} />
                                </View>
                                <Text style={styles.statLabel} numberOfLines={1}>{s.label}</Text>
                            </View>
                            <Text style={styles.statValue}>{s.value}</Text>
                            <Text style={styles.statSub} numberOfLines={1}>{s.sub}</Text>
                        </Animated.View>
                    ))}
                </View>

                {/* --- ORDERS & REVENUE CHART --- */}
                <Animated.View style={[styles.card, getStaggerStyle(4)]}>
                    <View style={styles.cardHeader}>
                        <View>
                            <Text style={styles.cardTitle}>Orders & revenue</Text>
                            <Text style={styles.cardSub}>Tap a bar to view details</Text>
                        </View>
                    </View>

                    <View style={styles.chartArea}>
                        {/* Y-Axis Labels */}
                        <View style={styles.chartYAxis}>
                            <Text style={styles.chartAxisText}>₹20k</Text>
                            <Text style={styles.chartAxisText}>₹13k</Text>
                            <Text style={styles.chartAxisText}>₹7k</Text>
                            <Text style={styles.chartAxisText}>₹0</Text>
                        </View>

                        {/* Animated Bars */}
                        <View style={styles.chartBars}>
                            {CHART_DATA.map((data, i) => {
                                const isSelected = selectedBar === i;
                                // Calculate pixel height based on max revenue (100)
                                const targetHeight = (data.revenue / 100) * CHART_HEIGHT;

                                return (
                                    <TouchableOpacity
                                        key={i}
                                        style={styles.barWrap}
                                        activeOpacity={0.8}
                                        onPress={() => setSelectedBar(i)}
                                    >
                                        <Animated.View
                                            style={[
                                                styles.bar,
                                                {
                                                    height: barAnims[i].interpolate({
                                                        inputRange: [0, 1],
                                                        outputRange: [0, targetHeight] // Animating pixel height
                                                    }),
                                                    backgroundColor: isSelected ? colors.primary : '#DBEAFE'
                                                }
                                            ]}
                                        />
                                        <Text style={[styles.barLabel, isSelected && styles.barLabelActive]}>
                                            {data.month}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    {/* Interactive Info Box (Updates based on selected bar) */}
                    <View style={styles.chartInfoBox}>
                        <View style={styles.chartInfoItem}>
                            <Text style={styles.chartInfoLabel}>Revenue</Text>
                            <Text style={styles.chartInfoValue}>₹{(CHART_DATA[selectedBar].revenue * 1000).toLocaleString()}</Text>
                        </View>
                        <View style={styles.chartInfoDivider} />
                        <View style={styles.chartInfoItem}>
                            <Text style={styles.chartInfoLabel}>Orders</Text>
                            <Text style={styles.chartInfoValue}>{CHART_DATA[selectedBar].orders}</Text>
                        </View>
                        <View style={styles.chartInfoDivider} />
                        <View style={styles.chartInfoItem}>
                            <Text style={styles.chartInfoLabel}>Month</Text>
                            <Text style={styles.chartInfoValue}>{CHART_DATA[selectedBar].month} 2026</Text>
                        </View>
                    </View>
                </Animated.View>

                {/* --- COMPLAINTS & QUICK ACTIONS ROW --- */}
                <View style={styles.splitRow}>
                    {/* Complaints Donut */}
                    <Animated.View style={[styles.card, styles.halfCard, getStaggerStyle(5)]}>
                        <View style={styles.cardHeader}>
                            <Text style={styles.cardTitle}>Complaints</Text>
                            <Ionicons name="arrow-up-outline" size={16} color={colors.muted} style={{ transform: [{ rotate: '45deg' }] }} />
                        </View>
                        <View style={styles.donutWrap}>
                            <View style={styles.donut}>
                                <Text style={styles.donutValue}>1</Text>
                                <Text style={styles.donutLabel}>total</Text>
                            </View>
                        </View>
                        <View style={styles.legendRow}>
                            <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
                            <Text style={styles.legendText}>Open</Text>
                            <Text style={styles.legendValue}>0</Text>
                        </View>
                        <View style={styles.legendRow}>
                            <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
                            <Text style={styles.legendText}>In progress</Text>
                            <Text style={styles.legendValue}>1</Text>
                        </View>
                    </Animated.View>

                    {/* Quick Actions Grid */}
                    <Animated.View style={[styles.card, styles.halfCard, getStaggerStyle(6)]}>
                        <View style={styles.cardHeader}>
                            <Text style={styles.cardTitle}>Quick actions</Text>
                        </View>
                        <View style={styles.actionGrid}>
                            {QUICK_ACTIONS.map((act) => (
                                <TouchableOpacity key={act.id} style={styles.actionBtn}>
                                    <Ionicons name={act.icon} size={18} color={colors.primary} />
                                    <Text style={styles.actionText} numberOfLines={1}>{act.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </Animated.View>
                </View>

                {/* --- RECENT COMPLAINTS --- */}
                <Animated.View style={[styles.card, getStaggerStyle(7)]}>
                    <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle}>Recent complaints</Text>
                        <TouchableOpacity><Text style={styles.linkText}>View all</Text></TouchableOpacity>
                    </View>
                    {RECENT_COMPLAINTS.map((item, i) => (
                        <View key={i} style={styles.complaintRow}>
                            <View style={styles.complaintInfo}>
                                <Text style={styles.complaintId}>{item.id} <Text style={styles.complaintCustomer}>{item.customer}</Text></Text>
                                <Text style={styles.complaintSub}>{item.phone}</Text>
                            </View>
                            <View style={styles.complaintDetails}>
                                <Text style={styles.complaintProduct}>{item.product}</Text>
                                <Text style={styles.complaintSub}>{item.issue}</Text>
                            </View>
                            <View style={[styles.statusBadge, { backgroundColor: item.statusColor + '20' }]}>
                                <Text style={[styles.statusText, { color: item.statusColor }]}>{item.status}</Text>
                            </View>
                        </View>
                    ))}
                </Animated.View>

                {/* --- AMC HEALTH --- */}
                <Animated.View style={[styles.card, getStaggerStyle(8)]}>
                    <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle}>AMC health</Text>
                    </View>
                    <Text style={styles.healthValue}>100% <Text style={styles.healthLabel}>active contract rate</Text></Text>
                    <View style={styles.progressBarBg}>
                        <View style={[styles.progressBarFill, { width: '100%' }]} />
                    </View>
                    <View style={styles.healthRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <View style={[styles.legendDot, { backgroundColor: '#10B981', marginRight: 8 }]} />
                            <Text style={styles.legendText}>Active contracts</Text>
                        </View>
                        <Text style={styles.healthValueSmall}>2</Text>
                    </View>
                </Animated.View>

            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header
    banner: {
        paddingHorizontal: 20,
        paddingBottom: 50,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    hello: { color: colors.white, fontSize: 22, fontFamily: fonts.extraBold },
    helloSub: { color: 'rgba(255,255,255,0.8)', marginTop: 6, fontSize: 13, fontFamily: fonts.medium },
    headerIconBtn: {
        width: 44, height: 44, borderRadius: 22,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center', justifyContent: 'center',
    },

    // Stats Grid (2x2)
    statsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: 15,
        marginTop: -36,
        justifyContent: 'space-between',
    },
    statCard: {
        width: CARD_WIDTH,
        backgroundColor: colors.white,
        borderRadius: 16,
        padding: 14,
        marginHorizontal: CARD_MARGIN / 2,
        marginBottom: 10,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        elevation: 3,
    },
    statHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    statIconWrap: { padding: 6, borderRadius: 8, marginRight: 8 },
    statLabel: { fontSize: 11, fontFamily: fonts.semiBold, color: colors.muted, flex: 1 },
    statValue: { fontSize: 24, fontFamily: fonts.extraBold, color: colors.text },
    statSub: { fontSize: 10, fontFamily: fonts.medium, color: colors.muted, marginTop: 4 },

    // Generic Card
    card: {
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 16,
        marginHorizontal: 20,
        marginTop: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
    cardTitle: { fontSize: 16, fontFamily: fonts.bold, color: colors.text },
    cardSub: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted, marginTop: 2 },
    linkText: { fontSize: 12, fontFamily: fonts.bold, color: colors.primary },

    // Chart Area (Fully Fixed)
    chartArea: {
        flexDirection: 'row',
        height: CHART_HEIGHT + 40, // Fixed container height
        marginTop: 10,
        marginBottom: 10,
    },
    chartYAxis: {
        justifyContent: 'space-between',
        paddingRight: 10,
        paddingBottom: 25, // Offset for bottom labels
    },
    chartAxisText: { fontSize: 10, fontFamily: fonts.medium, color: colors.muted },
    chartBars: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        paddingBottom: 25, // Leave room for month labels
    },
    barWrap: {
        alignItems: 'center',
        flex: 1,
        height: '100%',
        justifyContent: 'flex-end'
    },
    bar: {
        width: 24, // Explicit width prevents collapse
        borderTopLeftRadius: 6,
        borderTopRightRadius: 6,
    },
    barLabel: {
        fontSize: 11,
        fontFamily: fonts.medium,
        color: colors.muted,
        position: 'absolute',
        bottom: 0, // Anchored to the bottom of barWrap
    },
    barLabelActive: {
        fontFamily: fonts.bold,
        color: colors.primary,
    },

    // Chart Info Box
    chartInfoBox: {
        flexDirection: 'row',
        backgroundColor: colors.background,
        borderRadius: 12,
        padding: 12,
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    chartInfoItem: { flex: 1, alignItems: 'center' },
    chartInfoLabel: { fontSize: 10, fontFamily: fonts.medium, color: colors.muted, marginBottom: 4 },
    chartInfoValue: { fontSize: 13, fontFamily: fonts.extraBold, color: colors.text },
    chartInfoDivider: { width: 1, height: '70%', backgroundColor: colors.border },

    // Split Row (Complaints & Quick Actions)
    splitRow: { flexDirection: 'row', marginHorizontal: 20, marginTop: 16, gap: 12 },
    halfCard: { flex: 1, marginHorizontal: 0, marginTop: 0, padding: 14 },

    // Complaints Donut
    donutWrap: { alignItems: 'center', marginVertical: 10 },
    donut: {
        width: 80, height: 80, borderRadius: 40,
        borderWidth: 10, borderColor: '#F59E0B', borderRightColor: colors.border,
        alignItems: 'center', justifyContent: 'center',
    },
    donutValue: { fontSize: 20, fontFamily: fonts.extraBold, color: colors.text },
    donutLabel: { fontSize: 10, fontFamily: fonts.regular, color: colors.muted },
    legendRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
    legendDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
    legendText: { flex: 1, fontSize: 11, fontFamily: fonts.medium, color: colors.muted },
    legendValue: { fontSize: 11, fontFamily: fonts.bold, color: colors.text },

    // Quick Actions Grid
    actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    actionBtn: {
        width: '47%', backgroundColor: colors.background, borderRadius: 10,
        paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center',
    },
    actionText: { fontSize: 10, fontFamily: fonts.semiBold, color: colors.text, marginTop: 6, textAlign: 'center' },

    // Recent Complaints
    complaintRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 12 },
    complaintInfo: { flex: 1.2 },
    complaintId: { fontSize: 12, fontFamily: fonts.bold, color: colors.text },
    complaintCustomer: { fontFamily: fonts.medium, color: colors.muted },
    complaintSub: { fontSize: 10, fontFamily: fonts.regular, color: colors.muted, marginTop: 2 },
    complaintDetails: { flex: 1.5 },
    complaintProduct: { fontSize: 12, fontFamily: fonts.semiBold, color: colors.text },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
    statusText: { fontSize: 10, fontFamily: fonts.bold },

    // AMC Health
    healthValue: { fontSize: 22, fontFamily: fonts.extraBold, color: colors.text, marginBottom: 12 },
    healthLabel: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted },
    progressBarBg: { height: 8, backgroundColor: colors.background, borderRadius: 4, marginBottom: 16, overflow: 'hidden' },
    progressBarFill: { height: '100%', backgroundColor: '#10B981', borderRadius: 4 },
    healthRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
    healthValueSmall: { fontSize: 12, fontFamily: fonts.bold, color: colors.text },
    notificationBadge: {
        position: 'absolute',
        top: 10,
        right: 10,
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#EF4444',
        borderWidth: 1,
        borderColor: colors.primaryDark,
    },
});