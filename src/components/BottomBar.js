import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { appAlert } from "../context/AlertContext";
import { useAuth } from "../context/AuthContext";
import { colors } from "../theme/colors";
import { fonts } from "../theme/typography";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const ICONS = {
  Home: ["home", "home-outline"],
  Services: ["construct", "construct-outline"],
  Orders: ["cart", "cart-outline"],
  AMCs: ["shield-checkmark", "shield-checkmark-outline"],
  Profile: ["person", "person-outline"],
};

export default function BottomBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  const { planExpired } = useAuth();

  // Width of a single tab item
  const tabWidth = SCREEN_WIDTH / state.routes.length;

  // Animated values (held in state instead of refs, so they can be read during render)
  const [translateX] = useState(
    () => new Animated.Value(state.index * tabWidth),
  );
  const [iconScales] = useState(() =>
    state.routes.map(
      (_, i) => new Animated.Value(i === state.index ? 1.15 : 1),
    ),
  );

  // Trigger animation when the active tab changes
  useEffect(() => {
    // 1. Slide the pill indicator to the new tab
    Animated.spring(translateX, {
      toValue: state.index * tabWidth,
      useNativeDriver: true,
      friction: 7,
      tension: 60,
    }).start();

    // 2. Animate the icons (bounce the active one, shrink the inactive ones)
    Animated.parallel(
      iconScales.map((scale, index) =>
        Animated.spring(scale, {
          toValue: state.index === index ? 1.15 : 1,
          useNativeDriver: true,
          friction: 5,
          tension: 80,
        }),
      ),
    ).start();
  }, [state.index, tabWidth, translateX, iconScales]);

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {/* The sliding background pill */}
      <Animated.View
        style={[
          styles.slidingPill,
          {
            width: tabWidth,
            transform: [{ translateX }],
          },
        ]}
      >
        <View style={styles.pillInner} />
      </Animated.View>

      {/* The Tab Buttons */}
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key];
        const [active, inactive] = ICONS[route.name] || [
          "ellipse",
          "ellipse-outline",
        ];

        const onPress = () => {
          if (planExpired && route.name !== "Home") {
            appAlert(
              "Plan Expired",
              "Your subscription plan has expired. Please buy a plan to open this page.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Buy Plan",
                  onPress: () => {
                    const parent = navigation.getParent?.();
                    if (parent) parent.navigate("Plans");
                    else navigation.navigate("Plans");
                  },
                },
              ],
              { type: "warning" },
            );
            return;
          }
          const event = navigation.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <TouchableOpacity
            key={route.key}
            style={styles.tab}
            activeOpacity={0.7}
            onPress={onPress}
          >
            <Animated.View
              style={[
                styles.iconWrap,
                { transform: [{ scale: iconScales[index] }] },
              ]}
            >
              <Ionicons
                name={focused ? active : inactive}
                size={22}
                color={focused ? colors.white : colors.muted}
              />
            </Animated.View>
            <Text
              style={[styles.label, focused && styles.labelActive]}
              numberOfLines={1}
            >
              {options.title || route.name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    backgroundColor: colors.white,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 12,
    position: "relative", // Required for absolute positioning of the pill
  },
  // The animated sliding background
  slidingPill: {
    position: "absolute",
    top: 10, // Align with paddingTop
    height: 32, // Match iconWrap height
    alignItems: "center",
    justifyContent: "center",
  },
  pillInner: {
    width: 48, // The visible pill width
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  // Individual Tab Container
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1, // Keep text and icons above the sliding pill
  },
  // Icon wrapper (no background, just spacing)
  iconWrap: {
    width: 48,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  // Label styling
  label: {
    fontSize: 10,
    color: colors.muted,
    fontFamily: fonts.semiBold,
    textAlign: "center",
  },
  labelActive: {
    color: colors.primary,
    fontFamily: fonts.bold,
  },
});
