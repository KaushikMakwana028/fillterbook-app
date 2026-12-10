import React, { useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import { syncPlanPayment } from '../services/planService';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

export default function PlanExpiredScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { user, planStatus, refreshPlanStatus, logout } = useAuth();
    const [checking, setChecking] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);

    const handleRefreshStatus = async () => {
        if (checking) return;
        setChecking(true);
        try {
            const syncRes = await syncPlanPayment({}).catch(() => null);
            const nextStatus = await refreshPlanStatus();
            if (syncRes?.plan_activated || syncRes?.data?.plan_activated || (nextStatus && !nextStatus.is_expired)) {
                appAlert(
                    'Plan Active',
                    'Your subscription is active! All FilterBook modules are unlocked.',
                    null,
                    { type: 'success' }
                );
            } else {
                appAlert(
                    'Plan Still Expired',
                    nextStatus?.message || 'No active subscription was found. Please renew or buy a plan to continue.',
                    null,
                    { type: 'warning' }
                );
            }
        } finally {
            setChecking(false);
        }
    };

    const handleLogout = async () => {
        if (loggingOut) return;
        setLoggingOut(true);
        try {
            await logout();
        } finally {
            setLoggingOut(false);
        }
    };

    return (
        <View style={styles.container}>
            <StatusBar style="light" />
            <LinearGradient
                colors={['#062F66', '#0B4994', '#1565C0']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.header, { paddingTop: insets.top + 26 }]}
            >
                <View style={styles.headerDecorLarge} />
                <View style={styles.headerDecorSmall} />

                <View style={styles.lockHalo}>
                    <View style={styles.lockIconWrap}>
                        <Ionicons name="lock-closed" size={30} color={colors.white} />
                    </View>
                </View>
                <Text style={styles.headerTitle}>Subscription Expired</Text>
                <Text style={styles.headerSub}>
                    {user?.store_name || user?.name || 'Your store'} features are paused until an active plan is renewed
                </Text>
            </LinearGradient>

            <ScrollView
                contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.card}>
                    <View style={styles.badgeRow}>
                        <View style={styles.expiredBadge}>
                            <View style={styles.expiredDot} />
                            <Text style={styles.expiredBadgeText}>EXPIRED</Text>
                        </View>
                        {planStatus?.plan_name ? (
                            <Text style={styles.planNameText} numberOfLines={1}>{planStatus.plan_name}</Text>
                        ) : null}
                    </View>

                    <Text style={styles.messageText}>
                        {planStatus?.message ||
                            'Your FilterBook plan has expired. Customers, orders, services, EMIs, AMCs, complaints, and dashboard analytics are locked until you renew.'}
                    </Text>

                    {planStatus?.end_date ? (
                        <View style={styles.dateBox}>
                            <Ionicons name="calendar-outline" size={16} color="#DC2626" />
                            <Text style={styles.dateText}>Expired on: {planStatus.end_date}</Text>
                        </View>
                    ) : null}

                    <View style={styles.safeBanner}>
                        <Ionicons name="shield-checkmark" size={16} color="#059669" />
                        <Text style={styles.safeBannerText}>
                            All your store records are safely backed up and unlock instantly once you renew.
                        </Text>
                    </View>

                    <TouchableOpacity
                        activeOpacity={0.86}
                        onPress={() => navigation.navigate('Plans')}
                        style={styles.buyBtnShadow}
                    >
                        <LinearGradient
                            colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.buyBtn}
                        >
                            <Ionicons name="sparkles" size={18} color="#FDE68A" />
                            <Text style={styles.buyBtnText}>Renew / Buy Subscription Plan</Text>
                            <Ionicons name="arrow-forward" size={18} color={colors.white} />
                        </LinearGradient>
                    </TouchableOpacity>

                    <TouchableOpacity
                        activeOpacity={0.8}
                        disabled={checking}
                        onPress={handleRefreshStatus}
                        style={styles.refreshBtn}
                    >
                        {checking ? (
                            <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                            <>
                                <Ionicons name="refresh-outline" size={18} color={colors.primary} />
                                <Text style={styles.refreshBtnText}>Already Paid? Verify & Refresh</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>

                <View style={styles.linksCard}>
                    <TouchableOpacity
                        style={styles.linkRow}
                        onPress={() => navigation.navigate('ContactUs')}
                    >
                        <View style={[styles.linkIconWrap, { backgroundColor: '#EFF6FF' }]}>
                            <Ionicons name="headset-outline" size={18} color={colors.primary} />
                        </View>
                        <Text style={styles.linkText}>Contact Support</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.linkRow, { borderBottomWidth: 0 }]}
                        onPress={() => navigation.navigate('AboutUs')}
                    >
                        <View style={[styles.linkIconWrap, { backgroundColor: '#EFF6FF' }]}>
                            <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
                        </View>
                        <Text style={styles.linkText}>About FilterBook</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </TouchableOpacity>
                </View>

                <View style={styles.linksCard}>
                    <TouchableOpacity
                        style={[styles.linkRow, { borderBottomWidth: 0 }]}
                        onPress={() => navigation.navigate('DeleteAccount')}
                    >
                        <View style={[styles.linkIconWrap, { backgroundColor: '#FEE2E2' }]}>
                            <Ionicons name="trash-outline" size={18} color="#EF4444" />
                        </View>
                        <Text style={[styles.linkText, { color: '#EF4444' }]}>Delete Account</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </TouchableOpacity>
                </View>

                <TouchableOpacity
                    activeOpacity={0.8}
                    disabled={loggingOut}
                    onPress={handleLogout}
                    style={styles.logoutBtn}
                >
                    {loggingOut ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                        <>
                            <Ionicons name="log-out-outline" size={18} color={colors.primary} />
                            <Text style={styles.logoutText}>Log out</Text>
                        </>
                    )}
                </TouchableOpacity>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingBottom: 34,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
        overflow: 'hidden',
    },
    headerDecorLarge: {
        position: 'absolute',
        width: 210,
        height: 210,
        borderRadius: 105,
        backgroundColor: 'rgba(255,255,255,0.06)',
        top: -70,
        right: -50,
    },
    headerDecorSmall: {
        position: 'absolute',
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: 'rgba(255,255,255,0.05)',
        bottom: -40,
        left: -25,
    },
    lockHalo: {
        width: 84,
        height: 84,
        borderRadius: 42,
        backgroundColor: 'rgba(255,255,255,0.12)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    lockIconWrap: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        color: colors.white,
        fontSize: 25,
        fontFamily: fonts.extraBold,
        textAlign: 'center',
    },
    headerSub: {
        color: 'rgba(255,255,255,0.88)',
        fontSize: 13.5,
        lineHeight: 19,
        fontFamily: fonts.medium,
        textAlign: 'center',
        marginTop: 6,
    },
    content: {
        padding: 18,
    },
    card: {
        backgroundColor: colors.white,
        borderRadius: 24,
        padding: 20,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#E2ECFA',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.08,
        shadowRadius: 14,
        elevation: 4,
    },
    badgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
    },
    expiredBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    expiredDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#DC2626',
    },
    expiredBadgeText: {
        fontSize: 11,
        fontFamily: fonts.extraBold,
        color: '#B91C1C',
        letterSpacing: 0.6,
    },
    planNameText: {
        flex: 1,
        fontSize: 15,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    messageText: {
        fontSize: 13.5,
        lineHeight: 20,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginBottom: 12,
    },
    dateBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 13,
        marginBottom: 10,
    },
    dateText: {
        fontSize: 13,
        fontFamily: fonts.bold,
        color: '#991B1B',
    },
    safeBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 13,
        marginBottom: 18,
    },
    safeBannerText: {
        flex: 1,
        fontSize: 12,
        lineHeight: 17,
        fontFamily: fonts.semiBold,
        color: '#065F46',
    },
    buyBtnShadow: {
        borderRadius: 16,
        overflow: 'hidden',
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.25,
        shadowRadius: 12,
        elevation: 5,
    },
    buyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 54,
        paddingHorizontal: 16,
        gap: 8,
    },
    buyBtnText: {
        color: colors.white,
        fontSize: 15,
        fontFamily: fonts.bold,
    },
    refreshBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 48,
        borderRadius: 14,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        marginTop: 12,
        gap: 8,
    },
    refreshBtnText: {
        color: colors.primary,
        fontSize: 14,
        fontFamily: fonts.bold,
    },
    linksCard: {
        backgroundColor: colors.white,
        borderRadius: 22,
        paddingHorizontal: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#E2ECFA',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 3,
    },
    linkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.05)',
        gap: 12,
    },
    linkIconWrap: {
        width: 34,
        height: 34,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    linkText: {
        flex: 1,
        fontSize: 14.5,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 52,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: colors.primary,
        backgroundColor: colors.white,
        marginTop: 4,
        gap: 8,
    },
    logoutText: {
        color: colors.primary,
        fontSize: 15,
        fontFamily: fonts.bold,
    },
});
