import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
    Animated,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

const AlertContext = createContext(null);

let globalAlertHandler = null;

function inferAlertType(title = '', buttons = [], explicitType = '') {
    if (explicitType) return explicitType;
    const t = String(title || '').toLowerCase();
    const hasDestructive = Array.isArray(buttons) && buttons.some((b) => b?.style === 'destructive');
    if (hasDestructive || t.includes('delete') || t.includes('remove')) return 'danger';
    if (
        t.includes('error') ||
        t.includes('fail') ||
        t.includes('invalid') ||
        t.includes('required') ||
        t.includes('validation') ||
        t.includes('missing') ||
        t.includes('unable') ||
        t.includes('no mobile')
    ) {
        return 'error';
    }
    if (
        t.includes('success') ||
        t.includes('activated') ||
        t.includes('updated') ||
        t.includes('added') ||
        t.includes('saved') ||
        t.includes('done')
    ) {
        return 'success';
    }
    if (t.includes('expire') || t.includes('warning') || t.includes('pending') || t.includes('already active')) {
        return 'warning';
    }
    return 'info';
}

const ALERT_THEMES = {
    success: {
        icon: 'checkmark-circle',
        color: '#10B981',
        bg: '#ECFDF5',
        border: '#A7F3D0',
    },
    error: {
        icon: 'alert-circle',
        color: '#EF4444',
        bg: '#FEF2F2',
        border: '#FECACA',
    },
    danger: {
        icon: 'trash',
        color: '#EF4444',
        bg: '#FEF2F2',
        border: '#FECACA',
    },
    warning: {
        icon: 'warning',
        color: '#F59E0B',
        bg: '#FFFBEB',
        border: '#FDE68A',
    },
    info: {
        icon: 'information-circle',
        color: colors.primary,
        bg: '#EFF6FF',
        border: '#BFDBFE',
    },
};

/**
 * Show the themed FilterBook alert modal anywhere in the app.
 * Matches React Native Alert.alert(title, message, buttons, options) semantics.
 */
export function appAlert(title, message = '', buttons = null, options = {}) {
    if (typeof globalAlertHandler === 'function') {
        globalAlertHandler({
            title: String(title ?? ''),
            message: message ? String(message) : '',
            buttons: Array.isArray(buttons) && buttons.length > 0 ? buttons : [{ text: 'OK' }],
            options: options || {},
        });
    }
}

