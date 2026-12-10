import React, { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Dimensions,
    Keyboard,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    View,
} from 'react-native';

/**
 * Measures keyboard overlap relative to `containerRef` and auto-scrolls any
 * focused TextInput above the keyboard without double-padding when Android
 * `adjustResize` already shrank the window.
 */
export function useKeyboardAvoidance({ containerRef, scrollRef, scrollOffsetRef, bottomInsetOffset = 0 }) {
    const [overlapHeight, setOverlapHeight] = useState(0);
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const kbHeightRef = useRef(0);
    const kbScreenYRef = useRef(0);
    const timerRef = useRef(null);
    const scrollTimerRef = useRef(null);

    const scrollFocusedIntoView = useCallback((containerY, containerBottom, effectiveKbY) => {
        if (!scrollRef?.current || kbHeightRef.current <= 0) return;

        const focusedInput = TextInput.State?.currentlyFocusedInput?.();
        if (!focusedInput || typeof focusedInput.measureInWindow !== 'function') return;

        focusedInput.measureInWindow((_ix, iy, _iw, ih) => {
            if (!Number.isFinite(iy) || !Number.isFinite(ih)) return;
            const visibleBottom = Math.min(containerBottom, effectiveKbY) - 22 - bottomInsetOffset;
            const inputBottom = iy + ih;
            const currentScroll = scrollOffsetRef?.current || 0;

            if (inputBottom > visibleBottom) {
                const delta = Math.round(inputBottom - visibleBottom);
                scrollRef.current?.scrollTo?.({
                    y: Math.max(0, currentScroll + delta),
                    animated: true,
                });
            } else if (iy < containerY + 12 && currentScroll > 0) {
                const delta = Math.round(containerY + 12 - iy);
                scrollRef.current?.scrollTo?.({
                    y: Math.max(0, currentScroll - delta),
                    animated: true,
                });
            }
        });
    }, [scrollRef, scrollOffsetRef, bottomInsetOffset]);

    const measureAndAdjust = useCallback(() => {
        const kbHeight = kbHeightRef.current;
        if (kbHeight <= 0) {
            setOverlapHeight(0);
            return;
        }

        const windowHeight = Dimensions.get('window').height;
        const effectiveKbY = kbScreenYRef.current > 0
            ? kbScreenYRef.current
            : Math.max(0, windowHeight - kbHeight);

        const node = containerRef?.current;
        if (!node || typeof node.measureInWindow !== 'function') {
            setOverlapHeight(kbHeight);
            return;
        }

        node.measureInWindow((_x, y, _w, h) => {
            if (!Number.isFinite(y) || !Number.isFinite(h)) return;
            const containerBottom = y + h;
            const nextOverlap = Math.max(0, Math.round(containerBottom - effectiveKbY));
            setOverlapHeight(nextOverlap);

            if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
            // Allow padding layout pass to settle before scrolling focused input
            scrollTimerRef.current = setTimeout(() => {
                scrollFocusedIntoView(y, containerBottom, effectiveKbY);
            }, 60);
        });
    }, [containerRef, scrollFocusedIntoView]);

    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

        const onShow = (e) => {
            const nextHeight = Number(e?.endCoordinates?.height || 0);
            const nextY = Number(e?.endCoordinates?.screenY || 0);
            const winHeight = Dimensions.get('window').height;

            kbHeightRef.current = nextHeight;
            kbScreenYRef.current = nextY > 0 ? nextY : Math.max(0, winHeight - nextHeight);
            setKeyboardHeight(nextHeight);

            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => {
                measureAndAdjust();
            }, Platform.OS === 'ios' ? 40 : 90);
        };

        const onHide = () => {
            if (timerRef.current) clearTimeout(timerRef.current);
            if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
            kbHeightRef.current = 0;
            kbScreenYRef.current = 0;
            setKeyboardHeight(0);
            setOverlapHeight(0);
        };

        const showSub = Keyboard.addListener(showEvent, onShow);
        const hideSub = Keyboard.addListener(hideEvent, onHide);
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
            if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
            showSub.remove();
            hideSub.remove();
        };
    }, [measureAndAdjust]);

    const handleInteraction = useCallback(() => {
        if (kbHeightRef.current <= 0) return;
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
            measureAndAdjust();
        }, 120);
    }, [measureAndAdjust]);

    return {
        overlapHeight,
        keyboardHeight,
        handleInteraction,
    };
}

