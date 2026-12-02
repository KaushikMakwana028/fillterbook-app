import React, { useEffect, useRef } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    Animated,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

export default function NotificationDetailsScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();
    const { notification } = route.params || {};

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        ]).start();
    }, []);

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            {/* --- HEADER --- */}
            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                <LinearGradient
                    colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 10 }]}
                >
                    <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                        <Ionicons name="arrow-back" size={20} color={colors.white} />
                        <Text style={styles.backBtnText}>Back to Notifications</Text>
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Message Details</Text>
                </LinearGradient>
            </Animated.View>

            <ScrollView contentContainerStyle={{ paddingBottom: 40, paddingTop: 16 }}>
                <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                    <View style={styles.iconWrap}>
                        <Ionicons name="notifications" size={28} color={colors.primary} />
                    </View>
                    <Text style={styles.title}>{notification?.title || 'Notification Title'}</Text>
                    <Text style={styles.time}>{notification?.time || 'Just now'}</Text>

                    <View style={styles.divider} />

                    <Text style={styles.message}>
                        {notification?.message || 'No message content available.'}
                    </Text>
                </Animated.View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header
    header: {
        paddingHorizontal: 20,
        paddingBottom: 20,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    backBtn: {
        flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
        marginBottom: 16, paddingVertical: 6, paddingHorizontal: 12,
        backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20,
    },
    backBtnText: { color: colors.white, fontSize: 13, fontFamily: fonts.semiBold, marginLeft: 6 },
    headerTitle: { color: colors.white, fontSize: 24, fontFamily: fonts.extraBold },

    // Detail Card
    card: {
        backgroundColor: colors.white, borderRadius: 20,
        marginHorizontal: 20, padding: 24,
        alignItems: 'center',
        shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05, shadowRadius: 10, elevation: 3,
    },
    iconWrap: {
        width: 60, height: 60, borderRadius: 30,
        backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center',
        marginBottom: 16,
    },
    title: { fontSize: 20, fontFamily: fonts.extraBold, color: colors.text, textAlign: 'center', marginBottom: 6 },
    time: { fontSize: 13, fontFamily: fonts.medium, color: colors.muted, marginBottom: 20 },

    divider: { width: '100%', height: 1, backgroundColor: colors.border, marginBottom: 20 },

    message: { fontSize: 15, fontFamily: fonts.regular, color: colors.text, lineHeight: 24, textAlign: 'center' },
});