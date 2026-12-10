import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Linking,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

function buildCheckoutHtml(checkoutPayload) {
    const order = checkoutPayload?.order || {};
    const plan = checkoutPayload?.plan || {};
    const razorpay = checkoutPayload?.razorpay || {};
    const prefill = checkoutPayload?.prefill || {};

    const options = {
        key: String(razorpay.key_id || ''),
        amount: Number(order.amount || 0),
        currency: String(order.currency || razorpay.currency || 'INR'),
        name: String(razorpay.company_name || 'FilterBook'),
        description: String(plan.name || 'Subscription Plan'),
        image: String(razorpay.logo_url || ''),
        order_id: String(order.id || ''),
        prefill: {
            name: String(prefill.name || ''),
            email: String(prefill.email || ''),
            contact: String(prefill.contact || ''),
        },
        notes: {
            plan_code: String(plan.code || ''),
        },
        theme: {
            color: String(razorpay.theme_color || '#0B5CAD'),
        },
        retry: {
            enabled: true,
            max_count: 2,
        },
    };

    const safeOptionsJson = JSON.stringify(options).replace(/</g, '\\u003c');

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Razorpay Checkout</title>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #F4F8FF;
    }
  </style>
</head>
<body>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <script>
    (function () {
      function send(type, payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, payload: payload || {} }));
        }
      }

      function launch() {
        if (typeof Razorpay === 'undefined') {
          send('script_error', { description: 'Unable to load Razorpay checkout script.' });
          return;
        }
        try {
          var cfg = ${safeOptionsJson};
          cfg.handler = function (res) {
            send('success', {
              razorpay_payment_id: res && res.razorpay_payment_id ? res.razorpay_payment_id : '',
              razorpay_order_id: res && res.razorpay_order_id ? res.razorpay_order_id : '',
              razorpay_signature: res && res.razorpay_signature ? res.razorpay_signature : ''
            });
          };
          cfg.modal = {
            ondismiss: function () {
              send('dismissed', {});
            },
            escape: true,
            confirm_close: true
          };
          var rzp = new Razorpay(cfg);
          rzp.on('payment.failed', function (err) {
            var info = (err && err.error) ? err.error : {};
            send('failed', {
              code: info.code || '',
              description: info.description || 'Payment failed. Please try again.',
              reason: info.reason || 'payment_failed'
            });
          });
          send('ready', {});
          rzp.open();
        } catch (e) {
          send('script_error', { description: e && e.message ? e.message : 'Unable to start Razorpay.' });
        }
      }

      if (document.readyState === 'complete') {
        launch();
      } else {
        window.addEventListener('load', launch);
      }
    })();
  </script>
