import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { colors } from "../theme/colors";
import { fonts } from "../theme/typography";
import { appAlert } from "../context/AlertContext";
import { useAuth } from "../context/AuthContext";
import {
  deleteComplaint,
  fetchComplaintDetails,
  getComplaintStatusMeta,
  updateComplaintStatus,
} from "../services/complaintService";

const formatDate = (dateStr) => {
  if (!dateStr) return "-";
  const match = String(dateStr)
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})/);
  const parsed = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getInitials = (name) => {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
};

const STATUS_ACTIONS = [
  {
    key: "pending",
    code: 1,
    label: "Pending",
    icon: "time-outline",
    activeIcon: "time",
    color: "#B45309",
    soft: "#FFFBEB",
    border: "#FCD34D",
  },
  {
    key: "approved",
    code: 2,
    label: "Approve",
    icon: "checkmark-circle-outline",
    activeIcon: "checkmark-circle",
    color: "#047857",
    soft: "#ECFDF5",
    border: "#6EE7B7",
  },
  {
    key: "reject",
    code: 3,
    label: "Reject",
    icon: "close-circle-outline",
    activeIcon: "close-circle",
    color: "#B91C1C",
    soft: "#FEF2F2",
    border: "#FCA5A5",
  },
];

export default function ComplaintDetailsScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { clearSession } = useAuth();

  const routeComplaint = route?.params?.complaint || null;
  const complaintId = Number(
    route?.params?.complaintId || routeComplaint?.id || 0,
  );

  const [complaint, setComplaint] = useState(routeComplaint || {});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [slideAnim] = useState(() => new Animated.Value(20));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 50,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const loadDetails = useCallback(
    async (isRefresh = false) => {
      if (!complaintId) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else if (!routeComplaint) setLoading(true);

      try {
        const res = await fetchComplaintDetails(complaintId);
        if (res?.data) {
          setComplaint(res.data);
        }
      } catch (err) {
        if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
        if (err?.status === 401) {
          await clearSession();
          return;
        }
        appAlert(
          "Error",
          err?.message || "Unable to load complaint details.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [complaintId, routeComplaint, clearSession],
  );

  useFocusEffect(
    useCallback(() => {
      loadDetails(false);
    }, [loadDetails]),
  );

  const statusMeta = getComplaintStatusMeta(
    complaint?.status,
    complaint?.status_label,
  );

  const handleCall = () => {
    const clean = String(complaint?.mobile || "").replace(/[^\d+]/g, "");
    if (!clean) {
      appAlert("No Mobile", "No phone number is saved for this complaint.");
      return;
    }
    Linking.openURL(`tel:${clean}`).catch(() => {
      appAlert("Error", "Unable to open phone dialer.");
    });
  };

  const handleStatusChange = async (action) => {
    if (!complaintId || updatingStatus || statusMeta.code === action.code)
      return;
    setUpdatingStatus(true);
    try {
      const res = await updateComplaintStatus(complaintId, action.key);
      if (res?.data) {
        setComplaint(res.data);
      } else {
        setComplaint((prev) => ({
          ...prev,
          status: action.code,
          status_label: action.label,
        }));
      }
      appAlert(
        "Updated",
        res?.message || `Complaint marked as ${action.label}.`,
      );
    } catch (err) {
      if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
      if (err?.status === 401) {
        await clearSession();
        return;
      }
      appAlert(
        "Update Failed",
        err?.message || "Unable to update complaint status.",
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const confirmDelete = () => {
    if (!complaintId || deleting) return;
    appAlert(
      "Delete Complaint",
      "Are you sure you want to delete this complaint record?",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: handleDelete },
      ],
    );
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await deleteComplaint(complaintId);
      appAlert(
        "Deleted",
        res?.message || "Complaint deleted successfully.",
        [{ text: "OK", onPress: () => navigation.goBack() }],
      );
    } catch (err) {
      if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
      if (err?.status === 401) {
        await clearSession();
        return;
      }
      appAlert(
        "Delete Failed",
        err?.message || "Unable to delete complaint.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const customerAddress = [complaint?.address, complaint?.area]
    .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
    .join(", ");

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDetails(true)}
            tintColor={colors.primary}
            progressViewOffset={insets.top}
          />
        }
      >
        {/* --- HEADER (scrolls with content) --- */}
        <LinearGradient
          colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.header, { paddingTop: insets.top + 12 }]}
        >
          <View style={styles.topRow}>
            <TouchableOpacity
              style={styles.backBtn}
              activeOpacity={0.8}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={20} color={colors.white} />
            </TouchableOpacity>

            <Text style={styles.topTitle}>
              Complaint #{complaint?.id || complaintId}
            </Text>

            <View style={styles.headerTopActions}>
              <View style={styles.headerStatusPill}>
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: statusMeta.color },
                  ]}
                />
                <Text
                  style={[styles.headerStatusText, { color: statusMeta.color }]}
                >
                  {statusMeta.label}
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.headerDeleteBtn}
                onPress={confirmDelete}
                disabled={deleting}
                accessibilityLabel="Delete complaint"
              >
                {deleting ? (
                  <ActivityIndicator size="small" color="#FEE2E2" />
                ) : (
                  <Ionicons name="trash-outline" size={18} color="#FEE2E2" />
                )}
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.heroRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {getInitials(complaint?.name)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {complaint?.name || "Customer"}
              </Text>
              <View style={styles.heroSubRow}>
                <Ionicons
                  name="cube-outline"
                  size={14}
                  color="rgba(255,255,255,0.85)"
                />
                <Text style={styles.headerSub} numberOfLines={1}>
                  {complaint?.product_name || "Product complaint"}
                </Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        {loading && !complaint?.id ? (
          <View style={{ paddingVertical: 50, alignItems: "center" }}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            }}
          >
            {/* --- CUSTOMER CARD (overlaps header) --- */}
            <View style={[styles.card, styles.firstCard]}>
              <Text style={styles.sectionTitle}>Customer</Text>

              <View style={styles.infoRow}>
                <View style={styles.infoIcon}>
                  <Ionicons
                    name="call-outline"
                    size={18}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.infoBody}>
                  <Text style={styles.infoLabel}>Mobile Number</Text>
                  <Text style={styles.infoValue}>
                    {complaint?.mobile || "-"}
                  </Text>
                </View>
                {complaint?.mobile ? (
                  <TouchableOpacity
                    style={styles.callBtn}
                    activeOpacity={0.85}
                    onPress={handleCall}
                  >
                    <Ionicons name="call" size={18} color={colors.white} />
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <View style={styles.infoIcon}>
                  <Ionicons
                    name="location-outline"
                    size={18}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.infoBody}>
                  <Text style={styles.infoLabel}>Address / Area</Text>
                  <Text style={styles.infoValue}>{customerAddress || "-"}</Text>
                </View>
              </View>
            </View>

            {/* --- COMPLAINT CARD --- */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Complaint</Text>

              <View style={styles.issueBox}>
                <View style={styles.issueIcon}>
                  <Ionicons name="warning" size={18} color="#D97706" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.issueLabel}>REPORTED ISSUE</Text>
                  <Text style={styles.issueValue}>
                    {complaint?.issue || "-"}
                  </Text>
                </View>
              </View>

              {complaint?.complain_details ? (
                <View style={styles.detailsBox}>
                  <Text style={styles.infoLabel}>Additional Details</Text>
                  <Text style={styles.detailsText}>
                    {complaint.complain_details}
                  </Text>
                </View>
              ) : null}

              <View style={styles.tilesRow}>
                <View style={styles.tile}>
                  <Ionicons
                    name="cube-outline"
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={styles.tileLabel}>Product</Text>
                  <Text style={styles.tileValue} numberOfLines={2}>
                    {complaint?.product_name || "-"}
                  </Text>
                </View>
                <View style={styles.tile}>
                  <Ionicons
                    name="calendar-outline"
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={styles.tileLabel}>Logged On</Text>
                  <Text style={styles.tileValue}>
                    {formatDate(complaint?.created_at)}
                  </Text>
                </View>
              </View>

              {complaint?.serial_number ? (
                <View style={[styles.tile, { marginTop: 10, flex: 0 }]}>
                  <Ionicons
                    name="barcode-outline"
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={styles.tileLabel}>Serial / Model Number</Text>
                  <Text style={styles.tileValue}>
                    {complaint.serial_number}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* --- STATUS CARD --- */}
            <View style={styles.card}>
              <View style={styles.statusHeaderRow}>
                <View>
                  <Text style={[styles.sectionTitle, { marginBottom: 2 }]}>
                    Status
                  </Text>
                  <Text style={styles.statusSubText}>
                    Tap to change the status
                  </Text>
                </View>
                {updatingStatus ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : null}
              </View>

              <View style={styles.actionsRow}>
                {STATUS_ACTIONS.map((action) => {
                  const active = statusMeta.code === action.code;
                  return (
                    <TouchableOpacity
                      key={action.key}
                      activeOpacity={0.8}
                      disabled={updatingStatus || active}
                      onPress={() => handleStatusChange(action)}
                      style={[
                        styles.statusBtn,
                        active && {
                          backgroundColor: action.soft,
                          borderColor: action.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={active ? action.activeIcon : action.icon}
                        size={22}
                        color={active ? action.color : colors.muted}
                      />
                      <Text
                        style={[
                          styles.statusBtnLabel,
                          { color: active ? action.color : colors.muted },
                        ]}
                      >
                        {action.label}
                      </Text>
                      {active ? (
                        <View
                          style={[
                            styles.activeBar,
                            { backgroundColor: action.color },
                          ]}
                        />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  header: {
    paddingHorizontal: 20,
    paddingBottom: 56,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 22,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  topTitle: {
    color: colors.white,
    fontSize: 15,
    fontFamily: fonts.bold,
  },
  headerTopActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerDeleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(239, 68, 68, 0.28)",
    borderWidth: 1,
    borderColor: "rgba(254, 202, 202, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  headerStatusText: {
    fontSize: 12,
    fontFamily: fonts.extraBold,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.22)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.white,
    fontSize: 20,
    fontFamily: fonts.extraBold,
  },
  headerTitle: {
    color: colors.white,
    fontSize: 22,
    fontFamily: fonts.extraBold,
  },
  heroSubRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 3,
  },
  headerSub: {
    color: "rgba(255,255,255,0.88)",
    fontSize: 14,
    fontFamily: fonts.medium,
    flexShrink: 1,
  },

  card: {
    backgroundColor: colors.white,
    borderRadius: 20,
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 18,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 3,
  },
  firstCard: { marginTop: -32 },
  sectionTitle: {
    fontSize: 13,
    fontFamily: fonts.bold,
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 14,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  infoIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  infoBody: { flex: 1 },
  infoLabel: {
    fontSize: 11,
    fontFamily: fonts.medium,
    color: colors.muted,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 15,
    fontFamily: fonts.semiBold,
    color: colors.text,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
    opacity: 0.5,
  },
  callBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#10B981",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },

  issueBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 14,
    padding: 14,
  },
  issueIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
  },
  issueLabel: {
    fontSize: 10,
    fontFamily: fonts.bold,
    color: "#B45309",
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  issueValue: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: colors.text,
  },
  detailsBox: {
    backgroundColor: colors.inputBg,
    borderRadius: 14,
    padding: 14,
    marginTop: 10,
  },
  detailsText: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.text,
    lineHeight: 20,
    marginTop: 2,
  },
  tilesRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  tile: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
  },
  tileLabel: {
    fontSize: 11,
    fontFamily: fonts.medium,
    color: colors.muted,
    marginTop: 8,
  },
  tileValue: {
    fontSize: 14,
    fontFamily: fonts.semiBold,
    color: colors.text,
    marginTop: 2,
  },

  statusHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 14,
  },
  statusSubText: {
    fontSize: 12,
    fontFamily: fonts.medium,
    color: colors.muted,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  statusBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    gap: 6,
    overflow: "hidden",
  },
  statusBtnLabel: {
    fontSize: 13,
    fontFamily: fonts.bold,
  },
  activeBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
  },

  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 4,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "transparent",
  },
  deleteBtnText: {
    fontSize: 14,
    fontFamily: fonts.semiBold,
    color: colors.error,
  },
});
