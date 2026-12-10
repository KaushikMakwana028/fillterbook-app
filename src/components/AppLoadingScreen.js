import React, { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';

export default function AppLoadingScreen({ fontsLoaded = false }) {
    const [fadeAnim] = useState(() => new Animated.Value(0));
    const [scaleAnim] = useState(() => new Animated.Value(0.86));
    const [pulseAnim] = useState(() => new Animated.Value(0));
    const [dot1] = useState(() => new Animated.Value(0.35));
    const [dot2] = useState(() => new Animated.Value(0.35));
    const [dot3] = useState(() => new Animated.Value(0.35));

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 420,
                useNativeDriver: true,
            }),
            Animated.spring(scaleAnim, {
                toValue: 1,
                friction: 7,
                tension: 50,
                useNativeDriver: true,
            }),
        ]).start();

        const pulseLoop = Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, {
                    toValue: 1,
                    duration: 1800,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
                Animated.timing(pulseAnim, {
                    toValue: 0,
                    duration: 1800,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
            ])
        );
        pulseLoop.start();

        const makeDotAnim = (dot, delay) =>
            Animated.loop(
                Animated.sequence([
                    Animated.delay(delay),
                    Animated.timing(dot, { toValue: 1, duration: 360, useNativeDriver: true }),
                    Animated.timing(dot, { toValue: 0.3, duration: 480, useNativeDriver: true }),
                    Animated.delay(Math.max(0, 420 - delay)),
                ])
            );

        const d1 = makeDotAnim(dot1, 0);
        const d2 = makeDotAnim(dot2, 160);
        const d3 = makeDotAnim(dot3, 320);
        d1.start();
        d2.start();
        d3.start();

        return () => {
            pulseLoop.stop();
            d1.stop();
            d2.stop();
            d3.stop();
        };
    }, [dot1, dot2, dot3, fadeAnim, pulseAnim, scaleAnim]);

    const handleLayout = () => {
        SplashScreen.hideAsync().catch(() => {});
    };

    const ringScale = pulseAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 1.12],
    });
    const ringOpacity = pulseAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0.35, 0.12],
    });
    const logoFloatY = pulseAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, -6],
    });

    const titleFont = fontsLoaded ? { fontFamily: 'Urbanist_800ExtraBold' } : { fontWeight: '800' };
    const subFont = fontsLoaded ? { fontFamily: 'Urbanist_600SemiBold' } : { fontWeight: '600' };
    const bodyFont = fontsLoaded ? { fontFamily: 'Urbanist_500Medium' } : { fontWeight: '500' };

    return (
        <LinearGradient
            colors={['#04214A', '#06336B', '#0B5CAD', '#1885D3']}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.container}
            onLayout={handleLayout}
        >
            <StatusBar style="light" />

            {/* Subtle architectural ambient water rings */}
            <View style={[styles.ambientCircle, styles.circleTopRight]} />
            <View style={[styles.ambientCircle, styles.circleBottomLeft]} />

            <Animated.View
                style={[
                    styles.centerWrap,
                    {
                        opacity: fadeAnim,
                        transform: [{ scale: scaleAnim }],
                    },
                ]}
            >
                <View style={styles.logoStage}>
                    <Animated.View
                        style={[
                            styles.pulseRingOuter,
                            { opacity: ringOpacity, transform: [{ scale: ringScale }] },
                        ]}
                    />
                    <Animated.View
                        style={[
                            styles.logoCard,
                            { transform: [{ translateY: logoFloatY }] },
                        ]}
                    >
                        <Image
                            source={require('../../assets/logo.png')}
                            style={styles.logo}
                            resizeMode="contain"
                        />
                    </Animated.View>
                </View>

                <Text style={[styles.brand, titleFont]}>
                    Filter<Text style={styles.brandAccent}>Book</Text>
                </Text>
                <Text style={[styles.tagline, subFont]}>
                    Smart RO Service, AMC & Ledger
                </Text>
            </Animated.View>

            <Animated.View style={[styles.bottomWrap, { opacity: fadeAnim }]}>
                <View style={styles.dotsRow}>
                    <Animated.View style={[styles.dot, { opacity: dot1 }]} />
                    <Animated.View style={[styles.dot, { opacity: dot2 }]} />
                    <Animated.View style={[styles.dot, { opacity: dot3 }]} />
                </View>
                <Text style={[styles.loadingLabel, bodyFont]}>
                    Loading your workspace...
                </Text>
            </Animated.View>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    ambientCircle: {
        position: 'absolute',
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.1)',
        backgroundColor: 'rgba(255,255,255,0.03)',
    },
    circleTopRight: {
        width: 320,
        height: 320,
        top: -110,
        right: -110,
    },
    circleBottomLeft: {
        width: 260,
        height: 260,
        bottom: -90,
        left: -90,
    },
    centerWrap: {
        alignItems: 'center',
        paddingHorizontal: 24,
    },
    logoStage: {
        width: 144,
        height: 144,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pulseRingOuter: {
        position: 'absolute',
        width: 136,
        height: 136,
        borderRadius: 40,
        borderWidth: 2,
        borderColor: 'rgba(92, 203, 248, 0.55)',
        backgroundColor: 'rgba(92, 203, 248, 0.08)',
    },
    logoCard: {
        width: 108,
        height: 108,
        borderRadius: 30,
        padding: 4,
        backgroundColor: 'rgba(255,255,255,0.12)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#021530',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.35,
        shadowRadius: 20,
        elevation: 10,
    },
    logo: {
        width: '100%',
        height: '100%',
        borderRadius: 26,
    },
    brand: {
        marginTop: 22,
        fontSize: 34,
        color: '#FFFFFF',
        letterSpacing: 0.6,
    },
    brandAccent: {
        color: '#5CCBF8',
    },
    tagline: {
        marginTop: 6,
        fontSize: 13.5,
        color: 'rgba(255,255,255,0.82)',
        letterSpacing: 0.3,
    },
    bottomWrap: {
        position: 'absolute',
        bottom: 56,
        alignItems: 'center',
        gap: 10,
    },
    dotsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#5CCBF8',
    },
    loadingLabel: {
        fontSize: 12.5,
        color: 'rgba(255,255,255,0.74)',
        letterSpacing: 0.2,
    },
});
