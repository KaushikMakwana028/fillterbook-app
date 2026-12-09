import React, { useEffect, useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

export default function Header({ onBack }) {
    const insets = useSafeAreaInsets();
    const [fade] = useState(() => new Animated.Value(0));
    const [scale] = useState(() => new Animated.Value(0.8));
    const [float] = useState(() => new Animated.Value(0));

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fade, { toValue: 1, duration: 600, useNativeDriver: true }),
            Animated.spring(scale, { toValue: 1, friction: 6, tension: 50, useNativeDriver: true }),
        ]).start();

        Animated.loop(
            Animated.sequence([
                Animated.timing(float, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
                Animated.timing(float, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            ])
        ).start();
    }, []);

    const translateY = float.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });

    return (
        <LinearGradient
            colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.header, { paddingTop: insets.top + 24 }]}
        >
            <View style={[styles.circle, { width: 260, height: 260, top: -90, right: -90 }]} />
            <View style={[styles.circle, { width: 180, height: 180, bottom: -70, left: -60 }]} />

            {onBack ? (
                <TouchableOpacity
                    onPress={onBack}
                    style={[styles.back, { top: insets.top + 10 }]}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Ionicons name="chevron-back" size={22} color={colors.white} />
                </TouchableOpacity>
            ) : null}

            <Animated.View
                style={{
                    opacity: fade,
                    transform: [{ scale }, { translateY }],
                    alignItems: 'center',
                }}
            >
                <Image source={require('../../assets/logo.png')} style={styles.logo} />
                <Text style={styles.brand}>
                    Filter<Text style={{ color: colors.accent }}>Book</Text>
                </Text>
            </Animated.View>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    header: { alignItems: 'center', paddingBottom: 56, overflow: 'hidden' },
    circle: {
        position: 'absolute',
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.15)',
        backgroundColor: 'rgba(255,255,255,0.05)',
    },
    back: {
        position: 'absolute',
        left: 16,
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 5,
    },
    logo: { width: 96, height: 96, borderRadius: 24 },
    brand: {
        marginTop: 12,
        fontSize: 28,
        fontFamily: fonts.extraBold,
        color: colors.white,
        letterSpacing: 0.5,
    },
});