export function AlertProvider({ children }) {
    const [queue, setQueue] = useState([]);
    const current = queue[0] || null;
    const scaleAnim = useRef(new Animated.Value(0.9)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;

    const enqueueAlert = useCallback((item) => {
        setQueue((prev) => [...prev, item]);
    }, []);

    useEffect(() => {
        globalAlertHandler = enqueueAlert;
        return () => {
            if (globalAlertHandler === enqueueAlert) {
                globalAlertHandler = null;
            }
        };
    }, [enqueueAlert]);

    useEffect(() => {
        if (!current) return;
        scaleAnim.setValue(0.92);
        opacityAnim.setValue(0);
        Animated.parallel([
            Animated.timing(opacityAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
            Animated.spring(scaleAnim, { toValue: 1, friction: 7, tension: 65, useNativeDriver: true }),
        ]).start();
    }, [current, opacityAnim, scaleAnim]);

    const handleButtonPress = useCallback((btn) => {
        setQueue((prev) => prev.slice(1));
        if (typeof btn?.onPress === 'function') {
            setTimeout(() => {
                btn.onPress();
            }, 20);
        }
    }, []);

    const handleBackdropPress = useCallback(() => {
        if (!current) return;
        if (current.options?.cancelable === false) return;
        const cancelBtn = current.buttons.find((b) => b?.style === 'cancel');
        if (cancelBtn || current.buttons.length === 1) {
            handleButtonPress(cancelBtn || current.buttons[0]);
        }
    }, [current, handleButtonPress]);

    const theme = current
        ? ALERT_THEMES[inferAlertType(current.title, current.buttons, current.options?.type)] || ALERT_THEMES.info
        : ALERT_THEMES.info;

    const buttons = current?.buttons || [];
    const stackedButtons = buttons.length > 2;

    return (
        <AlertContext.Provider value={{ showAlert: appAlert }}>
            {children}
            <Modal
                visible={Boolean(current)}
                transparent
                animationType="none"
                statusBarTranslucent
                onRequestClose={handleBackdropPress}
            >
                <Pressable style={styles.backdrop} onPress={handleBackdropPress}>
                    <Animated.View
                        style={[
                            styles.overlayFill,
                            { opacity: opacityAnim },
                        ]}
                        pointerEvents="none"
                    />
                    <Pressable onPress={(e) => e.stopPropagation()} style={styles.cardWrap}>
                        <Animated.View
                            style={[
                                styles.card,
                                {
                                    opacity: opacityAnim,
                                    transform: [{ scale: scaleAnim }],
                                },
                            ]}
                        >
                            <View style={[styles.iconCircle, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                                <Ionicons name={theme.icon} size={30} color={theme.color} />
                            </View>

                            {current?.title ? (
                                <Text style={styles.title}>{current.title}</Text>
                            ) : null}

                            {current?.message ? (
                                <Text style={styles.message}>{current.message}</Text>
                            ) : null}

                            <View style={[styles.btnRow, stackedButtons && styles.btnStack]}>
                                {buttons.map((btn, idx) => {
                                    const isCancel = btn?.style === 'cancel';
                                    const isDestructive = btn?.style === 'destructive';
                                    const isPrimary = !isCancel && !isDestructive && (idx === buttons.length - 1 || buttons.length === 1);

                                    return (
                                        <TouchableOpacity
                                            key={`${btn?.text || 'btn'}-${idx}`}
                                            activeOpacity={0.82}
                                            onPress={() => handleButtonPress(btn)}
                                            style={[
                                                styles.btn,
                                                stackedButtons ? styles.btnFull : styles.btnFlex,
                                                isCancel && styles.btnCancel,
                                                isDestructive && styles.btnDestructive,
                                                isPrimary && styles.btnPrimary,
                                                !isCancel && !isDestructive && !isPrimary && styles.btnSecondary,
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.btnText,
                                                    isCancel && styles.btnCancelText,
                                                    isDestructive && styles.btnDestructiveText,
                                                    isPrimary && styles.btnPrimaryText,
                                                    !isCancel && !isDestructive && !isPrimary && styles.btnSecondaryText,
                                                ]}
                                                numberOfLines={1}
                                            >
                                                {btn?.text || 'OK'}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </Animated.View>
                    </Pressable>
                </Pressable>
            </Modal>
        </AlertContext.Provider>
    );
}

export function useAppAlert() {
    const ctx = useContext(AlertContext);
    return ctx || { showAlert: appAlert };
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 26,
    },
    overlayFill: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(6, 20, 46, 0.56)',
    },
    cardWrap: {
        width: '100%',
        maxWidth: 360,
    },
    card: {
        backgroundColor: colors.white,
        borderRadius: 24,
        paddingHorizontal: 22,
        paddingTop: 24,
        paddingBottom: 20,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.22,
        shadowRadius: 24,
        elevation: 14,
    },
    iconCircle: {
        width: 60,
        height: 60,
        borderRadius: 30,
        borderWidth: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    title: {
        fontSize: 18,
        fontFamily: fonts.extraBold,
        color: colors.text,
        textAlign: 'center',
        marginBottom: 8,
    },
    message: {
        fontSize: 14,
        lineHeight: 20,
        fontFamily: fonts.medium,
        color: colors.muted,
        textAlign: 'center',
        marginBottom: 22,
    },
    btnRow: {
        flexDirection: 'row',
        width: '100%',
        gap: 10,
    },
    btnStack: {
        flexDirection: 'column',
    },
    btn: {
        height: 46,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
    },
    btnFlex: {
        flex: 1,
    },
    btnFull: {
        width: '100%',
    },
    btnPrimary: {
        backgroundColor: colors.primary,
    },
    btnSecondary: {
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    btnCancel: {
        backgroundColor: '#F3F4F6',
    },
    btnDestructive: {
        backgroundColor: '#EF4444',
    },
    btnText: {
        fontSize: 14,
        fontFamily: fonts.bold,
    },
    btnPrimaryText: {
        color: colors.white,
    },
    btnSecondaryText: {
        color: colors.primary,
    },
    btnCancelText: {
        color: '#4B5563',
    },
    btnDestructiveText: {
        color: colors.white,
    },
});
