import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    Animated,
    ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Header from '../components/Header';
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

    const [cardSlide] = useState(() => new Animated.Value(80));
    const [cardFade] = useState(() => new Animated.Value(0));
    const [contentFade] = useState(() => new Animated.Value(0));
    const [buttonScale] = useState(() => new Animated.Value(1));
    const [shake] = useState(() => new Animated.Value(0));

    useEffect(() => {
        Animated.parallel([
            Animated.spring(cardSlide, { toValue: 0, friction: 8, tension: 40, useNativeDriver: true }),
            Animated.timing(cardFade, { toValue: 1, duration: 500, useNativeDriver: true }),
        ]).start(() => {
            Animated.timing(contentFade, { toValue: 1, duration: 400, useNativeDriver: true }).start();
        });
    }, []);

    const triggerShake = () => {
        Animated.sequence([
            Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
            Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
            Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
            Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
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
    const onPressOut = () => Animated.spring(buttonScale, { toValue: 1, friction: 3, useNativeDriver: true }).start();

    const translateX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] });

    return (
        <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <StatusBar style="light" />
            <ScrollView
                contentContainerStyle={styles.scroll}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                bounces={false}
            >
                <Header />

                <Animated.View
                    style={[
                        styles.card,
                        { opacity: cardFade, transform: [{ translateY: cardSlide }] },
                    ]}
                >
                    <Animated.View style={{ opacity: contentFade }}>
                        <Text style={styles.title}>Welcome back 👋</Text>
                        <Text style={styles.subtitle}>
                            Log in with your mobile number. We'll send you a one-time password.
                        </Text>

                        <View style={{ marginTop: 24 }}>
                            <Text style={styles.label}>Mobile Number</Text>
                            <Animated.View
                                style={[
                                    styles.inputBox,
                                    focused && styles.inputFocused,
                                    !!error && styles.inputError,
                                    { transform: [{ translateX }] },
                                ]}
                            >
                                <Ionicons
                                    name="call-outline"
                                    size={20}
                                    color={focused ? colors.primary : colors.muted}
                                    style={{ marginRight: 10 }}
                                />
                                <Text style={styles.prefix}>{COUNTRY_CODE}</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Enter mobile number"
                                    placeholderTextColor="#9FB0C5"
                                    keyboardType="number-pad"
                                    maxLength={PHONE_LENGTH}
                                    value={phone}
                                    onChangeText={(t) => {
                                        setError('');
                                        setPhone(t.replace(/\D/g, ''));
                                    }}
                                    onFocus={() => setFocused(true)}
                                    onBlur={() => setFocused(false)}
                                />
                            </Animated.View>
                            {error ? <Text style={styles.error}>{error}</Text> : null}
                        </View>

                        <Animated.View style={{ transform: [{ scale: buttonScale }], marginTop: 20 }}>
                            <TouchableOpacity
                                activeOpacity={1}
                                disabled={loading}
                                onPress={handleLogin}
                                onPressIn={onPressIn}
                                onPressOut={onPressOut}
                            >
                                <LinearGradient
                                    colors={[colors.primary, colors.primaryLight]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={[styles.button, styles.shadow]}
                                >
                                    {loading ? (
                                        <ActivityIndicator size="small" color={colors.white} />
                                    ) : (
                                        <Text style={styles.buttonText}>Send OTP</Text>
                                    )}
                                </LinearGradient>
                            </TouchableOpacity>
                        </Animated.View>

                        <View style={styles.dividerRow}>
                            <View style={styles.line} />
                            <Text style={styles.or}>OR</Text>
                            <View style={styles.line} />
                        </View>

                        <TouchableOpacity
                            activeOpacity={0.8}
                            style={[styles.button, styles.outlineButton]}
                            onPress={() => navigation.navigate('Signup')}
                        >
                            <Text style={[styles.buttonText, { color: colors.primary }]}>Create a new account</Text>
                        </TouchableOpacity>

                        <View style={styles.footer}>
                            <Text style={styles.footerText}>New to FilterBook? </Text>
                            <TouchableOpacity onPress={() => navigation.navigate('Signup')}>
                                <Text style={styles.link}>Sign up</Text>
                            </TouchableOpacity>
                        </View>
                    </Animated.View>
                </Animated.View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.white },
    scroll: { flexGrow: 1, backgroundColor: colors.primaryDark },
    card: {
        flex: 1,
        marginTop: -30,
        backgroundColor: colors.white,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        paddingHorizontal: 24,
        paddingTop: 30,
        paddingBottom: 40,
    },
    title: { fontSize: 26, fontFamily: fonts.extraBold, color: colors.text },
    subtitle: { fontSize: 14, fontFamily: fonts.regular, color: colors.muted, marginTop: 6, lineHeight: 20 },

    label: { fontSize: 13, fontFamily: fonts.semiBold, color: colors.text, marginBottom: 8 },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 54,
        paddingHorizontal: 14,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
    },
    inputFocused: { borderColor: colors.primaryLight, backgroundColor: colors.white },
    inputError: { borderColor: colors.error },
    prefix: {
        fontSize: 16,
        fontFamily: fonts.semiBold,
        color: colors.text,
        marginRight: 8,
        paddingRight: 8,
        borderRightWidth: 1,
        borderRightColor: colors.border,
    },
    input: { flex: 1, fontSize: 16, fontFamily: fonts.medium, color: colors.text, height: '100%' },
    error: { color: colors.error, fontSize: 12, fontFamily: fonts.medium, marginTop: 6, marginLeft: 4 },

    button: { height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    buttonText: { color: colors.white, fontSize: 16, fontFamily: fonts.bold, letterSpacing: 0.4 },
    outlineButton: { borderWidth: 1.5, borderColor: colors.primary },
    shadow: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 6,
    },

    dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 22 },
    line: { flex: 1, height: 1, backgroundColor: colors.border },
    or: { marginHorizontal: 12, color: colors.muted, fontFamily: fonts.semiBold, fontSize: 12 },
    footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
    footerText: { color: colors.muted, fontFamily: fonts.regular, fontSize: 14 },
    link: { color: colors.primary, fontFamily: fonts.bold, fontSize: 14 },
});