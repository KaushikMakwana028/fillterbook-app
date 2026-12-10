import React, { useCallback, useEffect, useRef } from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View, ActivityIndicator, AppState, StyleSheet } from 'react-native';
import {
  useFonts,
  Urbanist_400Regular,
  Urbanist_500Medium,
  Urbanist_600SemiBold,
  Urbanist_700Bold,
  Urbanist_800ExtraBold,
} from '@expo-google-fonts/urbanist';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';

import BottomBar from './src/components/BottomBar';
import AppLoadingScreen from './src/components/AppLoadingScreen';
import { AlertProvider, appAlert } from './src/context/AlertContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { markNotificationRead } from './src/services/notificationService';
import { reconcileStoredPendingPlanOrder } from './src/services/planService';
import {
  canUseRemotePush,
  checkForNewNotifications,
  ensureAndroidChannel,
  isRemotePushRegistered,
  markRemoteNotificationDelivered,
  registerDevicePushToken,
  resolveRouteFromPushData,
  syncScheduledLocalNotifications,
} from './src/services/pushNotificationHelper';
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import OtpVerifyScreen from './src/screens/OtpVerifyScreen';
import HomeScreen from './src/screens/HomeScreen';
import CustomersScreen from './src/screens/CustomersScreen';
import OrdersScreen from './src/screens/OrdersScreen';
import AmcContractsScreen from './src/screens/AmcContractsScreen';
import AmcFormScreen from './src/screens/AmcFormScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import ComplaintsScreen from './src/screens/ComplaintsScreen';
import ComplaintDetailsScreen from './src/screens/ComplaintDetailsScreen';
import ComplaintFormScreen from './src/screens/ComplaintFormScreen';

import { colors } from './src/theme/colors';
import ServicesScreen from './src/screens/ServicesScreen';
import ServiceDetailsScreen from './src/screens/ServiceDetailsScreen';
import OrderDetailsScreen from './src/screens/OrderDetailsScreen';
import OrderFormScreen from './src/screens/OrderFormScreen';
import AmcDetailsScreen from './src/screens/AmcDetailsScreen';
import ManageProfileScreen from './src/screens/ManageProfileScreen';
import CustomerDetailsScreen from './src/screens/CustomerDetailsScreen';
import NotificationDetailsScreen from './src/screens/NotificationDetailsScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import NotificationSettingsScreen from './src/screens/NotificationSettingsScreen';
import ProductsScreen from './src/screens/ProductsScreen';
import ProductDetailsScreen from './src/screens/ProductDetailsScreen';
import EmiScreen from './src/screens/EmiScreen';
import EmiDetailsScreen from './src/screens/EmiDetailsScreen';
import PlansScreen from './src/screens/PlansScreen';
import ContactUsScreen from './src/screens/ContactUsScreen';
import AboutUsScreen from './src/screens/AboutUsScreen';
import DeleteAccountScreen from './src/screens/DeleteAccountScreen';
import PlanExpiredScreen from './src/screens/PlanExpiredScreen';

SplashScreen.preventAutoHideAsync();

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef();

function ExpiredTabPlaceholder({ navigation }) {
  useEffect(() => {
    navigation.navigate('Home');
  }, [navigation]);
  return <View style={styles.loader} />;
}

