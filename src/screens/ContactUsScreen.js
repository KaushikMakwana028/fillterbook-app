import React, { useEffect, useState } from 'react';
import {
    Animated,
    Linking,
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
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

const SUPPORT_CHANNELS = [
    {
        id: 'phone',
        label: 'Phone Support',
        value: '+91 81603 48894',
        sub: 'Direct assistance during business hours',
        icon: 'call-outline',
        color: '#2563EB',
        bg: '#EFF6FF',
        url: 'tel:+918160348894',
    },
    {
        id: 'whatsapp',
        label: 'WhatsApp Helpdesk',
        value: '+91 81603 48894',
        sub: 'Fast chat for setup, billing & support',
        icon: 'logo-whatsapp',
        color: '#10B981',
        bg: '#ECFDF5',
        url: 'https://wa.me/918160348894',
    },
    {
        id: 'email',
        label: 'Support Email',
        value: 'visiontechnolabs@gmail.com',
        sub: 'Account, subscription & technical queries',
        icon: 'mail-outline',
        color: '#7C3AED',
        bg: '#F5F3FF',
        url: 'mailto:visiontechnolabs@gmail.com',
    },
    {
        id: 'official_email',
        label: 'Business Enquiries',
        value: 'contact@visiontechnolabs.com',
        sub: 'Partnerships, sales & feedback',
        icon: 'briefcase-outline',
        color: '#D97706',
        bg: '#FFFBEB',
        url: 'mailto:contact@visiontechnolabs.com',
    },
    {
        id: 'website',
        label: 'Official Website',
        value: 'https://visiontechnolabs.com',
        sub: 'Explore FilterBook & Vision Technolabs',
        icon: 'globe-outline',
        color: '#0EA5E9',
        bg: '#F0F9FF',
        url: 'https://visiontechnolabs.com',
    },
];

export default function ContactUsScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 380, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, [fadeAnim, slideAnim]);

    const handleOpenUrl = async (url, label) => {
        try {
            const supported = await Linking.canOpenURL(url);
            if (!supported) {
                appAlert('Unavailable', `Unable to open ${label} on this device.`, null, { type: 'warning' });
                return;
            }
            await Linking.openURL(url);
        } catch {
            appAlert('Action Failed', `Could not launch ${label}. Please try again later.`, null, { type: 'error' });
        }
    };

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                <LinearGradient
                    colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 14 }]}
                >
                    <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                        <Ionicons name="arrow-back" size={20} color={colors.white} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Contact Us</Text>
                    <Text style={styles.headerSub}>
                        Reach Vision Technolabs for FilterBook support, billing, or onboarding help
                    </Text>
                </LinearGradient>
            </Animated.View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                <Animated.View style={[styles.heroCard, { opacity: fadeAnim }]}>
                    <View style={styles.heroIconWrap}>
                        <Ionicons name="headset" size={26} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroTitle}>FilterBook Support Desk</Text>
                        <Text style={styles.heroText}>
                            Monday - Saturday • 10:00 AM to 7:00 PM IST
                        </Text>
                    </View>
                </Animated.View>

                <View style={styles.sectionCard}>
                    <Text style={styles.sectionTitle}>Direct Channels</Text>
                    {SUPPORT_CHANNELS.map((item, idx) => (
                        <TouchableOpacity
                            key={item.id}
                            activeOpacity={0.75}
                            onPress={() => handleOpenUrl(item.url, item.label)}
                            style={[
                                styles.channelRow,
                                idx === SUPPORT_CHANNELS.length - 1 && { borderBottomWidth: 0, paddingBottom: 4 },
                            ]}
                        >
                            <View style={[styles.channelIcon, { backgroundColor: item.bg }]}>
                                <Ionicons name={item.icon} size={20} color={item.color} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.channelLabel}>{item.label}</Text>
                                <Text style={styles.channelValue}>{item.value}</Text>
                                <Text style={styles.channelSub}>{item.sub}</Text>
                            </View>
                            <Ionicons name="open-outline" size={18} color={colors.muted} />
                        </TouchableOpacity>
                    ))}
                </View>

                <View style={styles.infoBanner}>
                    <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
                    <Text style={styles.infoBannerText}>
                        For subscription or payment queries, please share your registered mobile number and Razorpay payment reference so our team can assist promptly.
                    </Text>
                </View>
            </ScrollView>
        </View>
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
        backgroundColor: 'rgba(255,255,255,0.18)',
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
        color: 'rgba(255,255,255,0.85)',
        fontSize: 13,
        fontFamily: fonts.medium,
        marginTop: 4,
        lineHeight: 19,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 40,
    },
    heroCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 16,
        marginBottom: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        elevation: 3,
    },
    heroIconWrap: {
        width: 50,
        height: 50,
        borderRadius: 16,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 14,
    },
    heroTitle: {
        fontSize: 16,
        fontFamily: fonts.extraBold,
        color: colors.text,
    },
    heroText: {
        fontSize: 13,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 2,
    },
    sectionCard: {
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 18,
        marginBottom: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        elevation: 3,
    },
    sectionTitle: {
        fontSize: 15,
        fontFamily: fonts.extraBold,
        color: colors.text,
        marginBottom: 12,
    },
    channelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.05)',
    },
    channelIcon: {
        width: 42,
        height: 42,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 13,
    },
    channelLabel: {
        fontSize: 12,
        fontFamily: fonts.bold,
        color: colors.muted,
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    channelValue: {
        fontSize: 15,
        fontFamily: fonts.bold,
        color: colors.text,
        marginTop: 2,
    },
    channelSub: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 2,
    },
    infoBanner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: '#EFF6FF',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        gap: 10,
    },
    infoBannerText: {
        flex: 1,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: fonts.medium,
        color: colors.primaryDark,
    },
});
