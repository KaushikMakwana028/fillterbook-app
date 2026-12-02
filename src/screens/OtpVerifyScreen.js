import React, { useEffect, useRef, useState } from 'react';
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
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Header from '../components/Header';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

const COUNTRY_CODE = '+91';
const OTP_LENGTH = 6;
const RESEND_SECONDS = 30;
const DUMMY_OTP = '123456';

export default function OtpVerifyScreen({ navigation, route }) {
    const { phone, flow } = route.params;

    const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(''));
    const [focusedIndex, setFocusedIndex] = useState(0);
    const [error, setError] = useState('');
    const [seconds, setSeconds] = useState(RESEND_SECONDS);
    const inputs = useRef([]);

    const cardSlide = useRef(new Animated.Value(80)).current;
    const cardFade = useRef(new Animated.Value(0)).current;
    const boxAnims = useRef(Array.from({ length: OTP_LENGTH }, () => new Animated.Value(0))).current;
    const buttonScale = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.spring(cardSlide, { toValue: 0, friction: 8, tension: 40, useNativeDriver: true }),
            Animated.timing(cardFade, { toValue: 1, duration: 500, useNativeDriver: true }),
        ]).start(() => {
            Animated.stagger(
                60,
                boxAnims.map((a) =>
                    Animated.spring(a, { toValue: 1, friction: 5, tension: 60, useNativeDriver: true })
                )
            ).start();
        });
    }, []);

    useEffect(() => {
        if (seconds <= 0) return;
        const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
        return () => clearTimeout(t);
    }, [seconds]);

    const handleChange = (text, index) => {
        const digits = text.replace(/\D/g, '');
        setError('');

        if (digits.length > 1) {
            const chars = digits.slice(0, OTP_LENGTH).split('');
            setOtp(Array.from({ length: OTP_LENGTH }, (_, i) => chars[i] || ''));
            inputs.current[chars.length - 1]?.focus();
            return;
        }

        const next = [...otp];
        next[index] = digits;
        setOtp(next);
        if (digits && index < OTP_LENGTH - 1) inputs.current[index + 1]?.focus();
    };

    const handleKeyPress = ({ nativeEvent }, index) => {
        if (nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
            const next = [...otp];
            next[index - 1] = '';
            setOtp(next);
            inputs.current[index - 1]?.focus();
        }
    };

    const handleVerify = () => {
        const code = otp.join('');
        if (code.length < OTP_LENGTH) {
            setError(`Enter the ${OTP_LENGTH}-digit code`);
            return;
        }
        if (code !== DUMMY_OTP) {
            setError('Invalid OTP. Please try again.');
            return;
        }
        navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
    };

    const handleResend = () => {
        setOtp(Array(OTP_LENGTH).fill(''));
        setError('');
        setSeconds(RESEND_SECONDS);
        inputs.current[0]?.focus();
    };

    const onPressIn = () => Animated.spring(buttonScale, { toValue: 0.97, useNativeDriver: true }).start();
    const onPressOut = () => Animated.spring(buttonScale, { toValue: 1, friction: 3, useNativeDriver: true }).start();

    return (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <StatusBar style="light" />
            <ScrollView
                contentContainerStyle={styles.scroll}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                bounces={false}
            >
                <Header onBack={() => navigation.goBack()} />

                <Animated.View
                    style={[styles.card, { opacity: cardFade, transform: [{ translateY: cardSlide }] }]}
                >
                    <Text style={styles.title}>Verify OTP</Text>
                    <Text style={styles.subtitle}>
                        Enter the {OTP_LENGTH}-digit code sent to {COUNTRY_CODE} {phone}
                    </Text>

                    <View style={styles.hint}>
                        <Text style={styles.hintText}>Demo OTP: {DUMMY_OTP}</Text>
                    </View>

                    <View style={styles.otpRow}>
                        {otp.map((digit, i) => (
                            <Animated.View
                                key={i}
                                style={{
                                    opacity: boxAnims[i],
                                    transform: [
                                        {
                                            translateY: boxAnims[i].interpolate({
                                                inputRange: [0, 1],
                                                outputRange: [20, 0],
                                            }),
                                        },
                                    ],
                                }}
                            >
                                <TextInput
                                    ref={(r) => (inputs.current[i] = r)}
                                    style={[
                                        styles.box,
                                        focusedIndex === i && styles.boxFocused,
                                        !!digit && styles.boxFilled,
                                        !!error && styles.boxError,
                                    ]}
                                    value={digit}
                                    onChangeText={(t) => handleChange(t, i)}
                                    onKeyPress={(e) => handleKeyPress(e, i)}
                                    onFocus={() => setFocusedIndex(i)}
                                    keyboardType="number-pad"
                                    maxLength={i === 0 ? OTP_LENGTH : 1}
                                    textContentType="oneTimeCode"
                                    autoComplete="sms-otp"
                                    selectionColor={colors.primary}
                                    autoFocus={i === 0}
                                />
                            </Animated.View>
                        ))}
                    </View>

                    {error ? <Text style={styles.error}>{error}</Text> : null}

                    <Animated.View style={{ transform: [{ scale: buttonScale }], marginTop: 24 }}>
                        <TouchableOpacity activeOpacity={1} onPress={handleVerify} onPressIn={onPressIn} onPressOut={onPressOut}>
                            <LinearGradient
                                colors={[colors.primary, colors.primaryLight]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={[styles.button, styles.shadow]}
                            >
                                <Text style={styles.buttonText}>Verify & Continue</Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    </Animated.View>

                    <View style={styles.resendRow}>
                        <Text style={styles.muted}>Didn't receive the code? </Text>
                        {seconds > 0 ? (
                            <Text style={styles.timer}>Resend in 0:{String(seconds).padStart(2, '0')}</Text>
                        ) : (
                            <TouchableOpacity onPress={handleResend}>
                                <Text style={styles.link}>Resend OTP</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    <TouchableOpacity style={{ marginTop: 18 }} onPress={() => navigation.goBack()}>
                        <Text style={[styles.link, { textAlign: 'center' }]}>
                            {flow === 'signup' ? 'Change details' : 'Change mobile number'}
                        </Text>
                    </TouchableOpacity>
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

    hint: {
        alignSelf: 'flex-start',
        marginTop: 14,
        marginBottom: 20,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 10,
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.border,
    },
    hintText: { color: colors.primary, fontSize: 12, fontFamily: fonts.bold },

    otpRow: { flexDirection: 'row', justifyContent: 'space-between' },
    box: {
        width: 48,
        height: 58,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
        textAlign: 'center',
        fontSize: 22,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    boxFocused: { borderColor: colors.primaryLight, backgroundColor: colors.white },
    boxFilled: { borderColor: colors.primary },
    boxError: { borderColor: colors.error },
    error: { color: colors.error, fontSize: 13, fontFamily: fonts.medium, marginTop: 12, textAlign: 'center' },

    button: { height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    buttonText: { color: colors.white, fontSize: 16, fontFamily: fonts.bold, letterSpacing: 0.4 },
    shadow: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 6,
    },

    resendRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
    muted: { color: colors.muted, fontFamily: fonts.regular, fontSize: 14 },
    timer: { color: colors.primaryLight, fontFamily: fonts.bold, fontSize: 14 },
    link: { color: colors.primary, fontFamily: fonts.bold, fontSize: 14 },
});