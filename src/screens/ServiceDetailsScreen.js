import React, { useEffect, useRef, useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    Animated,
    Dimensions,
    PanResponder,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

const { width } = Dimensions.get('window');

// --- Swipe Constants ---
const SWIPE_TRACK_WIDTH = width - 40;
const THUMB_SIZE = 52;
const SWIPE_PADDING = 4;
const MAX_SWIPE = SWIPE_TRACK_WIDTH - THUMB_SIZE - (SWIPE_PADDING * 2);
const SWIPE_THRESHOLD = MAX_SWIPE * 0.7;

const SwipeToComplete = ({ onComplete }) => {
    const pan = useRef(new Animated.Value(0)).current;
    const [completed, setCompleted] = useState(false);

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => !completed,
            onMoveShouldSetPanResponder: () => !completed,
            onPanResponderMove: (e, gesture) => {
                let x = Math.max(0, Math.min(gesture.dx, MAX_SWIPE));
                pan.setValue(x);
            },
            onPanResponderRelease: (e, gesture) => {
                if (gesture.dx > SWIPE_THRESHOLD) {
                    Animated.spring(pan, {
                        toValue: MAX_SWIPE,
                        useNativeDriver: false,
                        bounciness: 0,
                    }).start(() => {
                        setCompleted(true);
                        if (onComplete) onComplete();
                    });
                } else {
                    Animated.spring(pan, {
                        toValue: 0,
                        useNativeDriver: false,
                        friction: 6,
                        tension: 40,
                    }).start();
                }
            },
        })
    ).current;

    const fillWidth = pan.interpolate({
        inputRange: [0, MAX_SWIPE],
        outputRange: [THUMB_SIZE + (SWIPE_PADDING * 2), SWIPE_TRACK_WIDTH],
        extrapolate: 'clamp',
    });

    const textOpacity = pan.interpolate({
        inputRange: [0, 30],
        outputRange: [1, 0],
        extrapolate: 'clamp',
    });

    return (
        <View style={styles.swipeTrack}>
            <Animated.View style={[styles.swipeFill, { width: fillWidth }]} />
            <Animated.Text style={[styles.swipeText, { opacity: textOpacity }]}>
                Swipe to mark completed
            </Animated.Text>
            <Animated.View
                style={[styles.swipeThumb, { transform: [{ translateX: pan }] }]}
                {...panResponder.panHandlers}
            >
                <Ionicons
                    name={completed ? "checkmark-done" : "chevron-forward"}
                    size={22}
                    color={colors.white}
                />
            </Animated.View>
        </View>
    );
};

