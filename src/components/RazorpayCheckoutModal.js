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
    const priceLabel = checkoutPayload?.plan?.price_label || '';

    return (
        <Modal
            visible={Boolean(visible && html)}
            animationType="slide"
            onRequestClose={() => {
                if (!handledRef.current) {
                    handledRef.current = true;
                    onCancel?.();
                }
            }}
        >
            <View style={[styles.container, { paddingTop: insets.top }]}>
                <View style={styles.topBar}>
                    <View style={styles.titleBlock}>
                        <Text style={styles.topTitle} numberOfLines={1}>
                            {planName}
                        </Text>
                        {priceLabel ? (
                            <Text style={styles.topSubtitle}>Secure Checkout • {priceLabel}</Text>
                        ) : null}
                    </View>
                    <TouchableOpacity
                        style={styles.closeBtn}
                        onPress={() => {
                            if (!handledRef.current) {
                                handledRef.current = true;
                                onCancel?.();
                            }
                        }}
                    >
                        <Ionicons name="close" size={20} color={colors.text} />
                    </TouchableOpacity>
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
                        <View style={styles.loadingOverlay} pointerEvents="none">
                            <View style={styles.loadingCard}>
                                <View style={styles.loadingIconWrap}>
                                    <Ionicons name="shield-checkmark" size={22} color={colors.primary} />
                                </View>
                                <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 6 }} />
                                <Text style={styles.loadingTitle}>Opening Secure Payment</Text>
                                <Text style={styles.loadingText}>
                                    Loading Razorpay UPI, Cards & Netbanking...
                                </Text>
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
        backgroundColor: colors.white,
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 18,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.white,
    },
    titleBlock: {
        flex: 1,
        marginRight: 12,
    },
    topTitle: {
        fontSize: 16,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    topSubtitle: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.primary,
        marginTop: 2,
    },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: colors.inputBg,
        alignItems: 'center',
        justifyContent: 'center',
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
        borderRadius: 22,
        paddingVertical: 26,
        paddingHorizontal: 24,
        width: '100%',
        maxWidth: 300,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#DCE8FA',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.08,
        shadowRadius: 16,
        elevation: 4,
    },
    loadingIconWrap: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    loadingTitle: {
        fontSize: 16,
        fontFamily: fonts.bold,
        color: colors.text,
        marginTop: 12,
    },
    loadingText: {
        fontSize: 12.5,
        fontFamily: fonts.medium,
        color: colors.muted,
        textAlign: 'center',
        marginTop: 4,
    },
});
