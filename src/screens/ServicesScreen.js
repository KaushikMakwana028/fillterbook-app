import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    TextInput,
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

const SERVICES = [
    { id: '1', customer: 'Customer 2', phone: '8160348894', product: 'Aqua guard', serviceNo: '# Service 2', date: '17 Dec 2026', status: 'Pending' },
    { id: '2', customer: 'Customer 2', phone: '8160348894', product: 'Test', serviceNo: '# Service 2', date: '17 Dec 2026', status: 'Pending' },
    { id: '3', customer: 'Customer 1', phone: '8128966111', product: 'Aqua guard', serviceNo: '# Service 3', date: '17 Dec 2026', status: 'Pending' },
    { id: '4', customer: 'Test', phone: '8128977777', product: 'Aqua guard01', serviceNo: '# Service 2', date: '30 Dec 2026', status: 'Pending' },
];

const AVATAR_COLORS = ['#EF4444', '#EF4444', '#10B981', '#3B82F6'];

export default function ServicesScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const [search, setSearch] = useState('');

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;
    const itemAnims = useRef(SERVICES.map(() => new Animated.Value(0))).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();

        Animated.stagger(
            60,
            itemAnims.map((anim) =>
                Animated.spring(anim, { toValue: 1, friction: 6, tension: 50, useNativeDriver: true })
            )
        ).start();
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
                    style={[styles.header, { paddingTop: insets.top + 20 }]}
                >
                    <View style={styles.headerTopRow}>
                        <View>
                            <Text style={styles.headerTitle}>4 services</Text>
                            <Text style={styles.headerSub}>Track and manage customer service schedules</Text>
                        </View>
                    </View>
                </LinearGradient>
            </Animated.View>

            {/* --- SEARCH BAR --- */}
            <Animated.View style={[styles.searchSection, { opacity: fadeAnim }]}>
                <View style={styles.searchBox}>
                    <Ionicons name="search-outline" size={20} color={colors.muted} style={{ marginRight: 8 }} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search customer, mobile, product..."
                        placeholderTextColor="#9FB0C5"
                        value={search}
                        onChangeText={setSearch}
                    />
                </View>
            </Animated.View>

            {/* --- SERVICE LIST --- */}
            <ScrollView
                contentContainerStyle={{ paddingBottom: 40, paddingTop: 4 }}
                showsVerticalScrollIndicator={false}
            >
                {SERVICES.map((item, index) => {
                    const avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length];

                    return (
                        <Animated.View
                            key={item.id}
                            style={[
                                styles.card,
                                {
                                    opacity: itemAnims[index],
                                    transform: [
                                        {
                                            translateY: itemAnims[index].interpolate({
                                                inputRange: [0, 1],
                                                outputRange: [20, 0],
                                            }),
                                        },
                                    ],
                                },
                            ]}
                        >
                            <TouchableOpacity
                                activeOpacity={0.7}
                                // Navigate to details and pass the item data
                                onPress={() => navigation.navigate('ServiceDetails', { service: item })}
                            >
                                {/* Card Header (Customer & Status) */}
                                <View style={styles.cardHeader}>
                                    <View style={styles.customerRow}>
                                        <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
                                            <Text style={styles.avatarText}>{getInitials(item.customer)}</Text>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.customerName}>{item.customer}</Text>
                                            <Text style={styles.customerPhone}>{item.phone}</Text>
                                        </View>
                                    </View>
                                    <View style={styles.statusBadge}>
                                        <View style={styles.statusDot} />
                                        <Text style={styles.statusText}>{item.status}</Text>
                                    </View>
                                </View>

                                <View style={styles.divider} />

                                {/* Product Info Row */}
                                <View style={styles.detailsRow}>
                                    <Ionicons name="cube-outline" size={16} color={colors.primary} />
                                    <Text style={styles.detailText}>{item.product}</Text>
                                </View>

                                {/* Service No & Date Row */}
                                <View style={styles.bottomRow}>
                                    <View style={styles.serviceBadge}>
                                        <Text style={styles.serviceBadgeText}>{item.serviceNo}</Text>
                                    </View>
                                    <View style={styles.dateWrap}>
                                        <Ionicons name="calendar-outline" size={14} color={colors.muted} />
                                        <Text style={styles.dateText}>{item.date}</Text>
                                    </View>
                                </View>
                            </TouchableOpacity>
                        </Animated.View>
                    );
                })}

                {/* Footer Text */}
                <Animated.Text style={[styles.footerText, { opacity: fadeAnim }]}>
                    Showing 1 to 4 of 4 services
                </Animated.Text>
            </ScrollView>

        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header
    header: {
        paddingHorizontal: 20,
        paddingBottom: 50,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    headerTitle: { color: colors.white, fontSize: 24, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 6, fontSize: 13, fontFamily: fonts.medium },

    // Search Section
    searchSection: {
        paddingHorizontal: 20,
        marginTop: -26,
        marginBottom: 16,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        height: 52,
        borderRadius: 14,
        paddingHorizontal: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 6,
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        fontFamily: fonts.medium,
        color: colors.text,
        height: '100%',
    },

    // Cards
    card: {
        backgroundColor: colors.white,
        borderRadius: 16,
        marginHorizontal: 20,
        marginBottom: 12,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.03)',
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        paddingBottom: 12,
    },

    // Customer Row
    customerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    avatarText: { color: colors.white, fontSize: 14, fontFamily: fonts.bold },
    customerName: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },
    customerPhone: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginTop: 2 },

    // Status Badge
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#F59E0B',
        marginRight: 6,
    },
    statusText: { fontSize: 11, fontFamily: fonts.bold, color: '#F59E0B' },

    divider: {
        height: 1,
        backgroundColor: colors.border,
        marginHorizontal: 16,
        opacity: 0.5,
    },

    // Details
    detailsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 12,
        marginBottom: 12,
        paddingHorizontal: 16,
    },
    detailText: {
        fontSize: 13,
        fontFamily: fonts.semiBold,
        color: colors.text,
        marginLeft: 8,
    },

    // Bottom Row (Service No & Date)
    bottomRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: colors.background,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderBottomLeftRadius: 16,
        borderBottomRightRadius: 16,
    },
    serviceBadge: {
        backgroundColor: colors.white,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
    },
    serviceBadgeText: {
        fontSize: 11,
        fontFamily: fonts.bold,
        color: colors.primaryDark,
    },
    dateWrap: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    dateText: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginLeft: 6,
    },

    // Footer
    footerText: {
        textAlign: 'center',
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 10,
        marginBottom: 20,
    },
});