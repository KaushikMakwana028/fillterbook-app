import React, { useEffect, useRef } from 'react';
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

const CUSTOMERS = [
    { id: '1', name: 'Dinesh giri', phone: '9730909972', address: 'Xyx', orders: 2 },
    { id: '2', name: 'Aquaguard', phone: '0000000000', address: 'ganeshwadi nandurkhI road shirdi', orders: 1 },
    { id: '3', name: 'tejas', phone: '8070030700', address: 'shirdi', orders: 1 },
    { id: '4', name: 'Test', phone: '8128977777', address: 'Gujarat', orders: 1 },
    { id: '5', name: 'Makwana Kaushik', phone: '9099780463', address: 'Nobal Nagar', orders: 1 },
    { id: '6', name: 'Customer 2', phone: '8160348894', address: 'Bapunagar', orders: 2 },
    { id: '7', name: 'Customer 1', phone: '8128966111', address: 'Ahmedabad', orders: 3 },
];

const AVATAR_COLORS = ['#EC4899', '#8B5CF6', '#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#14B8A6'];

export default function CustomersScreen({ navigation }) {
    const insets = useSafeAreaInsets();

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;
    const itemAnims = useRef(CUSTOMERS.map(() => new Animated.Value(0))).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();

        Animated.stagger(
            50,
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
                            <Text style={styles.headerTitle}>{CUSTOMERS.length} customers</Text>
                            <Text style={styles.headerSub}>Everyone in your customer directory</Text>
                        </View>
                    </View>
                </LinearGradient>
            </Animated.View>

            {/* --- SEARCH BAR ONLY --- */}
            <Animated.View style={[styles.searchSection, { opacity: fadeAnim }]}>
                <View style={styles.searchBox}>
                    <Ionicons name="search-outline" size={20} color={colors.muted} style={{ marginRight: 8 }} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Find a customer by name, mobile..."
                        placeholderTextColor="#9FB0C5"
                    />
                </View>
            </Animated.View>

            {/* --- CUSTOMER LIST --- */}
            <ScrollView
                contentContainerStyle={{ paddingBottom: 40, paddingTop: 8 }}
                showsVerticalScrollIndicator={false}
            >
                {CUSTOMERS.map((item, index) => {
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
                                // Navigate to details screen
                                onPress={() => navigation.navigate('CustomerDetails', { customer: item })}
                            >
                                <View style={styles.cardHeader}>
                                    <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
                                        <Text style={styles.avatarText}>{getInitials(item.name)}</Text>
                                    </View>
                                    <View style={styles.nameWrap}>
                                        <Text style={styles.customerName}>{item.name}</Text>
                                        <View style={styles.orderBadge}>
                                            <View style={styles.orderDot} />
                                            <Text style={styles.orderText}>{item.orders} {item.orders === 1 ? 'order' : 'orders'}</Text>
                                        </View>
                                    </View>
                                </View>

                                <View style={styles.divider} />

                                <View style={styles.detailsRow}>
                                    <Ionicons name="call-outline" size={16} color={colors.primary} />
                                    <Text style={styles.detailText}>{item.phone}</Text>
                                </View>
                                <View style={styles.detailsRow}>
                                    <Ionicons name="location-outline" size={16} color={colors.primary} />
                                    <Text style={styles.detailText} numberOfLines={1}>{item.address}</Text>
                                </View>
                            </TouchableOpacity>
                        </Animated.View>
                    );
                })}

                {/* Footer Text */}
                <Animated.Text style={[styles.footerText, { opacity: fadeAnim }]}>
                    Showing 1 to {CUSTOMERS.length} of {CUSTOMERS.length} customers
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
    headerTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    headerTitle: { color: colors.white, fontSize: 24, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 6, fontSize: 13, fontFamily: fonts.medium },

    // Search Section
    searchSection: {
        paddingHorizontal: 20,
        marginTop: -26,
        marginBottom: 16,
    },
    searchBox: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white,
        height: 52, borderRadius: 14, paddingHorizontal: 16,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1, shadowRadius: 10, elevation: 6,
    },
    searchInput: { flex: 1, fontSize: 14, fontFamily: fonts.medium, color: colors.text, height: '100%' },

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
        alignItems: 'center',
        padding: 16,
        paddingBottom: 12,
    },
    avatar: {
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 14,
    },
    avatarText: { color: colors.white, fontSize: 16, fontFamily: fonts.bold },
    nameWrap: { flex: 1 },
    customerName: { fontSize: 16, fontFamily: fonts.bold, color: colors.text },

    // Order Badge
    orderBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        alignSelf: 'flex-start',
        marginTop: 6,
    },
    orderDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#3B82F6',
        marginRight: 6,
    },
    orderText: { fontSize: 11, fontFamily: fonts.bold, color: '#3B82F6' },

    // Details
    divider: {
        height: 1,
        backgroundColor: colors.border,
        marginHorizontal: 16,
        opacity: 0.5,
    },
    detailsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 6,
    },
    detailsRowLast: { marginBottom: 16 },
    detailText: {
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.text,
        marginLeft: 8,
        flex: 1,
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