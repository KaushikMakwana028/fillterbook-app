import React, { useCallback, useEffect, useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    Animated,
    ScrollView,
    ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { useAuth } from '../context/AuthContext';
import { fetchProfile } from '../services/profileService';
import { checkPlanStatus } from '../services/planService';

// Reusable Row Component
const MenuRow = ({ icon, label, value, onPress, isDestructive, isLast }) => (
    <TouchableOpacity
        activeOpacity={0.7}
        style={[styles.menuRow, isLast && { borderBottomWidth: 0 }]}
        onPress={onPress}
    >
        <View style={[styles.menuIconWrap, isDestructive && { backgroundColor: '#FEF2F2' }]}>
            <Ionicons name={icon} size={20} color={isDestructive ? '#EF4444' : colors.primary} />
        </View>
        <View style={styles.menuTextWrap}>
            <Text style={[styles.menuLabel, isDestructive && { color: '#EF4444' }]}>{label}</Text>
            {value && <Text style={styles.menuValue}>{value}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.muted} style={{ opacity: 0.5 }} />
    </TouchableOpacity>
);

export default function ProfileScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { user: authUser, logout, updateUser, clearSession } = useAuth();
    const [loggingOut, setLoggingOut] = useState(false);
    const [planStatus, setPlanStatus] = useState(null);

    const user = {
        name: authUser?.name || authUser?.store_name || 'User',
        email: authUser?.email || '',
        phone: authUser?.mobile || '',
    };

    const [avatarScale] = useState(() => new Animated.Value(0));
    const [cardSlide] = useState(() => new Animated.Value(50));
    const [cardFade] = useState(() => new Animated.Value(0));

    useEffect(() => {
        Animated.parallel([
            Animated.spring(avatarScale, { toValue: 1, friction: 5, tension: 60, useNativeDriver: true }),
            Animated.spring(cardSlide, { toValue: 0, friction: 8, tension: 40, useNativeDriver: true }),
            Animated.timing(cardFade, { toValue: 1, duration: 500, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadProfile = useCallback(async () => {
        try {
            const [res, planRes] = await Promise.all([
                fetchProfile(),
                checkPlanStatus().catch(() => null),
            ]);
            const profile = res?.data;
            if (profile) {
                await updateUser(profile);
            }
            if (planRes?.plan_status) {
                setPlanStatus(planRes.plan_status);
            }
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            console.warn('Profile load error:', err?.message || err);
        }
    }, [clearSession, updateUser]);

    useFocusEffect(
        useCallback(() => {
            loadProfile();
        }, [loadProfile])
    );

    const handleLogout = async () => {
        if (loggingOut) return;
        setLoggingOut(true);
        try {
            await logout();
        } finally {
            setLoggingOut(false);
        }
    };

    const handleDeleteAccount = () => {
        navigation.navigate('DeleteAccount');
    };

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
                {/* --- HEADER --- */}
                <LinearGradient
                    colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.top, { paddingTop: insets.top + 30 }]}
                >
                    <Animated.View style={[styles.avatar, { transform: [{ scale: avatarScale }] }]}>
                        <Text style={styles.avatarText}>{(user.name || 'U').charAt(0).toUpperCase()}</Text>
                    </Animated.View>
                    <Text style={styles.name}>{user.name}</Text>
                    <Text style={styles.email}>{user.email}</Text>
                </LinearGradient>

                {/* --- MENU LIST --- */}
                <Animated.View
                    style={[
                        styles.card,
                        { opacity: cardFade, transform: [{ translateY: cardSlide }] },
                    ]}
                >
                    <MenuRow
                        icon="person-outline"
                        label="Manage Profile"
                        onPress={() => navigation.navigate('ManageProfile')}
                    />
                    <MenuRow
                        icon="sparkles-outline"
                        label="Subscription Plans"
                        value={
                            planStatus
                                ? planStatus.is_expired
                                    ? `${planStatus.plan_name || 'Plan'} • Expired`
                                    : `${planStatus.plan_name || 'Plan'} • ${planStatus.days_left ?? 0}d left`
                                : 'View plans & Razorpay billing'
                        }
                        onPress={() => navigation.navigate('Plans')}
                    />
                    <MenuRow
                        icon="people-outline"
                        label="Customers"
                        onPress={() => navigation.navigate('Customers')}
                    />
                    <MenuRow
                        icon="cube-outline"
                        label="Products"
                        onPress={() => navigation.navigate('Products')}
                    />
                    <MenuRow
                        icon="card-outline"
                        label="EMI"
                        onPress={() => navigation.navigate('Emi')}
                    />
                    <MenuRow
                        icon="warning-outline"
                        label="Complaints"
                        onPress={() => navigation.navigate('Complaints')}
                    />
                    <MenuRow
                        icon="time-outline"
                        label="Notification Settings"
                        value="Service, EMI, AMC & Plan times"
                        onPress={() => navigation.navigate('NotificationSettings')}
                        isLast
                    />
                </Animated.View>

                {/* --- SUPPORT & INFO --- */}
                <Animated.View
                    style={[
                        styles.card,
                        { opacity: cardFade, transform: [{ translateY: cardSlide }] },
                    ]}
                >
                    <MenuRow
                        icon="headset-outline"
                        label="Contact Us"
                        value="Support, WhatsApp & Email"
                        onPress={() => navigation.navigate('ContactUs')}
                    />
                    <MenuRow
                        icon="information-circle-outline"
                        label="About Us"
                        value="FilterBook & Vision Technolabs"
                        onPress={() => navigation.navigate('AboutUs')}
                        isLast
                    />
                </Animated.View>

                {/* --- DANGER ZONE --- */}
                <Animated.View
                    style={[
                        styles.card,
                        { opacity: cardFade, transform: [{ translateY: cardSlide }] },
                    ]}
                >
                    <MenuRow
                        icon="trash-outline"
                        label="Delete Account"
                        onPress={handleDeleteAccount}
                        isDestructive
                        isLast
                    />
                </Animated.View>

                {/* --- LOGOUT BUTTON --- */}
                <Animated.View style={{ opacity: cardFade }}>
                    <TouchableOpacity
                        activeOpacity={0.8}
                        style={styles.logoutBtn}
                        disabled={loggingOut}
                        onPress={handleLogout}
                    >
                        {loggingOut ? (
                            <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                            <>
                                <Ionicons name="log-out-outline" size={20} color={colors.primary} style={{ marginRight: 8 }} />
                                <Text style={styles.logoutText}>Log out</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </Animated.View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header
    top: {
        alignItems: 'center',
        paddingBottom: 60,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    avatar: {
        width: 84,
        height: 84,
        borderRadius: 42,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderWidth: 2,
        borderColor: colors.white,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: { color: colors.white, fontSize: 34, fontFamily: fonts.extraBold },
    name: { color: colors.white, fontSize: 22, fontFamily: fonts.extraBold, marginTop: 12 },
    email: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontFamily: fonts.medium, marginTop: 4 },

    // Cards
    card: {
        backgroundColor: colors.white,
        marginHorizontal: 20,
        marginTop: 20,
        borderRadius: 20,
        paddingHorizontal: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 3,
    },

    // Menu Row
    menuRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.04)',
    },
    menuIconWrap: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 14,
    },
    menuTextWrap: { flex: 1 },
    menuLabel: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },
    menuValue: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted, marginTop: 2 },

    // Logout Button
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 54,
        marginHorizontal: 20,
        marginTop: 24,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: colors.primary,
    },
    logoutText: { color: colors.primary, fontSize: 16, fontFamily: fonts.bold },
});