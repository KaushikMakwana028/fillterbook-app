import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import {
  useFonts,
  Urbanist_400Regular,
  Urbanist_500Medium,
  Urbanist_600SemiBold,
  Urbanist_700Bold,
  Urbanist_800ExtraBold,
} from '@expo-google-fonts/urbanist';
import * as SplashScreen from 'expo-splash-screen';

import BottomBar from './src/components/BottomBar';
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import OtpVerifyScreen from './src/screens/OtpVerifyScreen';
import HomeScreen from './src/screens/HomeScreen';
import CustomersScreen from './src/screens/CustomersScreen';
import OrdersScreen from './src/screens/OrdersScreen';
import AmcContractsScreen from './src/screens/AmcContractsScreen';
import ProfileScreen from './src/screens/ProfileScreen';
// import ComplaintsScreen from './src/screens/ComplaintsScreen'; // Uncomment when created

import { colors } from './src/theme/colors';
import ServicesScreen from './src/screens/ServicesScreen';
import ServiceDetailsScreen from './src/screens/ServiceDetailsScreen';
import OrderDetailsScreen from './src/screens/OrderDetailsScreen';
import AmcDetailsScreen from './src/screens/AmcDetailsScreen';
import ManageProfileScreen from './src/screens/ManageProfileScreen';
import CustomerDetailsScreen from './src/screens/CustomerDetailsScreen';
import NotificationDetailsScreen from './src/screens/NotificationDetailsScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';

SplashScreen.preventAutoHideAsync();

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={(props) => <BottomBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen name="Services" component={ServicesScreen} options={{ title: 'Services' }} />
      <Tab.Screen name="Orders" component={OrdersScreen} options={{ title: 'Orders' }} />
      {/* <Tab.Screen name="Complaints" component={ComplaintsScreen} options={{ title: 'Complaints' }} /> */}
      <Tab.Screen name="AMCs" component={AmcContractsScreen} options={{ title: 'AMCs' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile' }} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Urbanist_400Regular,
    Urbanist_500Medium,
    Urbanist_600SemiBold,
    Urbanist_700Bold,
    Urbanist_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName="Login"
          screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
        >
          {/* Auth Stack */}
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Signup" component={SignupScreen} />
          <Stack.Screen name="OtpVerify" component={OtpVerifyScreen} />

          {/* Main App Stack */}
          <Stack.Screen name="Main" component={MainTabs} />
          <Stack.Screen name="ServiceDetails" component={ServiceDetailsScreen} />
          <Stack.Screen name="OrderDetails" component={OrderDetailsScreen} />
          <Stack.Screen name="AmcDetails" component={AmcDetailsScreen} />
          <Stack.Screen name="ManageProfile" component={ManageProfileScreen} />
          <Stack.Screen name="Customers" component={CustomersScreen} />
          <Stack.Screen name="CustomerDetails" component={CustomerDetailsScreen} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} />
          <Stack.Screen name="NotificationDetails" component={NotificationDetailsScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
});