import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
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
import { fetchNotificationSettings, saveNotificationSettings } from '../services/notificationService';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

const CATEGORIES = [
    {
        key: 'service_notification_time',
        title: 'Service Notifications',
        subtitle: 'Due today, upcoming tomorrow & overdue jobs',
        icon: 'construct-outline',
        color: '#059669',
        bg: '#ECFDF5',
    },
    {
        key: 'emi_notification_time',
        title: 'EMI Notifications',
        subtitle: 'Installment due today, tomorrow & overdue alerts',
        icon: 'card-outline',
        color: '#7C3AED',
        bg: '#F5F3FF',
    },
    {
        key: 'amc_notification_time',
        title: 'AMC Contract Notifications',
        subtitle: 'AMC expiry alerts & overdue contract renewals',
        icon: 'shield-checkmark-outline',
        color: '#0284C7',
        bg: '#E0F2FE',
    },
    {
        key: 'plan_notification_time',
        title: 'Plan Expiry Notifications',
        subtitle: '7-day expiry countdown & plan renewal reminders',
        icon: 'sparkles-outline',
        color: '#D97706',
        bg: '#FEF3C7',
    },
];

const PRESET_TIMES = [
    { label: '08:00 AM', value: '08:00' },
    { label: '09:00 AM', value: '09:00' },
    { label: '10:00 AM', value: '10:00' },
    { label: '12:00 PM', value: '12:00' },
    { label: '02:00 PM', value: '14:00' },
    { label: '04:00 PM', value: '16:00' },
    { label: '06:00 PM', value: '18:00' },
    { label: '08:00 PM', value: '20:00' },
];

function parse24HourTime(value) {
    const match = String(value || '09:00').trim().match(/^(\d{1,2}):(\d{2})/);
    const hour24 = match ? Math.min(23, Math.max(0, Number(match[1]))) : 9;
    const minute = match ? Math.min(59, Math.max(0, Number(match[2]))) : 0;
    const period = hour24 >= 12 ? 'PM' : 'AM';
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return { hour24, hour12, minute, period };
}

function to24HourString(hour12, minute, period) {
    let h = Number(hour12) % 12;
    if (period === 'PM') h += 12;
    return `${String(h).padStart(2, '0')}:${String(Number(minute)).padStart(2, '0')}`;
}

function format12HourString(value24) {
    const { hour12, minute, period } = parse24HourTime(value24);
    return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
}

