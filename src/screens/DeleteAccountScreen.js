import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

const REMOVED_DATA_ITEMS = [
    'All customer profiles and contact records',
    'All orders, bills, and product catalog items',
    'Service schedules, EMI logs, and AMC contracts',
    'Complaints, notifications, and registered push devices',
    'Your active or trial subscription history',
];

export default function DeleteAccountScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { user, deleteAccount } = useAuth();
    const [confirmText, setConfirmText] = useState('');
    const [deleting, setDeleting] = useState(false);

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 380, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, [fadeAnim, slideAnim]);

    const isConfirmed = confirmText.trim().toUpperCase() === 'DELETE';

    const performDelete = async () => {
        setDeleting(true);
        try {
            await deleteAccount();
        } catch (err) {
            appAlert('Delete Failed', err?.message || 'Unable to delete account right now.', null, { type: 'error' });
        } finally {
            setDeleting(false);
        }
    };

    const handleDeletePress = () => {
        if (deleting) return;
        if (!isConfirmed) {
            appAlert(
                'Confirmation Required',
                'Please type DELETE in the confirmation box below before deleting your account.',
                null,
                { type: 'warning' }
            );
            return;
        }

        appAlert(
            'Delete Account Permanently?',
            'All your store data will be permanently erased and cannot be recovered.',
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete Forever', style: 'destructive', onPress: performDelete },
            ],
            { type: 'danger' }
        );
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <StatusBar style="light" />

            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                <LinearGradient
                    colors={['#991B1B', '#DC2626', '#EF4444']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 14 }]}
                >
                    <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                        <Ionicons name="arrow-back" size={20} color={colors.white} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Delete Account</Text>
                    <Text style={styles.headerSub}>
                        Permanently remove your FilterBook store account and all associated data
                    </Text>
                </LinearGradient>
            </Animated.View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                <View style={styles.warningCard}>
                    <View style={styles.warningIconWrap}>
                        <Ionicons name="warning" size={24} color="#DC2626" />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.warningTitle}>This action cannot be undone</Text>
                        <Text style={styles.warningSub}>
                            Once deleted, your data is permanently wiped and cannot be restored by support.
                        </Text>
                    </View>
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Account Being Deleted</Text>
                    <Text style={styles.accountName}>{user?.store_name || user?.name || 'FilterBook Store'}</Text>
                    {user?.mobile ? <Text style={styles.accountMeta}>Mobile: {user.mobile}</Text> : null}
                    {user?.email ? <Text style={styles.accountMeta}>Email: {user.email}</Text> : null}
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>What Will Be Erased</Text>
                    {REMOVED_DATA_ITEMS.map((item) => (
                        <View key={item} style={styles.bulletRow}>
                            <Ionicons name="close-circle" size={18} color="#EF4444" />
                            <Text style={styles.bulletText}>{item}</Text>
                        </View>
                    ))}
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Confirm Deletion</Text>
                    <Text style={styles.inputHelper}>
                        Type <Text style={{ fontFamily: fonts.extraBold, color: '#DC2626' }}>DELETE</Text> below to enable permanent account deletion.
                    </Text>
                    <TextInput
                        value={confirmText}
                        onChangeText={setConfirmText}
                        placeholder="Type DELETE"
                        placeholderTextColor={colors.muted}
                        autoCapitalize="characters"
                        editable={!deleting}
                        style={[
                            styles.input,
                            isConfirmed && styles.inputMatched,
                        ]}
                    />

                    <TouchableOpacity
                        activeOpacity={0.85}
                        disabled={deleting}
                        onPress={handleDeletePress}
                        style={[
                            styles.deleteBtn,
                            !isConfirmed && styles.deleteBtnMuted,
                        ]}
                    >
                        {deleting ? (
                            <ActivityIndicator size="small" color={colors.white} />
                        ) : (
                            <>
                                <Ionicons name="trash-outline" size={19} color={colors.white} />
                                <Text style={styles.deleteBtnText}>Permanently Delete My Account</Text>
                            </>
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity
                        activeOpacity={0.75}
                        disabled={deleting}
                        onPress={() => navigation.goBack()}
                        style={styles.keepBtn}
                    >
                        <Text style={styles.keepBtnText}>Keep My Account</Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
        paddingHorizontal: 20,
        paddingBottom: 26,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
    },
    backBtn: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    headerTitle: {
        color: colors.white,
        fontSize: 24,
        fontFamily: fonts.extraBold,
    },
    headerSub: {
        color: 'rgba(255,255,255,0.88)',
        fontSize: 13,
        fontFamily: fonts.medium,
        marginTop: 4,
        lineHeight: 19,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 40,
    },
    warningCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 18,
        padding: 15,
        marginBottom: 16,
    },
    warningIconWrap: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: '#FEE2E2',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    warningTitle: {
        fontSize: 15,
        fontFamily: fonts.extraBold,
        color: '#991B1B',
    },
    warningSub: {
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: fonts.medium,
        color: '#B91C1C',
        marginTop: 2,
    },
    card: {
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 18,
        marginBottom: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 3,
    },
    sectionTitle: {
        fontSize: 14.5,
        fontFamily: fonts.extraBold,
        color: colors.text,
        marginBottom: 10,
    },
    accountName: {
        fontSize: 17,
        fontFamily: fonts.bold,
        color: colors.primaryDark,
    },
    accountMeta: {
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 4,
    },
    bulletRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 6,
    },
    bulletText: {
        flex: 1,
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.text,
    },
    inputHelper: {
        fontSize: 13,
        lineHeight: 19,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginBottom: 12,
    },
    input: {
        height: 48,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: colors.border,
        paddingHorizontal: 14,
        fontSize: 15,
        fontFamily: fonts.bold,
        color: colors.text,
        backgroundColor: colors.background,
        marginBottom: 16,
    },
    inputMatched: {
        borderColor: '#EF4444',
        backgroundColor: '#FEF2F2',
    },
    deleteBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 50,
        borderRadius: 14,
        backgroundColor: '#DC2626',
        gap: 8,
    },
    deleteBtnMuted: {
        backgroundColor: '#FCA5A5',
    },
    deleteBtnText: {
        color: colors.white,
        fontSize: 15,
        fontFamily: fonts.bold,
    },
    keepBtn: {
        height: 46,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 10,
        backgroundColor: '#F3F4F6',
    },
    keepBtnText: {
        color: colors.text,
        fontSize: 14,
        fontFamily: fonts.bold,
    },
});
