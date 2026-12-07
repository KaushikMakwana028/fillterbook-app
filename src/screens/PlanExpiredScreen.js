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
                colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.header, { paddingTop: insets.top + 28 }]}
            >
                <View style={styles.lockIconWrap}>
                    <Ionicons name="lock-closed" size={34} color={colors.white} />
                </View>
                <Text style={styles.headerTitle}>Subscription Expired</Text>
                <Text style={styles.headerSub}>
                    {user?.store_name || user?.name || 'Your store'} access is paused until an active plan is renewed
                </Text>
            </LinearGradient>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.card}>
                    <View style={styles.badgeRow}>
                        <View style={styles.expiredBadge}>
                            <Text style={styles.expiredBadgeText}>EXPIRED</Text>
                        </View>
                        {planStatus?.plan_name ? (
                            <Text style={styles.planNameText}>{planStatus.plan_name}</Text>
                        ) : null}
                    </View>

                    <Text style={styles.messageText}>
                        {planStatus?.message ||
                            'Your FilterBook plan has expired. Customers, orders, services, EMIs, AMCs, complaints, and dashboard features are locked until you renew.'}
                    </Text>

                    {planStatus?.end_date ? (
                        <View style={styles.dateBox}>
                            <Ionicons name="calendar-outline" size={16} color={colors.muted} />
                            <Text style={styles.dateText}>Expired on: {planStatus.end_date}</Text>
                        </View>
                    ) : null}

                    <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => navigation.navigate('Plans')}
                        style={styles.buyBtn}
                    >
                        <Ionicons name="sparkles" size={18} color={colors.white} />
                        <Text style={styles.buyBtnText}>Renew / Buy Subscription Plan</Text>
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
                        <Ionicons name="headset-outline" size={20} color={colors.primary} />
                        <Text style={styles.linkText}>Contact Support</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.linkRow, { borderBottomWidth: 0 }]}
                        onPress={() => navigation.navigate('AboutUs')}
                    >
                        <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
                        <Text style={styles.linkText}>About FilterBook</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </TouchableOpacity>
                </View>

                <View style={styles.linksCard}>
                    <TouchableOpacity
                        style={[styles.linkRow, { borderBottomWidth: 0 }]}
                        onPress={() => navigation.navigate('DeleteAccount')}
                    >
                        <Ionicons name="trash-outline" size={20} color="#EF4444" />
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
    },
    lockIconWrap: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    headerTitle: {
        color: colors.white,
        fontSize: 24,
        fontFamily: fonts.extraBold,
        textAlign: 'center',
    },
    headerSub: {
        color: 'rgba(255,255,255,0.86)',
        fontSize: 13.5,
        lineHeight: 19,
        fontFamily: fonts.medium,
        textAlign: 'center',
        marginTop: 6,
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    card: {
        backgroundColor: colors.white,
        borderRadius: 22,
        padding: 20,
        marginBottom: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
        elevation: 4,
    },
    badgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
    },
    expiredBadge: {
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    expiredBadgeText: {
        fontSize: 11,
        fontFamily: fonts.extraBold,
        color: '#B91C1C',
        letterSpacing: 0.5,
    },
    planNameText: {
        fontSize: 15,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    messageText: {
        fontSize: 14,
        lineHeight: 21,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginBottom: 14,
    },
    dateBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: colors.background,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 12,
        marginBottom: 18,
    },
    dateText: {
        fontSize: 13,
        fontFamily: fonts.semiBold,
        color: colors.text,
    },
    buyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 52,
        borderRadius: 15,
        backgroundColor: colors.primary,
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
        height: 46,
        borderRadius: 14,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        marginTop: 10,
        gap: 8,
    },
    refreshBtnText: {
        color: colors.primary,
        fontSize: 14,
        fontFamily: fonts.bold,
    },
    linksCard: {
        backgroundColor: colors.white,
        borderRadius: 20,
        paddingHorizontal: 16,
        marginBottom: 18,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 3,
    },
    linkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 15,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.05)',
        gap: 12,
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
        height: 50,
        borderRadius: 15,
        borderWidth: 1.5,
        borderColor: colors.primary,
        gap: 8,
    },
    logoutText: {
        color: colors.primary,
        fontSize: 15,
        fontFamily: fonts.bold,
    },
});
