import React, { useEffect, useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

export default function Header({
    onBack,
    subtitle = 'Smart RO Service, AMC & Ledger',
    badgeText = '',
}) {
    const insets = useSafeAreaInsets();
    const [fade] = useState(() => new Animated.Value(0));
    const [scale] = useState(() => new Animated.Value(0.86));
    const [float] = useState(() => new Animated.Value(0));

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fade, { toValue: 1, duration: 520, useNativeDriver: true }),
            Animated.spring(scale, { toValue: 1, friction: 7, tension: 50, useNativeDriver: true }),
        ]).start();

        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(float, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
                Animated.timing(float, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            ])
        );
        loop.start();
        return () => loop.stop();
    }, [fade, float, scale]);

    const translateY = float.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });

    return (
        <LinearGradient
            colors={['#04214A', colors.primaryDark, colors.primary, '#1E8FE0']}
            start={{ x: 0.05, y: 0 }}
            end={{ x: 0.95, y: 1 }}
            style={[styles.header, { paddingTop: insets.top + 18 }]}
        >
            <View style={[styles.circle, { width: 250, height: 250, top: -95, right: -85 }]} />
            <View style={[styles.circle, { width: 170, height: 170, bottom: -65, left: -55 }]} />

            {onBack || badgeText ? (
                <View style={styles.topRow}>
                    {onBack ? (
                        <TouchableOpacity
                            onPress={onBack}
                            style={styles.back}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                            <Ionicons name="chevron-back" size={21} color={colors.white} />
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.backPlaceholder} />
                    )}
                    {badgeText ? (
                        <View style={styles.topBadge}>
                            <Ionicons name="sparkles" size={12} color="#BAE6FD" />
                            <Text style={styles.topBadgeText}>{badgeText}</Text>
                        </View>
                    ) : null}
                </View>
            ) : null}

            <Animated.View
                style={[
                    styles.brandWrap,
                    {
                        opacity: fade,
                        transform: [{ scale }, { translateY }],
                    },
                ]}
            >
                <View style={styles.logoFrame}>
                    <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="contain" />
                </View>
                <Text style={styles.brand}>
                    Filter<Text style={styles.brandAccent}>Book</Text>
                </Text>
                {subtitle ? (
                    <Text style={styles.subtitle} numberOfLines={1}>
                        {subtitle}
                    </Text>
                ) : null}
            </Animated.View>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    header: {
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingBottom: 52,
        overflow: 'hidden',
    },
    circle: {
        position: 'absolute',
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.12)',
        backgroundColor: 'rgba(255,255,255,0.04)',
    },
    topRow: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
        zIndex: 5,
    },
    back: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255,255,255,0.18)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    backPlaceholder: {
        width: 38,
        height: 38,
    },
    topBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.24)',
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderRadius: 999,
    },
    topBadgeText: {
        fontSize: 11.5,
        fontFamily: fonts.bold,
        color: '#E0F2FE',
        letterSpacing: 0.2,
    },
    brandWrap: {
        alignItems: 'center',
        marginTop: 4,
    },
    logoFrame: {
        width: 88,
        height: 88,
        borderRadius: 24,
        padding: 3,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#021530',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.28,
        shadowRadius: 16,
        elevation: 8,
    },
    logo: {
        width: '100%',
        height: '100%',
        borderRadius: 21,
    },
    brand: {
        marginTop: 12,
        fontSize: 28,
        fontFamily: fonts.extraBold,
        color: colors.white,
        letterSpacing: 0.5,
    },
    brandAccent: {
        color: colors.accent,
    },
    subtitle: {
        marginTop: 4,
        fontSize: 12.5,
        fontFamily: fonts.semiBold,
        color: 'rgba(255,255,255,0.8)',
        letterSpacing: 0.2,
    },
});