export default function NotificationSettingsScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { clearSession } = useAuth();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [enabled, setEnabled] = useState(true);
    const [serverTimeLabel, setServerTimeLabel] = useState('');
    const [times, setTimes] = useState({
        service_notification_time: '09:00',
        emi_notification_time: '09:00',
        amc_notification_time: '09:00',
        plan_notification_time: '09:00',
    });

    // Modal Picker State
    const [editingCategory, setEditingCategory] = useState(null);
    const [draftHour12, setDraftHour12] = useState(9);
    const [draftMinute, setDraftMinute] = useState(0);
    const [draftPeriod, setDraftPeriod] = useState('AM');

    const loadSettings = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetchNotificationSettings();
            const data = res?.data || {};
            const base = data.notification_time || '09:00';
            setTimes({
                service_notification_time: data.service_notification_time || base,
                emi_notification_time: data.emi_notification_time || base,
                amc_notification_time: data.amc_notification_time || base,
                plan_notification_time: data.plan_notification_time || base,
            });
            setEnabled(Number(data.notifications_enabled ?? 1) !== 0);
            if (data.server_time_12h) {
                setServerTimeLabel(`${data.server_time_12h} IST`);
            }
        } catch (err) {
            if (err?.isStaleSession) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to load notification settings.');
        } finally {
            setLoading(false);
        }
    }, [clearSession]);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    const openPickerForCategory = (cat) => {
        const currentVal = times[cat.key] || '09:00';
        const parsed = parse24HourTime(currentVal);
        setDraftHour12(parsed.hour12);
        setDraftMinute(parsed.minute);
        setDraftPeriod(parsed.period);
        setEditingCategory(cat);
    };

    const draft24h = to24HourString(draftHour12, draftMinute, draftPeriod);
    const draft12h = format12HourString(draft24h);

    const stepHour = (delta) => {
        setDraftHour12((prev) => {
            const next = prev + delta;
            if (next > 12) return 1;
            if (next < 1) return 12;
            return next;
        });
    };

    const stepMinute = (delta) => {
        setDraftMinute((prev) => (prev + delta + 60) % 60);
    };

    const applyPresetToDraft = (val24) => {
        const parsed = parse24HourTime(val24);
        setDraftHour12(parsed.hour12);
        setDraftMinute(parsed.minute);
        setDraftPeriod(parsed.period);
    };

    const applyDraftToEditingCategory = () => {
        if (!editingCategory) return;
        setTimes((prev) => ({
            ...prev,
            [editingCategory.key]: draft24h,
        }));
        setEditingCategory(null);
    };

    const applyDraftToAllCategories = () => {
        setTimes({
            service_notification_time: draft24h,
            emi_notification_time: draft24h,
            amc_notification_time: draft24h,
            plan_notification_time: draft24h,
        });
        setEditingCategory(null);
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const res = await saveNotificationSettings({
                ...times,
                notification_time: times.service_notification_time,
                notifications_enabled: enabled ? 1 : 0,
            });
            const data = res?.data || {};
            if (data.server_time_12h) {
                setServerTimeLabel(`${data.server_time_12h} IST`);
            }
            const summaryLines = CATEGORIES.map(
                (c) => `• ${c.title}: ${format12HourString(times[c.key])}`
            ).join('\n');

            appAlert(
                'Schedule Saved',
                enabled
                    ? `Daily IST notification times saved:\n\n${summaryLines}`
                    : 'Daily scheduled notifications are paused. Real-time complaint notifications remain active.'
            );
        } catch (err) {
            if (err?.isStaleSession) return;
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            appAlert('Error', err?.message || 'Unable to save notification settings.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            <LinearGradient
                colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.header, { paddingTop: insets.top + 14 }]}
            >
                <View style={styles.headerTopRow}>
                    <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                        <Ionicons name="arrow-back" size={20} color={colors.white} />
                    </TouchableOpacity>
                    <View style={styles.tzPill}>
                        <Ionicons name="time-outline" size={14} color={colors.white} />
                        <Text style={styles.tzPillText}>
                            {serverTimeLabel ? serverTimeLabel : 'IST (Asia/Kolkata)'}
                        </Text>
                    </View>
                </View>

                <Text style={styles.headerTitle}>Notification Settings</Text>
                <Text style={styles.headerSubtitle}>
                    Set separate daily alert times for Service, EMI, AMC & Plan reminders
                </Text>
            </LinearGradient>

            {loading ? (
                <View style={styles.loaderBox}>
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text style={styles.loaderText}>Loading notification schedule...</Text>
                </View>
            ) : (
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 28 }]}
                >
                    {/* Master Switch */}
                    <View style={styles.masterCard}>
                        <View style={styles.switchIconWrap}>
                            <Ionicons name="notifications-outline" size={22} color={colors.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.masterTitle}>Daily Reminder Schedule</Text>
                            <Text style={styles.masterSub}>
                                Pause or enable automatic daily push alerts on this account
                            </Text>
                        </View>
                        <Switch
                            value={enabled}
                            onValueChange={setEnabled}
                            trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                            thumbColor={enabled ? colors.primary : '#F8FAFC'}
                        />
                    </View>

                    {/* Per-Category Schedule Cards */}
                    <View style={[styles.sectionWrap, !enabled && styles.muted]}>
                        <Text style={styles.sectionLabel}>Alert Start Time By Category</Text>

                        {CATEGORIES.map((cat) => {
                            const formattedTime = format12HourString(times[cat.key]);
                            return (
                                <TouchableOpacity
                                    key={cat.key}
                                    activeOpacity={0.82}
                                    style={styles.catCard}
                                    onPress={() => openPickerForCategory(cat)}
                                >
                                    <View style={[styles.catIconBox, { backgroundColor: cat.bg }]}>
                                        <Ionicons name={cat.icon} size={22} color={cat.color} />
                                    </View>

                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.catTitle}>{cat.title}</Text>
                                        <Text style={styles.catSub}>{cat.subtitle}</Text>
                                    </View>

                                    <View style={[styles.timeBadge, { backgroundColor: cat.bg }]}>
                                        <Ionicons name="time-outline" size={14} color={cat.color} />
                                        <Text style={[styles.timeBadgeText, { color: cat.color }]}>
                                            {formattedTime}
                                        </Text>
                                        <Ionicons name="chevron-forward" size={14} color={cat.color} />
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    <View style={styles.infoBox}>
                        <Ionicons name="information-circle-outline" size={20} color={colors.primary} style={{ marginTop: 1 }} />
                        <Text style={styles.infoText}>
                            Tap any notification type above to customize its daily IST start time (for example: Service at 09:00 AM and EMI at 12:00 PM).
                        </Text>
                    </View>

                    <TouchableOpacity
                        activeOpacity={0.85}
                        style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                        disabled={saving}
                        onPress={handleSave}
                    >
                        {saving ? (
                            <ActivityIndicator size="small" color={colors.white} />
                        ) : (
                            <>
                                <Ionicons name="checkmark-circle-outline" size={20} color={colors.white} />
                                <Text style={styles.saveBtnText}>Save Notification Times</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            )}

            {/* Modal Time Picker Sheet */}
            <Modal
                visible={Boolean(editingCategory)}
                transparent
                animationType="fade"
                onRequestClose={() => setEditingCategory(null)}
            >
                <Pressable style={styles.modalBackdrop} onPress={() => setEditingCategory(null)}>
                    <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
                        <View style={styles.modalTopRow}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                <View style={[styles.catIconBox, { width: 38, height: 38, borderRadius: 11, backgroundColor: editingCategory?.bg || '#EFF6FF' }]}>
                                    <Ionicons
                                        name={editingCategory?.icon || 'time-outline'}
                                        size={19}
                                        color={editingCategory?.color || colors.primary}
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.modalTitle} numberOfLines={1}>
                                        {editingCategory?.title || 'Set Notification Time'}
                                    </Text>
                                    <Text style={styles.modalSub}>Runs daily in IST (Asia/Kolkata)</Text>
                                </View>
                            </View>
                            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setEditingCategory(null)}>
                                <Ionicons name="close" size={20} color={colors.muted} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.previewRow}>
                            <Text style={styles.previewTime}>{draft12h}</Text>
                            <View style={styles.amPmRow}>
                                {['AM', 'PM'].map((p) => {
                                    const active = draftPeriod === p;
                                    return (
                                        <TouchableOpacity
                                            key={p}
                                            activeOpacity={0.8}
                                            style={[styles.amPmBtn, active && styles.amPmBtnActive]}
                                            onPress={() => setDraftPeriod(p)}
                                        >
                                            <Text style={[styles.amPmText, active && styles.amPmTextActive]}>{p}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={styles.stepperRow}>
                            <View style={styles.stepperBox}>
                                <Text style={styles.stepperLabel}>Hour</Text>
                                <View style={styles.stepperControls}>
                                    <TouchableOpacity style={styles.stepIconBtn} onPress={() => stepHour(-1)}>
                                        <Ionicons name="remove" size={18} color={colors.primary} />
                                    </TouchableOpacity>
                                    <Text style={styles.stepVal}>{String(draftHour12).padStart(2, '0')}</Text>
                                    <TouchableOpacity style={styles.stepIconBtn} onPress={() => stepHour(1)}>
                                        <Ionicons name="add" size={18} color={colors.primary} />
                                    </TouchableOpacity>
                                </View>
                            </View>

                            <Text style={styles.colonText}>:</Text>

                            <View style={styles.stepperBox}>
                                <Text style={styles.stepperLabel}>Minute</Text>
                                <View style={styles.stepperControls}>
                                    <TouchableOpacity style={styles.stepIconBtn} onPress={() => stepMinute(-5)}>
                                        <Ionicons name="remove" size={18} color={colors.primary} />
                                    </TouchableOpacity>
                                    <Text style={styles.stepVal}>{String(draftMinute).padStart(2, '0')}</Text>
                                    <TouchableOpacity style={styles.stepIconBtn} onPress={() => stepMinute(5)}>
                                        <Ionicons name="add" size={18} color={colors.primary} />
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>

                        <Text style={styles.presetHeading}>Quick Presets</Text>
                        <View style={styles.presetsGrid}>
                            {PRESET_TIMES.map((preset) => {
                                const isActive = draft24h === preset.value;
                                return (
                                    <TouchableOpacity
                                        key={preset.value}
                                        activeOpacity={0.8}
                                        style={[styles.presetChip, isActive && styles.presetChipActive]}
                                        onPress={() => applyPresetToDraft(preset.value)}
                                    >
                                        <Text style={[styles.presetText, isActive && styles.presetTextActive]}>
                                            {preset.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={styles.modalBtnRow}>
                            <TouchableOpacity
                                activeOpacity={0.8}
                                style={styles.applyAllBtn}
                                onPress={applyDraftToAllCategories}
                            >
                                <Text style={styles.applyAllText}>Apply to All</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                activeOpacity={0.85}
                                style={styles.applySingleBtn}
                                onPress={applyDraftToEditingCategory}
                            >
                                <Text style={styles.applySingleText}>Set Time</Text>
                            </TouchableOpacity>
                        </View>
                    </Pressable>
                </Pressable>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
        paddingHorizontal: 20,
        paddingBottom: 24,
        borderBottomLeftRadius: 30,
        borderBottomRightRadius: 30,
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    backBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    tzPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.18)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
    },
    tzPillText: {
        color: colors.white,
        fontSize: 12,
        fontFamily: fonts.semiBold,
    },
    headerTitle: {
        color: colors.white,
        fontSize: 24,
        fontFamily: fonts.bold,
    },
    headerSubtitle: {
        color: 'rgba(255,255,255,0.88)',
        fontSize: 13,
        fontFamily: fonts.medium,
        marginTop: 4,
        lineHeight: 18,
    },
    loaderBox: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
    loaderText: {
        color: colors.muted,
        fontSize: 13,
        fontFamily: fonts.medium,
    },
    scrollContent: {
        padding: 18,
        gap: 14,
    },
    masterCard: {
        backgroundColor: colors.surface,
        borderRadius: 20,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    switchIconWrap: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    masterTitle: {
        fontSize: 15,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    masterSub: {
        fontSize: 12,
        fontFamily: fonts.regular,
        color: colors.muted,
        marginTop: 2,
        lineHeight: 16,
    },
    sectionWrap: {
        gap: 10,
    },
    muted: {
        opacity: 0.52,
    },
    sectionLabel: {
        fontSize: 12,
        fontFamily: fonts.bold,
        color: colors.muted,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        marginLeft: 4,
        marginTop: 2,
    },
    catCard: {
        backgroundColor: colors.surface,
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        borderColor: colors.border,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 2,
    },
    catIconBox: {
        width: 44,
        height: 44,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
    },
    catTitle: {
        fontSize: 14.5,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    catSub: {
        fontSize: 11.5,
        fontFamily: fonts.regular,
        color: colors.muted,
        marginTop: 2,
        lineHeight: 15,
    },
    timeBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderRadius: 12,
    },
    timeBadgeText: {
        fontSize: 12.5,
        fontFamily: fonts.bold,
    },
    infoBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        backgroundColor: '#EFF6FF',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        marginTop: 2,
    },
    infoText: {
        flex: 1,
        fontSize: 12.5,
        fontFamily: fonts.medium,
        color: '#1E40AF',
        lineHeight: 18,
    },
    saveBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: colors.primary,
        borderRadius: 16,
        paddingVertical: 15,
        marginTop: 2,
    },
    saveBtnText: {
        color: colors.white,
        fontSize: 15,
        fontFamily: fonts.bold,
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.56)',
        justifyContent: 'center',
        padding: 20,
    },
    modalCard: {
        backgroundColor: colors.white,
        borderRadius: 24,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
    },
    modalTitle: {
        fontSize: 15.5,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    modalSub: {
        fontSize: 11.5,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 1,
    },
    modalCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    previewRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    previewTime: {
        fontSize: 28,
        fontFamily: fonts.bold,
        color: colors.primary,
    },
    amPmRow: {
        flexDirection: 'row',
        gap: 6,
    },
    amPmBtn: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 11,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: colors.border,
    },
    amPmBtnActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    amPmText: {
        fontSize: 13,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    amPmTextActive: {
        color: colors.white,
    },
    stepperRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 14,
        gap: 8,
    },
    stepperBox: {
        flex: 1,
        backgroundColor: '#F8FAFC',
        borderRadius: 14,
        padding: 11,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
    },
    stepperLabel: {
        fontSize: 11,
        fontFamily: fonts.semiBold,
        color: colors.muted,
        marginBottom: 6,
    },
    stepperControls: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
    },
    stepIconBtn: {
        width: 32,
        height: 32,
        borderRadius: 9,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    stepVal: {
        fontSize: 20,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    colonText: {
        fontSize: 22,
        fontFamily: fonts.bold,
        color: colors.muted,
        marginTop: 16,
    },
    presetHeading: {
        fontSize: 11.5,
        fontFamily: fonts.bold,
        color: colors.muted,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginTop: 16,
        marginBottom: 8,
    },
    presetsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    presetChip: {
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: colors.border,
    },
    presetChipActive: {
        backgroundColor: '#EFF6FF',
        borderColor: colors.primary,
    },
    presetText: {
        fontSize: 12,
        fontFamily: fonts.semiBold,
        color: colors.muted,
    },
    presetTextActive: {
        color: colors.primary,
    },
    modalBtnRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 18,
    },
    applyAllBtn: {
        flex: 1,
        paddingVertical: 13,
        borderRadius: 13,
        borderWidth: 1,
        borderColor: colors.primary,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
    },
    applyAllText: {
        color: colors.primary,
        fontSize: 13.5,
        fontFamily: fonts.bold,
    },
    applySingleBtn: {
        flex: 1,
        paddingVertical: 13,
        borderRadius: 13,
        backgroundColor: colors.primary,
        alignItems: 'center',
    },
    applySingleText: {
        color: colors.white,
        fontSize: 13.5,
        fontFamily: fonts.bold,
    },
});