</body>
</html>`;
}

export default function RazorpayCheckoutModal({
    visible,
    checkoutPayload,
    onSuccess,
    onCancel,
    onFailure,
}) {
    const insets = useSafeAreaInsets();
    const orderId = String(checkoutPayload?.order?.id || '');
    const [readyOrderId, setReadyOrderId] = useState('');
    const handledRef = useRef(false);
    const fallbackTimerRef = useRef(null);
    const webLoading = Boolean(visible && orderId && readyOrderId !== orderId);

    const html = useMemo(() => {
        if (!visible || !orderId) return '';
        return buildCheckoutHtml(checkoutPayload);
    }, [visible, orderId, checkoutPayload]);

    useEffect(() => {
        if (visible && orderId) {
            handledRef.current = false;
            fallbackTimerRef.current = setTimeout(() => {
                setReadyOrderId(orderId);
            }, 6000);
        }
        return () => {
            if (fallbackTimerRef.current) {
                clearTimeout(fallbackTimerRef.current);
                fallbackTimerRef.current = null;
            }
        };
    }, [visible, orderId]);

    const handleShouldStartLoad = (request) => {
        const url = String(request?.url || '');
        if (!url) return false;
        if (
            url.startsWith('http://') ||
            url.startsWith('https://') ||
            url.startsWith('about:') ||
            url.startsWith('blob:') ||
            url.startsWith('data:')
        ) {
            return true;
        }

        // Convert Android intent:// URLs to their scheme:// URI or browser fallback URL before opening
        let targetUrl = url;
        let fallbackUrl = '';
        if (url.startsWith('intent://')) {
            const schemeMatch = url.match(/scheme=([^;]+)/);
            const fallbackMatch = url.match(/S\.browser_fallback_url=([^;]+)/);
            if (fallbackMatch?.[1]) {
                try {
                    fallbackUrl = decodeURIComponent(fallbackMatch[1]);
                } catch {
                    fallbackUrl = fallbackMatch[1];
                }
            }
            if (schemeMatch?.[1]) {
                const hashIdx = url.indexOf('#Intent');
                const pathAndQuery = hashIdx > 9 ? url.slice(9, hashIdx) : url.slice(9);
                targetUrl = `${schemeMatch[1]}://${pathAndQuery}`;
            }
        }
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
            console.log('[PLAN_FLOW][CHECKOUT_INTENT] Opening external payment URI', {
                scheme: targetUrl.split(':')[0] || '',
                hasFallback: Boolean(fallbackUrl),
            });
        }
        Linking.openURL(targetUrl).catch(() => {
            if (targetUrl !== url) {
                Linking.openURL(url).catch(() => {
                    if (fallbackUrl) {
                        Linking.openURL(fallbackUrl).catch(() => {});
                    }
                });
            } else if (fallbackUrl) {
                Linking.openURL(fallbackUrl).catch(() => {});
            }
        });
        return false;
    };

    const handleMessage = (event) => {
        if (handledRef.current) return;
        let parsed = null;
        try {
            parsed = JSON.parse(event?.nativeEvent?.data || '{}');
        } catch {
            return;
        }

        if (parsed?.type === 'ready') {
            if (fallbackTimerRef.current) {
                clearTimeout(fallbackTimerRef.current);
                fallbackTimerRef.current = null;
            }
            setReadyOrderId(orderId);
            return;
        }

        if (parsed?.type === 'success') {
            handledRef.current = true;
            if (typeof __DEV__ !== 'undefined' && __DEV__) {
                console.log('[PLAN_FLOW][MODAL_SUCCESS]', {
                    orderId,
                    paymentId: parsed?.payload?.razorpay_payment_id || '',
                    hasSignature: Boolean(parsed?.payload?.razorpay_signature),
                });
            }
            onSuccess?.(parsed.payload);
            return;
        }

        if (parsed?.type === 'dismissed') {
            handledRef.current = true;
            if (typeof __DEV__ !== 'undefined' && __DEV__) {
                console.log('[PLAN_FLOW][MODAL_DISMISSED]', { orderId });
            }
            onCancel?.();
            return;
        }

        if (parsed?.type === 'failed' || parsed?.type === 'script_error') {
            handledRef.current = true;
            console.warn('[PLAN_FLOW][MODAL_FAILED]', { orderId, type: parsed?.type, payload: parsed?.payload });
            onFailure?.(parsed.payload || { description: 'Payment could not be completed.' });
        }
    };

    const planName = checkoutPayload?.plan?.name || 'Subscription Plan';
    const priceLabel = checkoutPayload?.plan?.price_label || (
        checkoutPayload?.order?.amount
            ? `₹${Math.round(Number(checkoutPayload.order.amount) / 100).toLocaleString('en-IN')}`
            : ''
    );
    const shortOrderRef = orderId ? `${orderId.slice(0, 14)}...` : '';

    const handleCancelPress = () => {
        if (!handledRef.current) {
            handledRef.current = true;
            onCancel?.();
        }
    };

    return (
        <Modal
            visible={Boolean(visible && html)}
            animationType="slide"
            onRequestClose={handleCancelPress}
        >
            <View style={[styles.container, { paddingBottom: insets.bottom }]}>
                <StatusBar style="light" />
                <LinearGradient
                    colors={[colors.primaryDark, '#0B4994', colors.primaryLight]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.topHeader, { paddingTop: insets.top + 12 }]}
                >
                    <View style={styles.topBar}>
                        <View style={styles.headerBadgeWrap}>
                            <Ionicons name="lock-closed" size={18} color="#A7F3D0" />
                        </View>
                        <View style={styles.titleBlock}>
                            <Text style={styles.topTitle} numberOfLines={1}>
                                {planName}
                            </Text>
                            <View style={styles.subBadgeRow}>
                                <Ionicons name="shield-checkmark" size={12} color="#A7F3D0" />
                                <Text style={styles.topSubtitle}>256-bit SSL • Razorpay Checkout</Text>
                            </View>
                        </View>
                        {priceLabel ? (
                            <View style={styles.amountPill}>
                                <Text style={styles.amountPillText}>{priceLabel}</Text>
                            </View>
                        ) : null}
                        <TouchableOpacity
                            style={styles.closeBtn}
                            activeOpacity={0.8}
                            onPress={handleCancelPress}
                        >
                            <Ionicons name="close" size={20} color={colors.white} />
                        </TouchableOpacity>
                    </View>
                </LinearGradient>

                <View style={styles.metaStrip}>
                    <View style={styles.metaMethodsWrap}>
                        <Ionicons name="card-outline" size={13} color={colors.primary} />
                        <Text style={styles.metaMethodsText}>UPI • Cards • Netbanking • Wallets</Text>
                    </View>
                    {shortOrderRef ? (
                        <Text style={styles.metaOrderText}>Ref: {shortOrderRef}</Text>
                    ) : null}
                </View>

                <View style={styles.webWrap}>
                    <WebView
                        source={{
                            html,
                            baseUrl: 'https://filterbook.visiontechnolabs.com',
                        }}
                        originWhitelist={['*']}
                        javaScriptEnabled
                        domStorageEnabled
                        thirdPartyCookiesEnabled
                        sharedCookiesEnabled
                        setSupportMultipleWindows={false}
                        onMessage={handleMessage}
                        onShouldStartLoadWithRequest={handleShouldStartLoad}
                        style={styles.webView}
                    />
                    {webLoading ? (
                        <View style={styles.loadingOverlay}>
                            <View style={styles.loadingCard}>
                                <View style={styles.loadingIconWrap}>
                                    <Ionicons name="shield-checkmark" size={26} color={colors.primary} />
                                </View>
                                <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 12 }} />
                                <Text style={styles.loadingTitle}>Connecting to Razorpay</Text>
                                <Text style={styles.loadingText}>
                                    Preparing encrypted checkout for {priceLabel || planName}...
                                </Text>
                                <View style={styles.loadingStepRow}>
                                    <Ionicons name="lock-closed" size={12} color="#059669" />
                                    <Text style={styles.loadingStepText}>Verified Merchant Gateway</Text>
                                </View>
                                <TouchableOpacity
                                    activeOpacity={0.8}
                                    style={styles.loadingCancelBtn}
                                    onPress={handleCancelPress}
                                >
                                    <Text style={styles.loadingCancelText}>Cancel Payment</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : null}
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F4F8FF',
    },
    topHeader: {
        paddingHorizontal: 16,
        paddingBottom: 14,
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    headerBadgeWrap: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.22)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    titleBlock: {
        flex: 1,
    },
    topTitle: {
        fontSize: 15.5,
        fontFamily: fonts.extraBold,
        color: colors.white,
    },
    subBadgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: 2,
    },
    topSubtitle: {
        fontSize: 11.5,
        fontFamily: fonts.semiBold,
        color: 'rgba(255,255,255,0.88)',
    },
    amountPill: {
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 10,
    },
    amountPillText: {
        fontSize: 13,
        fontFamily: fonts.extraBold,
        color: colors.white,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    metaStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 9,
        backgroundColor: '#EAF2FF',
        borderBottomWidth: 1,
        borderBottomColor: '#D6E4FA',
        gap: 8,
    },
    metaMethodsWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    metaMethodsText: {
        fontSize: 11.5,
        fontFamily: fonts.semiBold,
        color: colors.primaryDark,
    },
    metaOrderText: {
        fontSize: 11,
        fontFamily: fonts.medium,
        color: colors.muted,
    },
    webWrap: {
        flex: 1,
        position: 'relative',
    },
    webView: {
        flex: 1,
        backgroundColor: '#F4F8FF',
    },
    loadingOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#F4F8FF',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
    },
    loadingCard: {
        backgroundColor: colors.white,
        borderRadius: 24,
        paddingVertical: 28,
        paddingHorizontal: 24,
        width: '100%',
        maxWidth: 315,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#DCE8FA',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.1,
        shadowRadius: 18,
        elevation: 5,
    },
    loadingIconWrap: {
        width: 54,
        height: 54,
        borderRadius: 27,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#DBEAFE',
        alignItems: 'center',
        justifyContent: 'center',
    },
    loadingTitle: {
        fontSize: 17,
        fontFamily: fonts.extraBold,
        color: colors.text,
        marginTop: 14,
    },
    loadingText: {
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: fonts.medium,
        color: colors.muted,
        textAlign: 'center',
        marginTop: 5,
    },
    loadingStepRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 14,
        backgroundColor: '#ECFDF5',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    loadingStepText: {
        fontSize: 11,
        fontFamily: fonts.bold,
        color: '#047857',
    },
    loadingCancelBtn: {
        marginTop: 16,
        paddingHorizontal: 18,
        paddingVertical: 8,
        borderRadius: 12,
        backgroundColor: '#F1F5F9',
    },
    loadingCancelText: {
        fontSize: 12.5,
        fontFamily: fonts.bold,
        color: colors.muted,
    },
});
