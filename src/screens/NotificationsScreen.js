import React, { useState, useEffect, useRef } from 'react';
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

// Dummy Data
const INITIAL_NOTIFICATIONS = [
    {
        id: '1',
        title: 'New Order Placed',
        message: 'Dinesh giri placed an order for Merlin.',
        time: '2 mins ago',
        read: false,
        type: 'order',
    },
    {
        id: '2',
        title: 'Complaint Registered',
        message: 'New complaint regarding Water leakage at Test.',
        time: '1 hr ago',
        read: false,
        type: 'complaint',
    },
    {
        id: '3',
        title: 'Service Completed',
        message: 'Service #2 for Customer 2 has been marked as completed.',
        time: '3 hrs ago',
        read: true,
        type: 'service',
    },
    {
        id: '4',
        title: 'AMC Expiring Soon',
        message: 'AMC Contract for Aqua guard01 expires in 30 days.',
        time: '1 day ago',
        read: true,
        type: 'amc',
    },
];

const TYPE_ICONS = {
    order: { icon: 'cart-outline', color: '#3B82F6', bg: '#EFF6FF' },
    complaint: { icon: 'warning-outline', color: '#F59E0B', bg: '#FEF3C7' },
    service: { icon: 'construct-outline', color: '#10B981', bg: '#ECFDF5' },
    amc: { icon: 'shield-checkmark-outline', color: '#8B5CF6', bg: '#F5F3FF' },
};

export default function NotificationsScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;
    const itemAnims = useRef(INITIAL_NOTIFICATIONS.map(() => new Animated.Value(0))).current;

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

    const markAsRead = (id) => {
        setNotifications((prev) =>
            prev.map((n) => (n.id === id ? { ...n, read: true } : n))
        );
    };

    const handlePress = (notif) => {
        markAsRead(notif.id);
        navigation.navigate('NotificationDetails', { notification: notif });
    };

    const unreadCount = notifications.filter((n) => !n.read).length;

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
                        <Text style={styles.backBtnText}>Back</Text>
                    </TouchableOpacity>

                    <View style={styles.titleRow}>
                        <View>
                            <Text style={styles.headerTitle}>Notifications</Text>
                            <Text style={styles.headerSub}>
                                You have {unreadCount} unread messages
                            </Text>
                        </View>
                        <View style={styles.bellIconWrap}>
                            <Ionicons name="notifications" size={24} color={colors.white} />
                            {unreadCount > 0 && <View style={styles.unreadDot} />}
                        </View>
                    </View>
                </LinearGradient>
            </Animated.View>

            {/* --- LIST --- */}
            <ScrollView
                contentContainerStyle={{ paddingBottom: 40, paddingTop: 16 }}
                showsVerticalScrollIndicator={false}
            >
                {notifications.map((item, index) => {
                    const config = TYPE_ICONS[item.type] || TYPE_ICONS.order;

                    return (
                        <Animated.View
                            key={item.id}
                            style={[
                                styles.cardWrap,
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
                                style={[styles.card, !item.read && styles.cardUnread]}
                                onPress={() => handlePress(item)}
                            >
                                <View style={[styles.iconWrap, { backgroundColor: config.bg }]}>
                                    <Ionicons name={config.icon} size={22} color={config.color} />
                                </View>
                                <View style={styles.textWrap}>
                                    <View style={styles.titleHeader}>
                                        <Text style={[styles.itemTitle, !item.read && styles.itemTitleUnread]}>
                                            {item.title}
                                        </Text>
                                        <Text style={styles.itemTime}>{item.time}</Text>
                                    </View>
                                    <Text style={styles.itemMessage} numberOfLines={2}>
                                        {item.message}
                                    </Text>
                                </View>
                                {!item.read && <View style={styles.unreadIndicator} />}
                            </TouchableOpacity>
                        </Animated.View>
                    );
                })}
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
        flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
        marginBottom: 16, paddingVertical: 6, paddingHorizontal: 12,
        backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20,
    },
    backBtnText: { color: colors.white, fontSize: 13, fontFamily: fonts.semiBold, marginLeft: 6 },

    titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    headerTitle: { color: colors.white, fontSize: 24, fontFamily: fonts.extraBold },
    headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4, fontSize: 13, fontFamily: fonts.medium },
    bellIconWrap: { position: 'relative' },
    unreadDot: {
        position: 'absolute', top: 0, right: 2, width: 8, height: 8,
        borderRadius: 4, backgroundColor: '#EF4444', borderWidth: 1, borderColor: colors.primary,
    },

    // List Cards
    cardWrap: { marginHorizontal: 20, marginBottom: 12 },
    card: {
        flexDirection: 'row', alignItems: 'flex-start',
        backgroundColor: colors.white, padding: 16, borderRadius: 16,
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
    },
    cardUnread: {
        backgroundColor: '#F8FAFC', // Slightly tinted for unread
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    iconWrap: {
        width: 44, height: 44, borderRadius: 12,
        alignItems: 'center', justifyContent: 'center', marginRight: 14,
    },
    textWrap: { flex: 1 },
    titleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
    itemTitle: { fontSize: 14, fontFamily: fonts.medium, color: colors.text },
    itemTitleUnread: { fontFamily: fonts.bold },
    itemTime: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted },
    itemMessage: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted, lineHeight: 18 },

    unreadIndicator: {
        position: 'absolute', top: 16, right: 16,
        width: 8, height: 8, borderRadius: 4, backgroundColor: '#3B82F6',
    },
});