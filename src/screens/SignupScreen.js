import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Header from '../components/Header';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { appAlert } from '../context/AlertContext';
import { useAuth } from '../context/AuthContext';

const COUNTRY_CODE = '+91';
const PHONE_LENGTH = 10;

export default function SignupScreen({ navigation }) {
    const { sendRegisterOtp } = useAuth();
    const [form, setForm] = useState({ name: '', email: '', phone: '' });
    const [errors, setErrors] = useState({});
    const [focusedField, setFocusedField] = useState(null);
    const [agree, setAgree] = useState(false);
    const [loading, setLoading] = useState(false);

    const [cardSlide] = useState(() => new Animated.Value(60));
    const [cardFade] = useState(() => new Animated.Value(0));
    const [buttonScale] = useState(() => new Animated.Value(1));
    const [checkboxScale] = useState(() => new Animated.Value(1));

    useEffect(() => {
        Animated.parallel([
            Animated.spring(cardSlide, { toValue: 0, friction: 8, tension: 45, useNativeDriver: true }),
            Animated.timing(cardFade, { toValue: 1, duration: 420, useNativeDriver: true }),
        ]).start();
    }, [cardFade, cardSlide]);

    const setField = (key, value) => {
        setForm((p) => ({ ...p, [key]: value }));
        setErrors((p) => {
            if (!p[key] && !p.submit) return p;
            const next = { ...p };
            delete next[key];
            delete next.submit;
            return next;
        });
    };

    const validate = () => {
        const e = {};
        if (form.name.trim().length < 2) e.name = 'Enter your full name (min 2 characters)';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Enter a valid email address';
        if (!/^\d+$/.test(form.phone) || form.phone.length !== PHONE_LENGTH)
            e.phone = `Enter a valid ${PHONE_LENGTH}-digit mobile number`;
        if (!agree) e.agree = 'Please accept the Terms & Privacy Policy to continue';
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const handleSignup = async () => {
        if (loading || !validate()) return;
        setLoading(true);
        try {
            const name = form.name.trim();
            const email = form.email.trim();
            const res = await sendRegisterOtp({
                name,
                store_name: name,
                email,
                mobile: form.phone,
            });
            navigation.navigate('OtpVerify', {
                phone: form.phone,
                name,
                email,
                store_name: name,
                maskedMobile: res?.masked_mobile || '',
                flow: 'signup',
            });
        } catch (err) {
            const msg = err.message || 'Unable to send OTP. Please try again.';
            if (msg.toLowerCase().includes('email')) {
                setErrors((p) => ({ ...p, email: msg }));
            } else if (msg.toLowerCase().includes('mobile')) {
                setErrors((p) => ({ ...p, phone: msg }));
            } else {
                setErrors((p) => ({ ...p, submit: msg }));
            }
        } finally {
            setLoading(false);
        }
    };

    const toggleAgree = () => {
        Animated.sequence([
            Animated.timing(checkboxScale, { toValue: 0.82, duration: 75, useNativeDriver: true }),
            Animated.spring(checkboxScale, { toValue: 1, friction: 3, useNativeDriver: true }),
        ]).start();
        setAgree((prev) => {
            const nextVal = !prev;
            if (nextVal) {
                setErrors((e) => {
                    if (!e.agree) return e;
                    const copy = { ...e };
                    delete copy.agree;
                    return copy;
                });
            }
            return nextVal;
        });
    };

    const showPolicyPreview = (kind) => {
        if (kind === 'terms') {
            appAlert(
                'Terms of Service',
                'FilterBook provides digital business record-keeping for RO service stores, including customers, orders, service reminders, EMIs, and AMCs. You are responsible for the accuracy of your store records and compliance with local notifications.'
            );
            return;
        }
        appAlert(
            'Privacy Policy',
            'Your store profile, customer records, and device notification tokens are stored securely by Vision Technolabs to power your FilterBook dashboard, OTP login, and reminders.'
        );
    };

    const boxStyle = (field) => [
        styles.inputBox,
        focusedField === field && styles.inputFocused,
        !!errors[field] && styles.inputError,
    ];
    const iconColor = (field) => (focusedField === field ? colors.primary : colors.muted);
    const isPhoneComplete = form.phone.length === PHONE_LENGTH;

    const onPressIn = () => Animated.spring(buttonScale, { toValue: 0.97, useNativeDriver: true }).start();
    const onPressOut = () => Animated.spring(buttonScale, { toValue: 1, friction: 4, useNativeDriver: true }).start();

    return (
        <View style={styles.flex}>
            <StatusBar style="light" />
            <KeyboardAwareScrollView
                containerStyle={styles.flex}
                contentContainerStyle={styles.scroll}
                extraScrollSpace={28}
                showsVerticalScrollIndicator={false}
            >
                <Header
                    onBack={() => navigation.goBack()}
                    badgeText="Free Trial Included"
                    subtitle="Set up your digital RO store ledger"
                />

                <Animated.View
                    style={[styles.card, { opacity: cardFade, transform: [{ translateY: cardSlide }] }]}
                >
                    <View style={styles.sheetHandle} />

                    <View style={styles.pillBadge}>
                        <Ionicons name="sparkles" size={14} color={colors.primary} />
                        <Text style={styles.pillBadgeText}>Quick Store Setup</Text>
                    </View>

                    <Text style={styles.title}>Create account</Text>
                    <Text style={styles.subtitle}>
                        Join FilterBook to automate service reminders, EMIs, AMC tracking, and billing.
                    </Text>

                    <View style={styles.formSection}>
                        <Text style={styles.label}>Full Name</Text>
                        <View style={boxStyle('name')}>
                            <Ionicons name="person-outline" size={19} color={iconColor('name')} style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder="Enter your full name"
                                placeholderTextColor="#94A8BF"
                                autoCapitalize="words"
                                value={form.name}
                                onChangeText={(t) => setField('name', t)}
                                onFocus={() => setFocusedField('name')}
                                onBlur={() => setFocusedField(null)}
                            />
                            {form.name.trim().length >= 2 ? (
                                <Ionicons name="checkmark-circle" size={19} color={colors.success} />
                            ) : null}
                        </View>
                        {errors.name ? (
                            <View style={styles.errorRow}>
                                <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                                <Text style={styles.error}>{errors.name}</Text>
                            </View>
                        ) : null}

                        <Text style={[styles.label, styles.gap]}>Email Address</Text>
                        <View style={boxStyle('email')}>
                            <Ionicons name="mail-outline" size={19} color={iconColor('email')} style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder="you@example.com"
                                placeholderTextColor="#94A8BF"
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoCorrect={false}
                                value={form.email}
                                onChangeText={(t) => setField('email', t)}
                                onFocus={() => setFocusedField('email')}
                                onBlur={() => setFocusedField(null)}
                            />
                            {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) ? (
                                <Ionicons name="checkmark-circle" size={19} color={colors.success} />
                            ) : null}
                        </View>
                        {errors.email ? (
                            <View style={styles.errorRow}>
                                <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                                <Text style={styles.error}>{errors.email}</Text>
                            </View>
                        ) : null}

                        <View style={[styles.labelRow, styles.gap]}>
                            <Text style={[styles.label, { marginBottom: 0 }]}>Mobile Number</Text>
                            {form.phone.length > 0 ? (
                                <Text style={[styles.countText, isPhoneComplete && styles.countDone]}>
                                    {form.phone.length}/{PHONE_LENGTH} digits
                                </Text>
                            ) : null}
                        </View>
                        <View style={boxStyle('phone')}>
                            <View style={styles.countryPill}>
                                <Ionicons name="call-outline" size={16} color={iconColor('phone')} />
                                <Text style={styles.prefix}>{COUNTRY_CODE}</Text>
                            </View>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter 10-digit number"
                                placeholderTextColor="#94A8BF"
                                keyboardType="number-pad"
                                maxLength={PHONE_LENGTH}
                                value={form.phone}
                                onChangeText={(t) => setField('phone', t.replace(/\D/g, ''))}
                                onFocus={() => setFocusedField('phone')}
                                onBlur={() => setFocusedField(null)}
                            />
                            {form.phone.length > 0 ? (
                                <TouchableOpacity
                                    onPress={() => setField('phone', '')}
                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                >
                                    {isPhoneComplete ? (
                                        <Ionicons name="checkmark-circle" size={19} color={colors.success} />
                                    ) : (
                                        <Ionicons name="close-circle" size={18} color="#9FB0C5" />
                                    )}
                                </TouchableOpacity>
                            ) : null}
                        </View>
                        {errors.phone ? (
                            <View style={styles.errorRow}>
                                <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                                <Text style={styles.error}>{errors.phone}</Text>
                            </View>
                        ) : null}
                    </View>

                    <TouchableOpacity
                        style={[styles.agreeCard, !!errors.agree && styles.agreeCardErr]}
                        activeOpacity={0.8}
                        onPress={toggleAgree}
                    >
                        <Animated.View
                            style={[
                                styles.checkbox,
                                agree && styles.checkboxOn,
                                { transform: [{ scale: checkboxScale }] },
                            ]}
                        >
                            {agree ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
                        </Animated.View>
                        <Text style={styles.agreeText}>
                            I agree to the{' '}
                            <Text style={styles.link} onPress={() => showPolicyPreview('terms')}>
                                Terms of Service
                            </Text>{' '}
                            &{' '}
                            <Text style={styles.link} onPress={() => showPolicyPreview('privacy')}>
                                Privacy Policy
                            </Text>
                        </Text>
                    </TouchableOpacity>
                    {errors.agree ? (
                        <View style={styles.errorRow}>
                            <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                            <Text style={styles.error}>{errors.agree}</Text>
                        </View>
                    ) : null}
                    {errors.submit ? (
                        <View style={styles.errorRow}>
                            <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                            <Text style={styles.error}>{errors.submit}</Text>
                        </View>
                    ) : null}

                    <Animated.View style={{ transform: [{ scale: buttonScale }], marginTop: 22 }}>
                        <TouchableOpacity
                            activeOpacity={0.92}
                            disabled={loading}
                            onPress={handleSignup}
                            onPressIn={onPressIn}
                            onPressOut={onPressOut}
                        >
                            <LinearGradient
                                colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={[styles.button, styles.shadow]}
                            >
                                {loading ? (
                                    <ActivityIndicator size="small" color={colors.white} />
                                ) : (
                                    <View style={styles.btnContent}>
                                        <Text style={styles.buttonText}>Create Account & Send OTP</Text>
                                        <Ionicons name="arrow-forward" size={18} color={colors.white} />
                                    </View>
                                )}
                            </LinearGradient>
                        </TouchableOpacity>
                    </Animated.View>

                    <TouchableOpacity
                        activeOpacity={0.82}
                        style={styles.switchCard}
                        onPress={() => navigation.navigate('Login')}
                    >
                        <View style={{ flex: 1 }}>
                            <Text style={styles.switchCaption}>Already registered?</Text>
                            <Text style={styles.switchAction}>Log in to your store</Text>
                        </View>
                        <View style={styles.switchIconCircle}>
                            <Ionicons name="arrow-forward" size={17} color={colors.primary} />
                        </View>
                    </TouchableOpacity>
                </Animated.View>
            </KeyboardAwareScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.white },
    scroll: { flexGrow: 1, backgroundColor: '#04214A' },
    card: {
        flex: 1,
        marginTop: -28,
        backgroundColor: colors.white,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        paddingHorizontal: 24,
        paddingTop: 14,
        paddingBottom: 36,
    },
    sheetHandle: {
        alignSelf: 'center',
        width: 42,
        height: 4.5,
        borderRadius: 3,
        backgroundColor: '#DCE8F7',
        marginBottom: 18,
    },
    pillBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#D6E7FF',
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderRadius: 999,
        marginBottom: 12,
    },
    pillBadgeText: {
        fontSize: 12,
        fontFamily: fonts.bold,
        color: colors.primary,
    },
    title: {
        fontSize: 27,
        fontFamily: fonts.extraBold,
        color: colors.text,
        letterSpacing: -0.2,
    },
    subtitle: {
        fontSize: 13.5,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 6,
        lineHeight: 20,
    },
    formSection: {
        marginTop: 20,
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    label: {
        fontSize: 13,
        fontFamily: fonts.bold,
        color: colors.text,
        marginBottom: 8,
    },
    gap: { marginTop: 15 },
    countText: {
        fontSize: 11.5,
        fontFamily: fonts.semiBold,
        color: colors.muted,
    },
    countDone: { color: colors.success },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 54,
        paddingHorizontal: 13,
        borderRadius: 15,
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
    },
    inputFocused: {
        borderColor: colors.primary,
        backgroundColor: colors.white,
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 2,
    },
    inputError: {
        borderColor: colors.error,
        backgroundColor: '#FFF9F9',
    },
    icon: { marginRight: 10 },
    countryPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#E9F2FD',
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 10,
        marginRight: 10,
    },
    prefix: {
        fontSize: 14.5,
        fontFamily: fonts.bold,
        color: colors.primaryDark,
    },
    input: {
        flex: 1,
        fontSize: 15.5,
        fontFamily: fonts.semiBold,
        color: colors.text,
        height: '100%',
    },
    errorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 6,
        marginLeft: 2,
    },
    error: {
        color: colors.error,
        fontSize: 12,
        fontFamily: fonts.semiBold,
        flex: 1,
    },
    agreeCard: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 18,
        backgroundColor: '#F7FAFF',
        borderWidth: 1,
        borderColor: '#DCE8F7',
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 11,
    },
    agreeCardErr: {
        borderColor: '#FCA5A5',
        backgroundColor: '#FFF7F7',
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 7,
        borderWidth: 1.5,
        borderColor: colors.primaryLight,
        backgroundColor: colors.white,
        marginRight: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxOn: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    agreeText: {
        flex: 1,
        color: colors.muted,
        fontSize: 12.5,
        fontFamily: fonts.medium,
        lineHeight: 18,
    },
    link: {
        color: colors.primary,
        fontFamily: fonts.bold,
    },
    button: {
        height: 55,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    buttonText: {
        color: colors.white,
        fontSize: 15.5,
        fontFamily: fonts.bold,
        letterSpacing: 0.3,
    },
    shadow: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.28,
        shadowRadius: 12,
        elevation: 6,
    },
    switchCard: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 22,
        backgroundColor: '#F4F9FF',
        borderWidth: 1,
        borderColor: '#D6E7FA',
        borderRadius: 18,
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    switchCaption: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
    },
    switchAction: {
        fontSize: 15,
        fontFamily: fonts.bold,
        color: colors.primary,
        marginTop: 2,
    },
    switchIconCircle: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#E3EFFD',
        alignItems: 'center',
        justifyContent: 'center',
    },
});
