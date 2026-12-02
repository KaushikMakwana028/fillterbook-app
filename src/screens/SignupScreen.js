import React, { useState, useEffect, useRef } from 'react';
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

export default function SignupScreen({ navigation }) {
    const { sendRegisterOtp } = useAuth();
    const [form, setForm] = useState({ name: '', email: '', phone: '' });
    const [errors, setErrors] = useState({});
    const [focusedField, setFocusedField] = useState(null);
    const [agree, setAgree] = useState(false);
    const [loading, setLoading] = useState(false);

    const cardSlide = useRef(new Animated.Value(80)).current;
    const cardFade = useRef(new Animated.Value(0)).current;
    const buttonScale = useRef(new Animated.Value(1)).current;
    const checkboxScale = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.spring(cardSlide, { toValue: 0, friction: 8, tension: 40, useNativeDriver: true }),
            Animated.timing(cardFade, { toValue: 1, duration: 500, useNativeDriver: true }),
        ]).start();
    }, []);

    const setField = (key, value) => setForm((p) => ({ ...p, [key]: value }));

    const validate = () => {
        const e = {};
        if (form.name.trim().length < 2) e.name = 'Enter your full name';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Enter a valid email address';
        if (!/^\d+$/.test(form.phone) || form.phone.length !== PHONE_LENGTH)
            e.phone = `Enter a valid ${PHONE_LENGTH}-digit mobile number`;
        if (!agree) e.agree = 'Please accept the Terms & Privacy Policy';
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
            Animated.timing(checkboxScale, { toValue: 0.8, duration: 80, useNativeDriver: true }),
            Animated.spring(checkboxScale, { toValue: 1, friction: 3, useNativeDriver: true }),
        ]).start();
        setAgree((a) => !a);
    };

    const boxStyle = (field) => [
        styles.inputBox,
        focusedField === field && styles.inputFocused,
        !!errors[field] && styles.inputError,
    ];
    const iconColor = (field) => (focusedField === field ? colors.primary : colors.muted);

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
                    <Text style={styles.title}>Create account</Text>
                    <Text style={styles.subtitle}>Join FilterBook in a few quick steps.</Text>

                    <View style={{ marginTop: 24 }}>
                        <Text style={styles.label}>Full Name</Text>
                        <View style={boxStyle('name')}>
                            <Ionicons name="person-outline" size={20} color={iconColor('name')} style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder="John Doe"
                                placeholderTextColor="#9FB0C5"
                                autoCapitalize="words"
                                value={form.name}
                                onChangeText={(t) => setField('name', t)}
                                onFocus={() => setFocusedField('name')}
                                onBlur={() => setFocusedField(null)}
                            />
                        </View>
                        {errors.name ? <Text style={styles.error}>{errors.name}</Text> : null}

                        <Text style={[styles.label, styles.gap]}>Email</Text>
                        <View style={boxStyle('email')}>
                            <Ionicons name="mail-outline" size={20} color={iconColor('email')} style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder="you@example.com"
                                placeholderTextColor="#9FB0C5"
                                keyboardType="email-address"
                                autoCapitalize="none"
                                value={form.email}
                                onChangeText={(t) => setField('email', t)}
                                onFocus={() => setFocusedField('email')}
                                onBlur={() => setFocusedField(null)}
                            />
                        </View>
                        {errors.email ? <Text style={styles.error}>{errors.email}</Text> : null}

                        <Text style={[styles.label, styles.gap]}>Mobile Number</Text>
                        <View style={boxStyle('phone')}>
                            <Ionicons name="call-outline" size={20} color={iconColor('phone')} style={styles.icon} />
                            <Text style={styles.prefix}>{COUNTRY_CODE}</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter mobile number"
                                placeholderTextColor="#9FB0C5"
                                keyboardType="number-pad"
                                maxLength={PHONE_LENGTH}
                                value={form.phone}
                                onChangeText={(t) => setField('phone', t.replace(/\D/g, ''))}
                                onFocus={() => setFocusedField('phone')}
                                onBlur={() => setFocusedField(null)}
                            />
                        </View>
                        {errors.phone ? <Text style={styles.error}>{errors.phone}</Text> : null}
                    </View>

                    <TouchableOpacity style={styles.agreeRow} activeOpacity={0.7} onPress={toggleAgree}>
                        <Animated.View style={[styles.checkbox, agree && styles.checkboxOn, { transform: [{ scale: checkboxScale }] }]}>
                            {agree && <Ionicons name="checkmark" size={14} color={colors.white} />}
                        </Animated.View>
                        <Text style={styles.agreeText}>
                            I agree to the <Text style={styles.link}>Terms</Text> &{' '}
                            <Text style={styles.link}>Privacy Policy</Text>
                        </Text>
                    </TouchableOpacity>
                    {errors.agree ? <Text style={styles.error}>{errors.agree}</Text> : null}
                    {errors.submit ? <Text style={styles.error}>{errors.submit}</Text> : null}

                    <Animated.View style={{ transform: [{ scale: buttonScale }], marginTop: 20 }}>
                        <TouchableOpacity activeOpacity={1} disabled={loading} onPress={handleSignup} onPressIn={onPressIn} onPressOut={onPressOut}>
                            <LinearGradient
                                colors={[colors.primary, colors.primaryLight]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={[styles.button, styles.shadow]}
                            >
                                {loading ? (
                                    <ActivityIndicator size="small" color={colors.white} />
                                ) : (
                                    <Text style={styles.buttonText}>Sign Up</Text>
                                )}
                            </LinearGradient>
                        </TouchableOpacity>
                    </Animated.View>

                    <View style={styles.footer}>
                        <Text style={styles.footerText}>Already have an account? </Text>
                        <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                            <Text style={styles.link}>Log in</Text>
                        </TouchableOpacity>
                    </View>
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
    gap: { marginTop: 16 },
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
    icon: { marginRight: 10 },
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

    agreeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 20 },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: colors.primaryLight,
        marginRight: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    agreeText: { flex: 1, color: colors.muted, fontSize: 13, fontFamily: fonts.regular },

    button: { height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    buttonText: { color: colors.white, fontSize: 16, fontFamily: fonts.bold, letterSpacing: 0.4 },
    shadow: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 6,
    },

    footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
    footerText: { color: colors.muted, fontFamily: fonts.regular, fontSize: 14 },
    link: { color: colors.primary, fontFamily: fonts.bold },
});