/**
 * Container View that shrinks its inner area above the software keyboard on
 * both Android and iOS, and auto-scrolls an optional attached ScrollView ref.
 */
export function KeyboardAwareView({
    children,
    style,
    scrollRef,
    scrollOffsetRef,
    bottomInsetOffset = 0,
}) {
    const containerRef = useRef(null);
    const { overlapHeight, handleInteraction } = useKeyboardAvoidance({
        containerRef,
        scrollRef,
        scrollOffsetRef,
        bottomInsetOffset,
    });

    return (
        <View
            ref={containerRef}
            style={[style || styles.flex, overlapHeight > 0 ? { paddingBottom: overlapHeight } : null]}
            onTouchEndCapture={handleInteraction}
        >
            {children}
        </View>
    );
}

/**
 * Drop-in ScrollView replacement that avoids the software keyboard by resizing
 * its wrapper to sit above the keyboard and auto-scrolling focused TextInputs.
 */
const KeyboardAwareScrollView = forwardRef(function KeyboardAwareScrollView(
    {
        children,
        style,
        containerStyle,
        contentContainerStyle,
        extraScrollSpace = 20,
        onScroll,
        scrollEventThrottle = 16,
        keyboardShouldPersistTaps = 'handled',
        ...rest
    },
    forwardedRef
) {
    const containerRef = useRef(null);
    const internalScrollRef = useRef(null);
    const scrollOffsetRef = useRef(0);

    const setScrollRef = useCallback((node) => {
        internalScrollRef.current = node;
        if (typeof forwardedRef === 'function') {
            forwardedRef(node);
        } else if (forwardedRef) {
            forwardedRef.current = node;
        }
    }, [forwardedRef]);

    const { overlapHeight, keyboardHeight, handleInteraction } = useKeyboardAvoidance({
        containerRef,
        scrollRef: internalScrollRef,
        scrollOffsetRef,
    });

    const handleScroll = useCallback((e) => {
        scrollOffsetRef.current = Number(e?.nativeEvent?.contentOffset?.y || 0);
        if (onScroll) onScroll(e);
    }, [onScroll]);

    const mergedContentStyle = useMemo(() => {
        if (keyboardHeight <= 0 || extraScrollSpace <= 0) return contentContainerStyle;
        const flat = StyleSheet.flatten(contentContainerStyle) || {};
        const basePad = Number(flat.paddingBottom || 0);
        return [contentContainerStyle, { paddingBottom: basePad + extraScrollSpace }];
    }, [contentContainerStyle, keyboardHeight, extraScrollSpace]);

    return (
        <View
            ref={containerRef}
            style={[
                containerStyle || styles.flex,
                overlapHeight > 0 ? { paddingBottom: overlapHeight } : null,
            ]}
            onTouchEndCapture={handleInteraction}
        >
            <ScrollView
                ref={setScrollRef}
                style={style}
                contentContainerStyle={mergedContentStyle}
                keyboardShouldPersistTaps={keyboardShouldPersistTaps}
                onScroll={handleScroll}
                scrollEventThrottle={scrollEventThrottle}
                automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
                {...rest}
            >
                {children}
            </ScrollView>
        </View>
    );
});

/**
 * Container for <Modal> dialogs so form inputs inside modals stay scrollable
 * and visible above the software keyboard on Android and iOS.
 */
export function KeyboardAwareModalContainer({
    children,
    backdropStyle,
    scrollContentStyle,
}) {
    const containerRef = useRef(null);
    const scrollRef = useRef(null);
    const scrollOffsetRef = useRef(0);

    const { overlapHeight, handleInteraction } = useKeyboardAvoidance({
        containerRef,
        scrollRef,
        scrollOffsetRef,
    });

    const handleScroll = useCallback((e) => {
        scrollOffsetRef.current = Number(e?.nativeEvent?.contentOffset?.y || 0);
    }, []);

    return (
        <View
            ref={containerRef}
            style={[backdropStyle, overlapHeight > 0 ? { paddingBottom: overlapHeight } : null]}
            onTouchEndCapture={handleInteraction}
        >
            <ScrollView
                ref={scrollRef}
                contentContainerStyle={scrollContentStyle || styles.modalScrollDefault}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                onScroll={handleScroll}
                scrollEventThrottle={16}
            >
                {children}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    modalScrollDefault: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingVertical: 20,
    },
});

export default KeyboardAwareScrollView;
