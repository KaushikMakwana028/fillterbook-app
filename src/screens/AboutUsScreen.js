import React, { useEffect, useState } from 'react';
import {
    Animated,
    Image,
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
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appAlert } from '../context/AlertContext';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

const HIGHLIGHTS = [
    {
        id: 'customers',
        title: 'Customer & Order CRM',
        desc: 'Track RO/purifier installations, product serials, invoices, and customer history in one place.',
        icon: 'people-outline',
        color: '#2563EB',
        bg: '#EFF6FF',
    },
    {
        id: 'services',
        title: 'Automated Service Schedules',
        desc: 'Never miss periodic filter maintenance with scheduled reminders for today and tomorrow.',
        icon: 'construct-outline',
        color: '#10B981',
        bg: '#ECFDF5',
    },
    {
        id: 'emi_amc',
        title: 'EMI & AMC Management',
        desc: 'Monitor installment dues, collect payments on time, and stay ahead of AMC contract renewals.',
        icon: 'shield-checkmark-outline',
        color: '#7C3AED',
        bg: '#F5F3FF',
    },
    {
        id: 'complaints',
        title: 'Customer Complaint Desk',
        desc: 'Receive QR/web complaints directly in the app with instant real-time notifications.',
        icon: 'warning-outline',
        color: '#F59E0B',
        bg: '#FFFBEB',
    },
];

export default function AboutUsScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const appVersion = Constants?.expoConfig?.version || '1.0.0';
    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [slideAnim] = useState(() => new Animated.Value(20));

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 380, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, [fadeAnim, slideAnim]);

    const openLink = async (url) => {
        try {
            await Linking.openURL(url);
        } catch {
            appAlert('Unavailable', 'Unable to open link on this device.', null, { type: 'error' });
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
                    <Text style={styles.headerTitle}>About FilterBook</Text>
                    <Text style={styles.headerSub}>
                        Built by Vision Technolabs for water purifier & appliance service businesses
                    </Text>
                </LinearGradient>
            </Animated.View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                <Animated.View style={[styles.brandCard, { opacity: fadeAnim }]}>
                    <View style={styles.logoWrap}>
                        <Image source={require('../../assets/logo.png')} style={styles.logo} />
                    </View>
                    <Text style={styles.brandName}>FilterBook</Text>
                    <View style={styles.versionPill}>
                        <Text style={styles.versionText}>Version {appVersion}</Text>
                    </View>
                    <Text style={styles.brandDesc}>
                        FilterBook helps water purifier dealers, distributors, and service technicians replace paper registers with organized digital records—covering orders, service reminders, EMIs, AMCs, and customer complaints.
                    </Text>
                </Animated.View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>What FilterBook Offers</Text>
                    {HIGHLIGHTS.map((item, idx) => (
                        <View
                            key={item.id}
                            style={[
                                styles.featureRow,
                                idx === HIGHLIGHTS.length - 1 && { borderBottomWidth: 0, paddingBottom: 2 },
                            ]}
                        >
                            <View style={[styles.featureIcon, { backgroundColor: item.bg }]}>
                                <Ionicons name={item.icon} size={20} color={item.color} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.featureTitle}>{item.title}</Text>
                                <Text style={styles.featureDesc}>{item.desc}</Text>
                            </View>
                        </View>
                    ))}
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Developed By</Text>
                    <Text style={styles.companyName}>Vision Technolabs</Text>
                    <Text style={styles.companySub}>
                        Empowering local service businesses with simple, reliable mobile & cloud software.
                    </Text>

                    <View style={styles.actionsRow}>
                        <TouchableOpacity
                            style={styles.primaryActionBtn}
                            activeOpacity={0.85}
                            onPress={() => navigation.navigate('ContactUs')}
                        >
                            <Ionicons name="chatbubbles-outline" size={18} color={colors.white} />
                            <Text style={styles.primaryActionText}>Contact Us</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.secondaryActionBtn}
                            activeOpacity={0.85}
                            onPress={() => openLink('https://visiontechnolabs.com')}
                        >
                            <Ionicons name="globe-outline" size={18} color={colors.primary} />
                            <Text style={styles.secondaryActionText}>Website</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <Text style={styles.footerCopy}>
                    © {new Date().getFullYear()} Vision Technolabs. All rights reserved.
                </Text>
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
    brandCard: {
        backgroundColor: colors.white,
        borderRadius: 22,
        padding: 20,
        alignItems: 'center',
        marginBottom: 16,
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        elevation: 3,
    },
    logoWrap: {
        width: 72,
        height: 72,
        borderRadius: 20,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    logo: {
        width: 48,
        height: 48,
        resizeMode: 'contain',
    },
    brandName: {
        fontSize: 22,
        fontFamily: fonts.extraBold,
        color: colors.text,
    },
    versionPill: {
        backgroundColor: '#DBEAFE',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 999,
        marginTop: 6,
        marginBottom: 12,
    },
    versionText: {
        fontSize: 12,
        fontFamily: fonts.bold,
        color: colors.primaryDark,
    },
    brandDesc: {
        fontSize: 13.5,
        lineHeight: 20,
        fontFamily: fonts.medium,
        color: colors.muted,
        textAlign: 'center',
    },
    card: {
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
    featureRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.05)',
    },
    featureIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
        marginTop: 2,
    },
    featureTitle: {
        fontSize: 14.5,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    featureDesc: {
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 2,
    },
    companyName: {
        fontSize: 17,
        fontFamily: fonts.extraBold,
        color: colors.primaryDark,
    },
    companySub: {
        fontSize: 13,
        lineHeight: 19,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 4,
        marginBottom: 16,
    },
    actionsRow: {
        flexDirection: 'row',
        gap: 10,
    },
    primaryActionBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primary,
        height: 46,
        borderRadius: 14,
        gap: 8,
    },
    primaryActionText: {
        color: colors.white,
        fontSize: 14,
        fontFamily: fonts.bold,
    },
    secondaryActionBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        height: 46,
        borderRadius: 14,
        gap: 8,
    },
    secondaryActionText: {
        color: colors.primary,
        fontSize: 14,
        fontFamily: fonts.bold,
    },
    footerCopy: {
        textAlign: 'center',
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginTop: 4,
    },
});
