import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    View,
    Text,
    TextInput,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    Animated,
    KeyboardAvoidingView,
    Platform,
    Alert,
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
import { fetchProfile, updateProfile } from '../services/profileService';

const mapProfileToForm = (profile) => ({
    storeName: profile?.store_name || '',
    fullName: profile?.name || '',
    email: profile?.email || '',
    phone: profile?.mobile || '',
    address: profile?.address || '',
    instagram: profile?.instagram || '',
    facebook: profile?.facebook || '',
});

export default function ManageProfileScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { user: authUser, updateUser, clearSession } = useAuth();

    // Form State
    const [form, setForm] = useState(() => mapProfileToForm(authUser));
    const [initialForm, setInitialForm] = useState(() => mapProfileToForm(authUser));
    const [isActive, setIsActive] = useState(authUser?.is_active !== false);
    const [saving, setSaving] = useState(false);

    // Animation
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    const loadProfile = useCallback(async () => {
        try {
            if (authUser) {
                const mapped = mapProfileToForm(authUser);
                setForm(mapped);
                setInitialForm(mapped);
                if (typeof authUser.is_active === 'boolean') {
                    setIsActive(authUser.is_active);
                }
            }

            const res = await fetchProfile();
            const profile = res?.data;
            if (profile) {
                const mapped = mapProfileToForm(profile);
                setForm(mapped);
                setInitialForm(mapped);
                setIsActive(profile.is_active !== false);
                await updateUser(profile);
            }
        } catch (err) {
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            console.warn('ManageProfile load error:', err?.message || err);
        }
    }, [authUser, clearSession, updateUser]);

    useFocusEffect(
        useCallback(() => {
            loadProfile();
        }, [loadProfile])
    );

    const handleChange = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const handleReset = () => {
        setForm(initialForm);
    };

    const handleSave = async () => {
        if (!form.storeName.trim() || !form.fullName.trim() || !form.email.trim()) {
            Alert.alert('Required Fields', 'Please enter store name, full name, and email address.');
            return;
        }

        setSaving(true);
        try {
            const res = await updateProfile({
                name: form.fullName.trim(),
                store_name: form.storeName.trim(),
                email: form.email.trim(),
                mobile: form.phone.trim(),
                address: form.address.trim(),
                instagram: form.instagram.trim(),
                facebook: form.facebook.trim(),
            });

            if (res?.data) {
                const mapped = mapProfileToForm(res.data);
                setForm(mapped);
                setInitialForm(mapped);
                await updateUser(res.data);
            }

            Alert.alert('Profile Updated', res?.message || 'Your profile has been updated.', [
                { text: 'OK', onPress: () => navigation.goBack() },
            ]);
        } catch (err) {
            if (err?.status === 401) {
                await clearSession();
                return;
            }
            Alert.alert('Update Failed', err?.message || 'Unable to update profile right now.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <StatusBar style="light" />
            <ScrollView
                contentContainerStyle={{ paddingBottom: 40 }}
                showsVerticalScrollIndicator={false}
            >
                {/* --- TOP HEADER / PROFILE CARD --- */}
                <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                    <LinearGradient
                        colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.headerBanner, { paddingTop: insets.top + 10 }]}
                    >
                        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                            <Ionicons name="arrow-back" size={20} color={colors.white} />
                            <Text style={styles.backBtnText}>Back to Profile</Text>
                        </TouchableOpacity>
                    </LinearGradient>

                    <View style={styles.profileCard}>
                        <View style={styles.avatarWrap}>
                            <Ionicons name="person" size={40} color={colors.white} />
                            <View style={styles.cameraIcon}>
                                <Ionicons name="camera" size={14} color={colors.primary} />
                            </View>
                        </View>
                        <Text style={styles.profileName}>{form.storeName || '-'}</Text>
                        <Text style={styles.profileSub}>{form.fullName || '-'}</Text>

                        <View style={styles.statusBadge}>
                            <View style={styles.statusDot} />
                            <Text style={styles.statusText}>{isActive ? 'Active' : 'Inactive'}</Text>
                        </View>

                        {/* Profile Info List */}
                        <View style={styles.infoList}>
                            <View style={styles.infoRow}>
                                <View style={styles.infoIconWrap}>
                                    <Ionicons name="mail-outline" size={18} color="#3B82F6" />
                                </View>
                                <View>
                                    <Text style={styles.infoLabel}>EMAIL</Text>
                                    <Text style={styles.infoValue}>{form.email || '-'}</Text>
                                </View>
                            </View>
                            <View style={styles.infoRow}>
                                <View style={styles.infoIconWrap}>
                                    <Ionicons name="call-outline" size={18} color="#3B82F6" />
                                </View>
                                <View>
                                    <Text style={styles.infoLabel}>MOBILE</Text>
                                    <Text style={styles.infoValue}>{form.phone || '-'}</Text>
                                </View>
                            </View>
                            <View style={styles.infoRow}>
                                <View style={styles.infoIconWrap}>
                                    <Ionicons name="storefront-outline" size={18} color="#3B82F6" />
                                </View>
                                <View>
                                    <Text style={styles.infoLabel}>STORE</Text>
                                    <Text style={styles.infoValue}>{form.storeName || '-'}</Text>
                                </View>
                            </View>
                            <View style={styles.infoRow}>
                                <View style={styles.infoIconWrap}>
                                    <Ionicons name="location-outline" size={18} color="#3B82F6" />
                                </View>
                                <View>
                                    <Text style={styles.infoLabel}>ADDRESS</Text>
                                    <Text style={styles.infoValue}>{form.address || '-'}</Text>
                                </View>
                            </View>
                        </View>
                    </View>
                </Animated.View>

                {/* --- EDIT FORM --- */}
                <Animated.View style={[styles.formCard, { opacity: fadeAnim }]}>
                    <View style={styles.formHeader}>
                        <Ionicons name="person-add-outline" size={20} color={colors.muted} />
                        <View style={{ marginLeft: 10 }}>
                            <Text style={styles.formTitle}>Edit Profile</Text>
                            <Text style={styles.formSub}>Update your personal information & social links</Text>
                        </View>
                    </View>

                    <View style={styles.divider} />
                    <Text style={styles.sectionTitle}>BASIC INFORMATION</Text>

                    {/* Store Name */}
                    <Text style={styles.inputLabel}>Store Name <Text style={styles.required}>*</Text></Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="storefront-outline" size={18} color={colors.muted} />
                        <TextInput
                            style={styles.input}
                            value={form.storeName}
                            onChangeText={(t) => handleChange('storeName', t)}
                        />
                    </View>

                    {/* Full Name */}
                    <Text style={styles.inputLabel}>Full Name <Text style={styles.required}>*</Text></Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="person-outline" size={18} color={colors.muted} />
                        <TextInput
                            style={styles.input}
                            value={form.fullName}
                            onChangeText={(t) => handleChange('fullName', t)}
                        />
                    </View>

                    {/* Email */}
                    <Text style={styles.inputLabel}>Email Address <Text style={styles.required}>*</Text></Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="mail-outline" size={18} color={colors.muted} />
                        <TextInput
                            style={styles.input}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            value={form.email}
                            onChangeText={(t) => handleChange('email', t)}
                        />
                    </View>

                    {/* Phone */}
                    <Text style={styles.inputLabel}>Mobile Number</Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="call-outline" size={18} color={colors.muted} />
                        <TextInput
                            style={styles.input}
                            keyboardType="phone-pad"
                            value={form.phone}
                            onChangeText={(t) => handleChange('phone', t)}
                        />
                    </View>

                    {/* Address */}
                    <Text style={styles.inputLabel}>Store Address</Text>
                    <View style={[styles.inputBox, { height: 80, alignItems: 'flex-start', paddingTop: 12 }]}>
                        <Ionicons name="location-outline" size={18} color={colors.muted} style={{ marginTop: 2 }} />
                        <TextInput
                            style={[styles.input, { height: '100%' }]}
                            multiline
                            textAlignVertical="top"
                            value={form.address}
                            onChangeText={(t) => handleChange('address', t)}
                        />
                    </View>

                    <View style={styles.divider} />
                    <Text style={styles.sectionTitle}>SOCIAL LINKS</Text>

                    {/* Instagram */}
                    <Text style={styles.inputLabel}>Instagram</Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="logo-instagram" size={18} color={colors.muted} />
                        <TextInput
                            style={styles.input}
                            placeholder="https://instagram.com/yourpage"
                            placeholderTextColor="#9FB0C5"
                            autoCapitalize="none"
                            value={form.instagram}
                            onChangeText={(t) => handleChange('instagram', t)}
                        />
                    </View>

                    {/* Facebook */}
                    <Text style={styles.inputLabel}>Facebook</Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="logo-facebook" size={18} color={colors.muted} />
                        <TextInput
                            style={styles.input}
                            placeholder="https://facebook.com/yourpage"
                            placeholderTextColor="#9FB0C5"
                            autoCapitalize="none"
                            value={form.facebook}
                            onChangeText={(t) => handleChange('facebook', t)}
                        />
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.actionRow}>
                        <TouchableOpacity style={styles.resetBtn} onPress={handleReset} disabled={saving}>
                            <Ionicons name="refresh-outline" size={18} color={colors.muted} />
                            <Text style={styles.resetBtnText}>Reset</Text>
                        </TouchableOpacity>

                        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
                            {saving ? (
                                <ActivityIndicator size="small" color={colors.white} />
                            ) : (
                                <>
                                    <Ionicons name="checkmark-outline" size={18} color={colors.white} />
                                    <Text style={styles.saveBtnText}>Save Changes</Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </View>

                </Animated.View>

            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header Banner
    headerBanner: {
        paddingHorizontal: 20,
        paddingBottom: 80, // Big padding to allow card overlap
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    backBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        paddingVertical: 6,
        paddingHorizontal: 12,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
    },
    backBtnText: { color: colors.white, fontSize: 13, fontFamily: fonts.semiBold, marginLeft: 6 },

    // Profile Card
    profileCard: {
        backgroundColor: colors.white,
        marginHorizontal: 20,
        marginTop: -60, // Overlap the header
        borderRadius: 20,
        padding: 20,
        alignItems: 'center',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
        elevation: 5,
    },
    avatarWrap: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#3B82F6',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
        borderWidth: 3,
        borderColor: colors.white,
        shadowColor: '#3B82F6',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
    },
    cameraIcon: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        backgroundColor: colors.white,
        width: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    profileName: { fontSize: 20, fontFamily: fonts.extraBold, color: colors.text },
    profileSub: { fontSize: 13, fontFamily: fonts.medium, color: colors.muted, marginTop: 2 },

    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
        marginTop: 10,
        marginBottom: 20,
    },
    statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981', marginRight: 6 },
    statusText: { fontSize: 11, fontFamily: fonts.bold, color: '#10B981' },

    // Info List inside Profile Card
    infoList: { width: '100%', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 16 },
    infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    infoIconWrap: {
        width: 36, height: 36, borderRadius: 10,
        backgroundColor: '#EFF6FF', // Light blue
        alignItems: 'center', justifyContent: 'center', marginRight: 12,
    },
    infoLabel: { fontSize: 10, fontFamily: fonts.bold, color: colors.muted, letterSpacing: 0.5 },
    infoValue: { fontSize: 13, fontFamily: fonts.semiBold, color: colors.text, marginTop: 2 },

    // Form Card
    formCard: {
        backgroundColor: colors.white,
        marginHorizontal: 20,
        marginTop: 20,
        borderRadius: 20,
        padding: 20,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 3,
    },
    formHeader: { flexDirection: 'row', alignItems: 'center' },
    formTitle: { fontSize: 16, fontFamily: fonts.bold, color: colors.text },
    formSub: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted, marginTop: 2 },

    divider: { height: 1, backgroundColor: colors.border, marginVertical: 20 },
    sectionTitle: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, letterSpacing: 0.5, marginBottom: 16 },

    inputLabel: { fontSize: 12, fontFamily: fonts.semiBold, color: colors.text, marginBottom: 6 },
    required: { color: '#EF4444' },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.background,
        borderRadius: 10,
        paddingHorizontal: 12,
        height: 48,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    input: {
        flex: 1,
        fontSize: 14,
        fontFamily: fonts.medium,
        color: colors.text,
        marginLeft: 10,
        height: '100%',
    },

    // Action Buttons
    actionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 10 },
    resetBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: 16, height: 44, borderRadius: 10,
        borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white,
    },
    resetBtnText: { fontSize: 13, fontFamily: fonts.bold, color: colors.muted, marginLeft: 6 },

    saveBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: 20, height: 44, borderRadius: 10,
        backgroundColor: colors.primary,
        shadowColor: colors.primary, shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2, shadowRadius: 6, elevation: 4,
    },
    saveBtnText: { fontSize: 13, fontFamily: fonts.bold, color: colors.white, marginLeft: 6 },
});