export default function ServiceDetailsScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();

    const service = route?.params?.service || {
        customer: 'Customer 2',
        phone: '8160348894',
        product: 'Aqua guard',
        serviceNo: 'Service #2',
        date: '17 Dec 2026',
        status: 'Pending',
    };

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    return (
        <View style={styles.container}>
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
                        <Text style={styles.backBtnText}>Back to Services</Text>
                    </TouchableOpacity>

                    <View style={styles.titleRow}>
                        <View>
                            <Text style={styles.headerTitle}>Service {service.serviceNo.replace('Service ', '')}</Text>
                            <Text style={styles.headerSub}>{service.customer} • {service.product}</Text>
                        </View>
                    </View>
                </LinearGradient>
            </Animated.View>

            <ScrollView
                contentContainerStyle={{ paddingBottom: 120 }}
                showsVerticalScrollIndicator={false}
            >
                {/* --- 2X2 SUMMARY GRID --- */}
                <Animated.View style={[styles.statsGrid, { opacity: fadeAnim }]}>
                    <View style={styles.summaryCard}>
                        <View style={styles.summaryIconWrap}>
                            <Ionicons name="time-outline" size={20} color={colors.muted} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.summaryLabel}>Service Status</Text>
                            <View style={styles.statusBadge}>
                                <View style={styles.statusDot} />
                                <Text style={styles.statusText}>{service.status}</Text>
                            </View>
                        </View>
                    </View>
                    <View style={styles.summaryCard}>
                        <View style={styles.summaryIconWrap}>
                            <Ionicons name="calendar-outline" size={20} color="#3B82F6" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.summaryLabel}>Scheduled Date</Text>
                            <Text style={styles.summaryValue}>{service.date}</Text>
                        </View>
                    </View>
                </Animated.View>

                {/* --- CUSTOMER DETAILS --- */}
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeader}>
                        <Ionicons name="person-outline" size={18} color={colors.primary} />
                        <Text style={styles.cardTitle}>Customer Details</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Customer Name</Text>
                        <Text style={styles.listValue}>{service.customer}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Mobile Number</Text>
                        <Text style={[styles.listValue, { color: '#3B82F6' }]}>{service.phone}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Address</Text>
                        <Text style={styles.listValue} numberOfLines={1}>Bapunagar</Text>
                    </View>
                </Animated.View>

                {/* --- SERVICE DETAILS --- */}
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.cardHeader}>
                        <Ionicons name="build-outline" size={18} color={colors.primary} />
                        <Text style={styles.cardTitle}>Service Details</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Product</Text>
                        <Text style={styles.listValue}>{service.product}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}># Service Number</Text>
                        <Text style={styles.listValue}>{service.serviceNo}</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Scheduled Date</Text>
                        <Text style={styles.listValue}>{service.date}, 12:00 AM</Text>
                    </View>
                    <View style={styles.listRow}>
                        <Text style={styles.listLabel}>Status</Text>
                        <View style={[styles.statusBadge, { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                            <View style={[styles.statusDot, { backgroundColor: '#F59E0B' }]} />
                            <Text style={[styles.statusText, { color: '#F59E0B' }]}>{service.status}</Text>
                        </View>
                    </View>
                </Animated.View>

                {/* --- BOTTOM CONTACT ACTIONS --- */}
                <Animated.View style={[styles.contactRow, { opacity: fadeAnim }]}>
                    <TouchableOpacity style={styles.contactBtnWhatsapp}>
                        <Ionicons name="logo-whatsapp" size={20} color="#10B981" />
                        <Text style={[styles.contactBtnText, { color: '#10B981' }]}>WhatsApp</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.contactBtnCall}>
                        <Ionicons name="call-outline" size={20} color="#3B82F6" />
                        <Text style={[styles.contactBtnText, { color: '#3B82F6' }]}>Call Customer</Text>
                    </TouchableOpacity>
                </Animated.View>

            </ScrollView>

            {/* --- FIXED SWIPE BUTTON --- */}
            <Animated.View
                style={[
                    styles.swipeWrapper,
                    { bottom: Math.max(insets.bottom, 20), opacity: fadeAnim }
                ]}
            >
                <SwipeToComplete onComplete={() => console.log('Completed')} />
            </Animated.View>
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
    titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    headerTitle: { color: colors.white, fontSize: 22, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },

    // 2x2 Stats Grid
    statsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: 15,
        marginTop: 16,
        justifyContent: 'space-between',
    },
    summaryCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        padding: 14,
        borderRadius: 16,
        width: '48%',
        marginBottom: 12,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    summaryIconWrap: {
        width: 36, height: 36, borderRadius: 10,
        backgroundColor: colors.background,
        alignItems: 'center', justifyContent: 'center', marginRight: 10,
    },
    summaryLabel: { fontSize: 10, fontFamily: fonts.medium, color: colors.muted, marginBottom: 2 },
    summaryValue: { fontSize: 12, fontFamily: fonts.bold, color: colors.text },

    // Status Badges
    statusBadge: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        paddingHorizontal: 6, paddingVertical: 2,
        borderRadius: 8, alignSelf: 'flex-start', marginTop: 2,
    },
    statusDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#F59E0B', marginRight: 4 },
    statusText: { fontSize: 10, fontFamily: fonts.bold, color: '#F59E0B' },

    // Detail Cards
    card: {
        backgroundColor: colors.white, borderRadius: 16,
        marginHorizontal: 20, marginBottom: 16, padding: 20,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 12 },
    cardTitle: { fontSize: 16, fontFamily: fonts.bold, color: colors.text, marginLeft: 8 },
    listRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.03)' },
    listLabel: { fontSize: 13, fontFamily: fonts.medium, color: colors.muted },
    listValue: { fontSize: 14, fontFamily: fonts.semiBold, color: colors.text, maxWidth: '60%', textAlign: 'right' },

    // Contact Actions (WhatsApp & Call)
    contactRow: {
        flexDirection: 'row',
        marginHorizontal: 20,
        gap: 12,
        marginTop: 4,
        marginBottom: 20,
    },
    contactBtnWhatsapp: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 50,
        backgroundColor: '#ECFDF5',
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#10B981', // Matching green border
    },
    contactBtnCall: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 50,
        backgroundColor: '#EFF6FF',
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#3B82F6', // Matching blue border
    },
    contactBtnText: {
        fontSize: 14,
        fontFamily: fonts.bold,
        marginLeft: 8,
    },

    // --- SWIPE BUTTON STYLES ---
    swipeWrapper: {
        position: 'absolute',
        left: 20,
        right: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    swipeTrack: {
        width: '100%',
        height: THUMB_SIZE + (SWIPE_PADDING * 2),
        backgroundColor: colors.primary,
        borderRadius: (THUMB_SIZE + (SWIPE_PADDING * 2)) / 2,
        justifyContent: 'center',
        padding: SWIPE_PADDING,
        overflow: 'hidden',
    },
    swipeFill: {
        position: 'absolute',
        top: 0,
        left: 0,
        bottom: 0,
        backgroundColor: '#10B981',
        borderRadius: (THUMB_SIZE + (SWIPE_PADDING * 2)) / 2,
    },
    swipeText: {
        position: 'absolute',
        alignSelf: 'center',
        fontFamily: fonts.bold,
        color: colors.white,
        fontSize: 14,
        letterSpacing: 0.5,
    },
    swipeThumb: {
        width: THUMB_SIZE,
        height: THUMB_SIZE,
        borderRadius: THUMB_SIZE / 2,
        backgroundColor: colors.white,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
        elevation: 5,
    },
});