function MainTabs() {
  const { planExpired } = useAuth();
  return (
    <Tab.Navigator
      tabBar={(props) => <BottomBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen
        name="Services"
        component={planExpired ? ExpiredTabPlaceholder : ServicesScreen}
        options={{ title: 'Services' }}
      />
      <Tab.Screen
        name="Orders"
        component={planExpired ? ExpiredTabPlaceholder : OrdersScreen}
        options={{ title: 'Orders' }}
      />
      <Tab.Screen
        name="AMCs"
        component={planExpired ? ExpiredTabPlaceholder : AmcContractsScreen}
        options={{ title: 'AMCs' }}
      />
      <Tab.Screen
        name="Profile"
        component={planExpired ? ExpiredTabPlaceholder : ProfileScreen}
        options={{ title: 'Profile' }}
      />
    </Tab.Navigator>
  );
}

function AppNavigator() {
  const [fontsLoaded] = useFonts({
    Urbanist_400Regular,
    Urbanist_500Medium,
    Urbanist_600SemiBold,
    Urbanist_700Bold,
    Urbanist_800ExtraBold,
  });
  const { isAuthenticated, authLoading, user, planExpired, refreshPlanStatus, setPlanStatus } = useAuth();
  const activeUserId = Number(user?.id || 0);
  const planExpiredRef = useRef(Boolean(planExpired));
  const pendingPushTarget = useRef(null);
  const handledNotifIds = useRef(new Set());
  const lastNotificationResponse = Notifications.useLastNotificationResponse();

  useEffect(() => {
    planExpiredRef.current = Boolean(planExpired);
  }, [planExpired]);

  const flushPendingPushNavigation = useCallback(() => {
    const target = pendingPushTarget.current;
    if (!target) return;
    if (!fontsLoaded || authLoading || !isAuthenticated || !navigationRef.isReady()) {
      return;
    }

    pendingPushTarget.current = null;
    if (target.storeId > 0 && activeUserId > 0 && target.storeId !== activeUserId) {
      return;
    }
    if (planExpired) {
      navigationRef.navigate('Plans');
      return;
    }
    if (target.notificationId > 0) {
      markNotificationRead(target.notificationId).catch(() => {});
    }
    navigationRef.navigate(target.name, target.params);
  }, [fontsLoaded, authLoading, isAuthenticated, activeUserId, planExpired]);

  const handleNotificationResponse = useCallback((response) => {
    if (!response) return;

    const reqId = response?.notification?.request?.identifier;
    if (reqId && handledNotifIds.current.has(reqId)) {
      return;
    }
    if (reqId) {
      handledNotifIds.current.add(reqId);
    }

    const data = response?.notification?.request?.content?.data || {};
    markRemoteNotificationDelivered(data);
    const target = resolveRouteFromPushData(data);
    pendingPushTarget.current = {
      ...target,
      storeId: Number(data?.store_id || 0),
      notificationId: Number(data?.notification_id || 0),
    };

    flushPendingPushNavigation();
  }, [flushPendingPushNavigation]);

  useEffect(() => {
    if (fontsLoaded && !authLoading) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, authLoading]);

  // Listen to foreground incoming notifications & background/closed-app notification taps immediately on mount
  useEffect(() => {
    const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification?.request?.content?.data || {};
      markRemoteNotificationDelivered(data);
    });

    const responseSub = Notifications.addNotificationResponseReceivedListener(
      handleNotificationResponse
    );

    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          handleNotificationResponse(response);
        }
      })
      .catch(() => {});

    return () => {
      receivedSub.remove();
      responseSub.remove();
    };
  }, [handleNotificationResponse]);

  useEffect(() => {
    if (lastNotificationResponse) {
      handleNotificationResponse(lastNotificationResponse);
    }
  }, [lastNotificationResponse, handleNotificationResponse]);

  // Flush any queued notification navigation once fonts, auth, and NavigationContainer are ready
  useEffect(() => {
    flushPendingPushNavigation();
  }, [flushPendingPushNavigation]);

  // Clear pending navigation if user explicitly logs out or switches admin accounts
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      pendingPushTarget.current = null;
      handledNotifIds.current.clear();
    }
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    pendingPushTarget.current = null;
    handledNotifIds.current.clear();
  }, [activeUserId]);

  // Handle low-RAM cold restart recovery after Razorpay / UPI payment
  useEffect(() => {
    if (authLoading || !isAuthenticated || !fontsLoaded) {
      return undefined;
    }

    let cancelled = false;
    (async () => {
      const recovered = await reconcileStoredPendingPlanOrder();
      if (cancelled || !recovered?.activated) return;

      const syncedStatus = recovered?.syncRes?.data?.plan_status || recovered?.syncRes?.data?.plan_summary || null;
      if (syncedStatus) {
        setPlanStatus?.(syncedStatus);
      } else {
        await refreshPlanStatus?.();
      }

      appAlert(
        'Payment Successful',
        `Your ${recovered?.pending?.planName || 'Subscription Plan'} payment was confirmed and your plan is now active.`,
        [
          { text: 'OK', style: 'cancel' },
          {
            text: 'View Plan',
            onPress: () => {
              if (navigationRef.isReady()) {
                navigationRef.navigate('Plans');
              }
            },
          },
        ],
        { type: 'success' }
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated, activeUserId, fontsLoaded, refreshPlanStatus, setPlanStatus]);

  // Register push token (awaited first) and check unread notifications after login / app start
  useEffect(() => {
    if (authLoading || !isAuthenticated) {
      return undefined;
    }

    let cancelled = false;
    let tokenSub = null;
    let pollTimer = null;
    let appStateSub = null;

    const initNotifications = async () => {
      try {
        await ensureAndroidChannel();
        if (cancelled) return;

        if (canUseRemotePush()) {
          // Do not trigger OS permission popup before HomeScreen renders; sync token silently if already granted
          const registered = await registerDevicePushToken('', { requestPermission: false });
          if (typeof __DEV__ !== 'undefined' && __DEV__) {
            console.log('[NOTIF_FLOW][APP_INIT] silent registerDevicePushToken result:', { activeUserId, registered });
          }
          if (cancelled) return;

          try {
            tokenSub = Notifications.addPushTokenListener(() => {
              // Always re-sync both native FCM and Expo tokens on OS token rotation
              registerDevicePushToken('', { requestPermission: false });
            });
          } catch {
            // Ignore remote push listener registration on unsupported runtimes (e.g., Expo Go Android)
          }
        } else if (typeof __DEV__ !== 'undefined' && __DEV__) {
          console.log('[NOTIF_FLOW][APP_INIT] Remote push unavailable on this runtime; relying on foreground poll fallback');
        }

        if (cancelled) return;
        syncScheduledLocalNotifications().catch(() => {});
        if (!planExpiredRef.current) {
          await checkForNewNotifications({ notifyIfNew: false });
        }
        if (cancelled) return;

        pollTimer = setInterval(() => {
          if (AppState.currentState === 'active' && !planExpiredRef.current) {
            checkForNewNotifications({ notifyIfNew: true });
          }
        }, 10000);

        appStateSub = AppState.addEventListener('change', (nextState) => {
          if (nextState === 'active') {
            refreshPlanStatus?.();
            if (canUseRemotePush() && !isRemotePushRegistered()) {
              registerDevicePushToken('', { requestPermission: false });
            }
            syncScheduledLocalNotifications().catch(() => {});
            if (!planExpiredRef.current) {
              checkForNewNotifications({ notifyIfNew: true });
            }
          }
        });
      } catch {
        // Denied permission or push failure must never crash the app
      }
    };

    initNotifications();

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      appStateSub?.remove();
      tokenSub?.remove();
    };
  }, [authLoading, isAuthenticated, activeUserId]);

  if (!fontsLoaded || authLoading) {
    return <AppLoadingScreen fontsLoaded={fontsLoaded} />;
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={flushPendingPushNavigation}
    >
      <Stack.Navigator
        key={isAuthenticated ? `auth-${activeUserId}-${planExpired ? 'expired' : 'active'}` : 'guest'}
        screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
      >
        {isAuthenticated ? (
          planExpired ? (
            <>
              {/* Plan Expired Limitation - only Home and Plans allowed */}
              <Stack.Screen name="Main" component={MainTabs} />
              <Stack.Screen name="Plans" component={PlansScreen} />
            </>
          ) : (
            <>
              {/* Main App Stack */}
              <Stack.Screen name="Main" component={MainTabs} />
              <Stack.Screen name="ServiceDetails" component={ServiceDetailsScreen} />
              <Stack.Screen name="OrderDetails" component={OrderDetailsScreen} />
              <Stack.Screen name="OrderForm" component={OrderFormScreen} />
              <Stack.Screen name="AmcDetails" component={AmcDetailsScreen} />
              <Stack.Screen name="AmcForm" component={AmcFormScreen} />
              <Stack.Screen name="ManageProfile" component={ManageProfileScreen} />
              <Stack.Screen name="Customers" component={CustomersScreen} />
              <Stack.Screen name="CustomerDetails" component={CustomerDetailsScreen} />
              <Stack.Screen name="Products" component={ProductsScreen} />
              <Stack.Screen name="ProductDetails" component={ProductDetailsScreen} />
              <Stack.Screen name="Emi" component={EmiScreen} />
              <Stack.Screen name="EmiDetails" component={EmiDetailsScreen} />
              <Stack.Screen name="Complaints" component={ComplaintsScreen} />
              <Stack.Screen name="ComplaintDetails" component={ComplaintDetailsScreen} />
              <Stack.Screen name="ComplaintForm" component={ComplaintFormScreen} />
              <Stack.Screen name="Notifications" component={NotificationsScreen} />
              <Stack.Screen name="NotificationDetails" component={NotificationDetailsScreen} />
              <Stack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
              <Stack.Screen name="Plans" component={PlansScreen} />
              <Stack.Screen name="ContactUs" component={ContactUsScreen} />
              <Stack.Screen name="AboutUs" component={AboutUsScreen} />
              <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} />
            </>
          )
        ) : (
          <>
            {/* Auth Stack */}
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" component={SignupScreen} />
            <Stack.Screen name="OtpVerify" component={OtpVerifyScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AlertProvider>
        <AuthProvider>
          <AppNavigator />
        </AuthProvider>
      </AlertProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
});