import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
    Image,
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
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import {
    deleteNotification,
    formatNotificationFullDate,
    getNotificationTypeMeta,
    markNotificationRead,
} from '../services/notificationService';

export default function NotificationDetailsScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();
    const routeNotif = route?.params?.notification || null;

    const [notification, setNotification] = useState(routeNotif);
    const [deleting, setDeleting] = useState(false);

    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    useEffect(() => {
        if (!routeNotif?.id || Number(routeNotif?.is_read) === 1) return;
        markNotificationRead(routeNotif.id)
            .then(() => {
                setNotification((prev) => (prev ? { ...prev, is_read: 1 } : prev));
            })
            .catch(async (err) => {
                if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
                if (err?.status === 401) {
                    await clearSession();
                }
            });
    }, [routeNotif?.id, routeNotif?.is_read, clearSession]);

    const meta = getNotificationTypeMeta(notification?.type);
    const referenceId = Number(notification?.reference_id || 0);
    const canOpenReference = Boolean(meta.routeName && (!meta.paramKey || referenceId > 0));
    const isRead = Number(notification?.is_read) === 1;

    const handleOpenReference = () => {
        if (!canOpenReference) return;
        navigation.navigate(
            meta.routeName,
            meta.paramKey ? { [meta.paramKey]: referenceId } : undefined
        );
    };

    const confirmDelete = () => {
        if (!notification?.id || deleting) return;
        appAlert(
            'Delete Notification',
            'Are you sure you want to delete this notification?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: handleDelete,
                },
            ]
        );
    };

    const handleDelete = async () => {
        if (!notification?.id) return;
        setDeleting(true);
        try {
            await deleteNotification(notification.id);
            navigation.goBack();
        } catch (err) {
            if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to delete notification.');
        } finally {
            setDeleting(false);
        }
    };

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            {/* --- HEADER --- */}
            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                <LinearGradient
                    colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 12 }]}
                >
                    <View style={styles.headerTopBar}>
                        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                            <Ionicons name="arrow-back" size={18} color={colors.white} />
                            <Text style={styles.backBtnText}>Back to Notifications</Text>
                        </TouchableOpacity>
                        {notification?.id ? (
                            <TouchableOpacity
                                activeOpacity={0.8}
                                style={styles.headerDeleteBtn}
                                onPress={confirmDelete}
                                disabled={deleting}
                                accessibilityLabel="Delete notification"
                            >
                                {deleting ? (
                                    <ActivityIndicator size="small" color="#FEE2E2" />
                                ) : (
                                    <Ionicons name="trash-outline" size={18} color="#FEE2E2" />
                                )}
                            </TouchableOpacity>
                        ) : null}
                    </View>
                    <View style={styles.headerTitleRow}>
                        <View style={styles.headerLogoWrap}>
                            <Image source={require('../../assets/logo.png')} style={styles.headerLogo} />
                        </View>
                        <Text style={styles.headerTitle}>Message Details</Text>
                    </View>
                </LinearGradient>
            </Animated.View>

            <ScrollView contentContainerStyle={{ paddingBottom: 40, paddingTop: 18 }}>
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={[styles.iconWrap, { backgroundColor: meta.bg }]}>
                        <Ionicons name={meta.icon} size={30} color={meta.color} />
                    </View>

                    <View style={styles.badgesRow}>
                        <View style={[styles.typeBadge, { backgroundColor: meta.bg }]}>
                            <Text style={[styles.typeBadgeText, { color: meta.color }]}>
                                {meta.label}
                            </Text>
                        </View>
                        <View style={[styles.statusBadge, isRead ? styles.statusRead : styles.statusUnread]}>
                            <Text style={[styles.statusText, isRead ? styles.statusReadText : styles.statusUnreadText]}>
                                {isRead ? 'Read' : 'Unread'}
                            </Text>
                        </View>
                    </View>

                    <Text style={styles.title}>{notification?.title || 'Notification'}</Text>

                    <View style={styles.timeRow}>
                        <Ionicons name="time-outline" size={14} color={colors.muted} />
                        <Text style={styles.time}>
                            {formatNotificationFullDate(notification?.created_at)}
                        </Text>
                    </View>

                    <View style={styles.divider} />

                    <Text style={styles.message}>
                        {notification?.message || 'No message content available.'}
                    </Text>

                    {!canOpenReference && referenceId > 0 ? (
                        <View style={styles.refPill}>
                            <Ionicons name="pricetag-outline" size={14} color={colors.muted} />
                            <Text style={styles.refText}>
                                {meta.label} Reference #{referenceId}
                            </Text>
                        </View>
                    ) : null}

                    {canOpenReference ? (
                        <TouchableOpacity
                            activeOpacity={0.85}
                            style={styles.primaryBtnWrap}
                            onPress={handleOpenReference}
                        >
                            <LinearGradient
                                colors={[colors.primary, colors.primaryLight]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.primaryBtn}
                            >
                                <Text style={styles.primaryBtnText}>{meta.actionLabel}</Text>
                                <Ionicons name="arrow-forward" size={18} color={colors.white} />
                            </LinearGradient>
                        </TouchableOpacity>
                    ) : null}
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
        paddingBottom: 22,
        borderBottomLeftRadius: 30,
        borderBottomRightRadius: 30,
    },
    headerTopBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
    },
    backBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 6,
        paddingHorizontal: 12,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
    },
    headerDeleteBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(239, 68, 68, 0.28)',
        borderWidth: 1,
        borderColor: 'rgba(254, 202, 202, 0.45)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    backBtnText: {
        color: colors.white,
        fontSize: 13,
        fontFamily: fonts.semiBold,
        marginLeft: 6,
    },
    headerTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    headerLogoWrap: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: colors.white,
        padding: 2,
        marginRight: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerLogo: {
        width: '100%',
        height: '100%',
        borderRadius: 8,
        resizeMode: 'contain',
    },
    headerTitle: {
        color: colors.white,
        fontSize: 24,
        fontFamily: fonts.extraBold,
    },

    // Detail Card
    card: {
        backgroundColor: colors.white,
        borderRadius: 22,
        marginHorizontal: 20,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#EBF2FA',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 3,
    },
    iconWrap: {
        width: 64,
        height: 64,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    badgesRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    typeBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 10,
    },
    typeBadgeText: {
        fontSize: 12,
        fontFamily: fonts.bold,
    },
    statusBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 10,
    },
    statusRead: {
        backgroundColor: '#F1F5F9',
    },
    statusUnread: {
        backgroundColor: '#DBEAFE',
    },
    statusText: {
        fontSize: 12,
        fontFamily: fonts.semiBold,
    },
    statusReadText: {
        color: colors.muted,
    },
    statusUnreadText: {
        color: colors.primary,
    },
    title: {
        fontSize: 20,
        fontFamily: fonts.extraBold,
        color: colors.text,
        textAlign: 'center',
        marginBottom: 8,
    },
    timeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginBottom: 20,
    },
    time: {
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.muted,
    },

    divider: {
        width: '100%',
        height: 1,
        backgroundColor: colors.border,
        marginBottom: 20,
    },

    message: {
        fontSize: 15,
        fontFamily: fonts.regular,
        color: colors.text,
        lineHeight: 24,
        textAlign: 'center',
        marginBottom: 18,
    },
    refPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: colors.inputBg,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 16,
    },
    refText: {
        fontSize: 12,
        fontFamily: fonts.semiBold,
        color: colors.muted,
    },
    primaryBtnWrap: {
        width: '100%',
        marginTop: 6,
        borderRadius: 14,
        overflow: 'hidden',
    },
    primaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        paddingHorizontal: 20,
    },
    primaryBtnText: {
        color: colors.white,
        fontSize: 15,
        fontFamily: fonts.bold,
    },
    deleteBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        width: '100%',
        marginTop: 12,
        paddingVertical: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#FECACA',
        backgroundColor: '#FEF2F2',
    },
    deleteBtnText: {
        color: colors.error,
        fontSize: 14,
        fontFamily: fonts.semiBold,
    },
});
