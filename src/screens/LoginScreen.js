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
import { useAuth } from '../context/AuthContext';

const COUNTRY_CODE = '+91';
const PHONE_LENGTH = 10;

export default function LoginScreen({ navigation }) {
    const { sendLoginOtp } = useAuth();
    const [phone, setPhone] = useState('');
    const [error, setError] = useState('');
    const [focused, setFocused] = useState(false);
    const [loading, setLoading] = useState(false);

    const [cardSlide] = useState(() => new Animated.Value(60));
    const [cardFade] = useState(() => new Animated.Value(0));
    const [contentFade] = useState(() => new Animated.Value(0));
    const [buttonScale] = useState(() => new Animated.Value(1));
    const [shake] = useState(() => new Animated.Value(0));

    useEffect(() => {
        Animated.parallel([
            Animated.spring(cardSlide, { toValue: 0, friction: 8, tension: 45, useNativeDriver: true }),
            Animated.timing(cardFade, { toValue: 1, duration: 420, useNativeDriver: true }),
        ]).start(() => {
            Animated.timing(contentFade, { toValue: 1, duration: 320, useNativeDriver: true }).start();
        });
    }, [cardFade, cardSlide, contentFade]);

    const triggerShake = () => {
        Animated.sequence([
            Animated.timing(shake, { toValue: 1, duration: 55, useNativeDriver: true }),
            Animated.timing(shake, { toValue: -1, duration: 55, useNativeDriver: true }),
            Animated.timing(shake, { toValue: 1, duration: 55, useNativeDriver: true }),
            Animated.timing(shake, { toValue: 0, duration: 55, useNativeDriver: true }),
        ]).start();
    };

    const handleLogin = async () => {
        if (loading) return;
        if (!/^\d+$/.test(phone) || phone.length !== PHONE_LENGTH) {
            setError(`Enter a valid ${PHONE_LENGTH}-digit mobile number`);
            triggerShake();
            return;
        }
        setError('');
        setLoading(true);
        try {
            const res = await sendLoginOtp(phone);
            navigation.navigate('OtpVerify', {
                phone,
                flow: 'login',
                maskedMobile: res?.masked_mobile || '',
            });
        } catch (err) {
            setError(err.message || 'Unable to send OTP. Please try again.');
            triggerShake();
        } finally {
            setLoading(false);
        }
    };

    const onPressIn = () => Animated.spring(buttonScale, { toValue: 0.97, useNativeDriver: true }).start();
    const onPressOut = () => Animated.spring(buttonScale, { toValue: 1, friction: 4, useNativeDriver: true }).start();

    const translateX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] });
    const isPhoneComplete = phone.length === PHONE_LENGTH;

    return (
        <View style={styles.flex}>
            <StatusBar style="light" />
            <KeyboardAwareScrollView
                containerStyle={styles.flex}
                contentContainerStyle={styles.scroll}
                extraScrollSpace={24}
                showsVerticalScrollIndicator={false}
            >
                <Header
                    badgeText="Store Owner Login"
                    subtitle="Smart RO Service, AMC & Ledger"
                />

                <Animated.View
                    style={[
                        styles.card,
                        { opacity: cardFade, transform: [{ translateY: cardSlide }] },
                    ]}
                >
                    <View style={styles.sheetHandle} />

                    <Animated.View style={{ opacity: contentFade }}>
                        <View style={styles.pillBadge}>
                            <Ionicons name="shield-checkmark" size={14} color={colors.primary} />
                            <Text style={styles.pillBadgeText}>Secure OTP Verification</Text>
                        </View>

                        <Text style={styles.title}>Welcome back</Text>
                        <Text style={styles.subtitle}>
                            Sign in with your registered mobile number to manage orders, services, EMIs, and AMCs.
                        </Text>

                        <View style={styles.formGroup}>
                            <View style={styles.labelRow}>
                                <Text style={styles.label}>Mobile Number</Text>
                                {phone.length > 0 ? (
                                    <Text style={[styles.countText, isPhoneComplete && styles.countDone]}>
                                        {phone.length}/{PHONE_LENGTH} digits
                                    </Text>
                                ) : null}
                            </View>

                            <Animated.View
                                style={[
                                    styles.inputBox,
                                    focused && styles.inputFocused,
                                    !!error && styles.inputError,
                                    { transform: [{ translateX }] },
                                ]}
                            >
                                <View style={styles.countryPill}>
                                    <Ionicons
                                        name="call-outline"
                                        size={16}
                                        color={focused ? colors.primary : colors.muted}
                                    />
                                    <Text style={styles.prefix}>{COUNTRY_CODE}</Text>
                                </View>

                                <TextInput
                                    style={styles.input}
                                    placeholder="Enter 10-digit number"
                                    placeholderTextColor="#94A8BF"
                                    keyboardType="number-pad"
                                    returnKeyType="done"
                                    maxLength={PHONE_LENGTH}
                                    value={phone}
                                    onChangeText={(t) => {
                                        setError('');
                                        setPhone(t.replace(/\D/g, ''));
                                    }}
                                    onFocus={() => setFocused(true)}
                                    onBlur={() => setFocused(false)}
                                    onSubmitEditing={handleLogin}
                                />

                                {phone.length > 0 ? (
                                    <TouchableOpacity
                                        onPress={() => {
                                            setPhone('');
                                            setError('');
                                        }}
                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        style={styles.trailingBtn}
                                    >
                                        {isPhoneComplete ? (
                                            <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                                        ) : (
                                            <Ionicons name="close-circle" size={19} color="#9FB0C5" />
                                        )}
                                    </TouchableOpacity>
                                ) : null}
                            </Animated.View>

                            {error ? (
                                <View style={styles.errorRow}>
                                    <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                                    <Text style={styles.error}>{error}</Text>
                                </View>
                            ) : null}
                        </View>

                        <Animated.View style={{ transform: [{ scale: buttonScale }], marginTop: 22 }}>
                            <TouchableOpacity
                                activeOpacity={0.92}
                                disabled={loading}
                                onPress={handleLogin}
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
                                            <Text style={styles.buttonText}>Send OTP</Text>
                                            <Ionicons name="arrow-forward" size={18} color={colors.white} />
                                        </View>
                                    )}
                                </LinearGradient>
                            </TouchableOpacity>
                        </Animated.View>

                        <View style={styles.trustRow}>
                            <View style={styles.trustItem}>
                                <Ionicons name="flash-outline" size={14} color="#059669" />
                                <Text style={styles.trustText}>Instant SMS OTP</Text>
                            </View>
                            <View style={styles.trustDot} />
                            <View style={styles.trustItem}>
                                <Ionicons name="lock-closed-outline" size={14} color={colors.primary} />
                                <Text style={styles.trustText}>No password needed</Text>
                            </View>
                        </View>

                        <TouchableOpacity
                            activeOpacity={0.82}
                            style={styles.switchCard}
                            onPress={() => navigation.navigate('Signup')}
                        >
                            <View style={{ flex: 1 }}>
                                <Text style={styles.switchCaption}>New to FilterBook?</Text>
                                <Text style={styles.switchAction}>Create a Free Store Account</Text>
                            </View>
                            <View style={styles.switchIconCircle}>
                                <Ionicons name="arrow-forward" size={17} color={colors.primary} />
                            </View>
                        </TouchableOpacity>
                    </Animated.View>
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
    formGroup: {
        marginTop: 24,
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
    },
    countText: {
        fontSize: 11.5,
        fontFamily: fonts.semiBold,
        color: colors.muted,
    },
    countDone: {
        color: colors.success,
    },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 56,
        paddingHorizontal: 12,
        borderRadius: 16,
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
        fontSize: 16,
        fontFamily: fonts.semiBold,
        color: colors.text,
        height: '100%',
        letterSpacing: 0.3,
    },
    trailingBtn: {
        paddingLeft: 8,
    },
    errorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 7,
        marginLeft: 2,
    },
    error: {
        color: colors.error,
        fontSize: 12,
        fontFamily: fonts.semiBold,
        flex: 1,
    },
    button: {
        height: 56,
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
        fontSize: 16,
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
    trustRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        marginTop: 18,
    },
    trustItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    trustText: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
    },
    trustDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#CBD8E8',
    },
    switchCard: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 26,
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
