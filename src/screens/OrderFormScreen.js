import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareView } from "../components/KeyboardAwareScrollView";
import { colors } from "../theme/colors";
import { fonts } from "../theme/typography";
import { appAlert } from "../context/AlertContext";
import { useAuth } from "../context/AuthContext";
import { addOrder, updateOrder } from "../services/orderService";
import { searchCustomersWithProducts } from "../services/amcService";
import { fetchProducts } from "../services/productService";

/* ------------------------------ helpers ------------------------------ */

const getTodayIso = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const isIsoDate = (str) => /^\d{4}-\d{2}-\d{2}$/.test(String(str || "").trim());

const addMonthsIso = (baseIso, monthsToAdd) => {
  const trimmed = String(baseIso || "").trim();
  if (!isIsoDate(trimmed)) return "";
  const [y, m, d] = trimmed.split("-").map(Number);
  const totalMonths = y * 12 + (m - 1) + Number(monthsToAdd || 0);
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIdx = ((totalMonths % 12) + 12) % 12;
  const lastDayOfTarget = new Date(targetYear, targetMonthIdx + 1, 0).getDate();
  const targetDay = Math.min(d, lastDayOfTarget);
  return `${targetYear}-${String(targetMonthIdx + 1).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`;
};

const computeFirstServiceDate = (purchaseIso, intervalMonths) => {
  const interval = Math.max(0, parseInt(intervalMonths || "0", 10) || 0);
  return addMonthsIso(purchaseIso, interval > 0 ? interval : 1);
};

const formatShortDate = (isoStr) => {
  if (!isIsoDate(isoStr)) return isoStr || "-";
  const [y, m, d] = isoStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatWholeRupees = (amount) => {
  const rounded = Math.round(Number(amount || 0));
  return `₹${rounded.toLocaleString("en-IN")}`;
};

const INTERVAL_PRESETS = ["3", "4", "6", "12"];
const EMI_DURATION_PRESETS = ["3", "6", "9", "12"];

/* ------------------------- small UI components ------------------------ */

function SectionHeader({ step, icon, title, subtitle, right }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.stepBadge}>
        <Ionicons name={icon} size={18} color={colors.white} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardSubtitle}>{subtitle || `Step ${step}`}</Text>
      </View>
      {right || null}
    </View>
  );
}

function Field({ label, required, icon, right, style, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.fieldWrap, style]}>
      {label ? (
        <View style={styles.labelRow}>
          <Text style={styles.inputLabel}>
            {label}
            {required ? <Text style={styles.required}> *</Text> : null}
          </Text>
          {right || null}
        </View>
      ) : null}
      <View style={[styles.inputBox, focused && styles.inputBoxFocused]}>
        {icon ? (
          <Ionicons
            name={icon}
            size={18}
            color={focused ? colors.primary : colors.muted}
          />
        ) : null}
        <TextInput
          placeholderTextColor="#9FB0C5"
          {...props}
          style={styles.input}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </View>
    </View>
  );
}

function Segmented({ options, value, onChange }) {
  return (
    <View style={styles.segmented}>
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <TouchableOpacity
            key={opt.key}
            activeOpacity={0.85}
            style={[styles.segBtn, active && styles.segBtnActive]}
            onPress={() => onChange(opt.key)}
          >
            <Ionicons
              name={opt.icon}
              size={16}
              color={active ? colors.primary : colors.muted}
            />
            <Text
              style={[styles.segBtnText, active && styles.segBtnTextActive]}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Stepper({ label, hint, value, onChange, min = 0, max = 60, suffix }) {
  const num = parseInt(value || "0", 10) || 0;
  return (
    <View style={styles.stepperCard}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperRow}>
        <TouchableOpacity
          activeOpacity={0.7}
          style={[styles.stepperBtn, num <= min && styles.stepperBtnDisabled]}
          disabled={num <= min}
          onPress={() => onChange(String(Math.max(min, num - 1)))}
        >
          <Ionicons
            name="remove"
            size={18}
            color={num <= min ? "#B6C2D2" : colors.primary}
          />
        </TouchableOpacity>

        <View style={styles.stepperValueWrap}>
          <TextInput
            style={styles.stepperValue}
            keyboardType="number-pad"
            value={String(value ?? "")}
            maxLength={2}
            onChangeText={(t) => onChange(t.replace(/\D/g, ""))}
          />
          {suffix ? <Text style={styles.stepperSuffix}>{suffix}</Text> : null}
        </View>

        <TouchableOpacity
          activeOpacity={0.7}
          style={[styles.stepperBtn, num >= max && styles.stepperBtnDisabled]}
          disabled={num >= max}
          onPress={() => onChange(String(Math.min(max, num + 1)))}
        >
          <Ionicons
            name="add"
            size={18}
            color={num >= max ? "#B6C2D2" : colors.primary}
          />
        </TouchableOpacity>
      </View>
      <Text style={styles.stepperHint}>{hint}</Text>
    </View>
  );
}

/* -------------------------------- screen ------------------------------- */

export default function OrderFormScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { clearSession } = useAuth();

  const mode = route?.params?.mode === "edit" ? "edit" : "add";
  const existingOrder = route?.params?.order || null;
  const isEdit = mode === "edit" && Boolean(existingOrder?.id);
  const orderId = Number(existingOrder?.id || 0);

  const initialPurchaseDate = existingOrder?.date_of_purchase || getTodayIso();
  const initialInterval =
    existingOrder?.service_interval !== undefined &&
    existingOrder?.service_interval !== null
      ? String(existingOrder.service_interval)
      : "3";

  const [customerMode, setCustomerMode] = useState("existing"); // 'existing' | 'new'
  const [serviceDateManual, setServiceDateManual] = useState(
    Boolean(isEdit && existingOrder?.start_service_date),
  );
  const [emiDateManual, setEmiDateManual] = useState(
    Boolean(isEdit && existingOrder?.emi_start_date),
  );

  const [form, setForm] = useState(() => ({
    customer_id: isEdit ? Number(existingOrder?.customer_id || 0) : 0,
    customer_name:
      existingOrder?.customer_name || existingOrder?.customer || "",
    customer_mobile:
      existingOrder?.customer_mobile || existingOrder?.phone || "",
    address: existingOrder?.customer_address || "",
    product_name: existingOrder?.product_name || existingOrder?.product || "",
    product_modal: existingOrder?.product_modal || "",
    price:
      existingOrder?.price !== undefined && existingOrder?.price !== null
        ? String(Math.round(Number(existingOrder.price)))
        : "",
    down_payment:
      existingOrder?.down_payment !== undefined &&
      existingOrder?.down_payment !== null
        ? String(Math.round(Number(existingOrder.down_payment)))
        : "0",
    payment_type: Number(existingOrder?.payment_type) === 1 ? "1" : "0",
    emi_month:
      existingOrder?.emi_duration && Number(existingOrder.emi_duration) > 0
        ? String(existingOrder.emi_duration)
        : "6",
    emi_date:
      existingOrder?.emi_start_date || addMonthsIso(initialPurchaseDate, 1),
    date_of_purchase: initialPurchaseDate,
    total_services:
      existingOrder?.total_services !== undefined &&
      existingOrder?.total_services !== null
        ? String(existingOrder.total_services)
        : "4",
    service_interval: initialInterval,
    start_service_date:
      existingOrder?.start_service_date ||
      computeFirstServiceDate(initialPurchaseDate, initialInterval),
  }));

  const [customerSearch, setCustomerSearch] = useState("");
  const [customerResults, setCustomerResults] = useState([]);
  const [searchingCustomers, setSearchingCustomers] = useState(false);
  const [inventoryProducts, setInventoryProducts] = useState([]);
  const [liveSearchProducts, setLiveSearchProducts] = useState(null);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  const [productDropdownSearch, setProductDropdownSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [slideAnim] = useState(() => new Animated.Value(20));
  const searchTimer = useRef(null);
  const productSearchTimer = useRef(null);
  const customerSearchSeqRef = useRef(0);
  const productSearchSeqRef = useRef(0);

  useEffect(() => {
    let active = true;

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

    const loadAllLiveProducts = async () => {
      try {
        const collected = [];
        const seen = new Set();
        let pageNum = 1;
        let totalPages = 1;

        do {
          const res = await fetchProducts({ page: pageNum, per_page: 100 });
          if (!active) return;

          const batch = Array.isArray(res?.data) ? res.data : [];
          batch.forEach((item) => {
            const key = String(item?.id ?? item?.name ?? "");
            if (key && !seen.has(key)) {
              seen.add(key);
              collected.push(item);
            }
          });

          totalPages = Math.max(
            1,
            Number(res?.meta?.total_pages ?? res?.meta?.last_page ?? 1),
          );
          pageNum += 1;
        } while (pageNum <= totalPages && pageNum <= 20);

        if (active) {
          setInventoryProducts(collected);
        }
      } catch (err) {
        if (err?.isStaleSession || err?.isPlanExpired || !active) return;
        if (err?.status === 401) {
          await clearSession();
        }
      } finally {
        if (active) setLoadingProducts(false);
      }
    };

    loadAllLiveProducts();

    return () => {
      active = false;
      if (searchTimer.current) clearTimeout(searchTimer.current);
      if (productSearchTimer.current) clearTimeout(productSearchTimer.current);
    };
  }, [clearSession, fadeAnim, slideAnim]);

  /* ----------------------------- handlers ----------------------------- */

  const handleSwitchCustomerMode = (nextMode) => {
    if (nextMode === customerMode) return;
    setCustomerMode(nextMode);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    customerSearchSeqRef.current += 1;
    setSearchingCustomers(false);
    setCustomerSearch("");
    setCustomerResults([]);
    setForm((prev) => ({
      ...prev,
      customer_id: 0,
      customer_name: "",
      customer_mobile: "",
      address: "",
    }));
  };

  const handleCustomerSearch = (text) => {
    if (customerMode === "new") return;
    setCustomerSearch(text);
    if (searchTimer.current) clearTimeout(searchTimer.current);

    if (!text.trim()) {
      customerSearchSeqRef.current += 1;
      setSearchingCustomers(false);
      setCustomerResults([]);
      return;
    }

    const reqId = ++customerSearchSeqRef.current;
    searchTimer.current = setTimeout(async () => {
      setSearchingCustomers(true);
      try {
        const res = await searchCustomersWithProducts(text);
        if (reqId !== customerSearchSeqRef.current) return;
        setCustomerResults(Array.isArray(res?.data) ? res.data : []);
      } catch (err) {
        if (err?.isStaleSession || err?.isPlanExpired || reqId !== customerSearchSeqRef.current) return;
        if (err?.status === 401) {
          await clearSession();
        }
      } finally {
        if (reqId === customerSearchSeqRef.current) {
          setSearchingCustomers(false);
        }
      }
    }, 300);
  };

  const handleSelectCustomer = (item) => {
    setForm((prev) => ({
      ...prev,
      customer_id: Number(item.id || 0),
      customer_name: item.name || "",
      customer_mobile: item.mobile || "",
      address: item.address || "",
    }));
    setCustomerResults([]);
    setCustomerSearch("");
  };

  const handleClearCustomer = () => {
    setForm((prev) => ({
      ...prev,
      customer_id: 0,
      customer_name: "",
      customer_mobile: "",
      address: "",
    }));
  };

  const handleProductDropdownSearch = (text) => {
    setProductDropdownSearch(text);
    if (productSearchTimer.current) clearTimeout(productSearchTimer.current);

    const trimmed = String(text || "").trim();
    if (!trimmed) {
      productSearchSeqRef.current += 1;
      setSearchingProducts(false);
      setLiveSearchProducts(null);
      return;
    }

    const reqId = ++productSearchSeqRef.current;
    productSearchTimer.current = setTimeout(async () => {
      setSearchingProducts(true);
      try {
        const res = await fetchProducts({
          search: trimmed,
          page: 1,
          per_page: 100,
        });
        if (reqId !== productSearchSeqRef.current) return;
        setLiveSearchProducts(Array.isArray(res?.data) ? res.data : []);
      } catch (err) {
        if (err?.isStaleSession || err?.isPlanExpired || reqId !== productSearchSeqRef.current) return;
        if (err?.status === 401) {
          await clearSession();
        }
      } finally {
        if (reqId === productSearchSeqRef.current) {
          setSearchingProducts(false);
        }
      }
    }, 250);
  };

  const handleSelectInventoryProduct = (prod) => {
    const rawPrice =
      prod.sell_price !== null &&
      prod.sell_price !== undefined &&
      Number(prod.sell_price) > 0
        ? Number(prod.sell_price)
        : Number(prod.purchase_price) > 0
          ? Number(prod.purchase_price)
          : 0;

    setForm((prev) => ({
      ...prev,
      product_name: prod.name || prev.product_name,
      product_modal: prod.brand || prev.product_modal,
      price: rawPrice > 0 ? String(Math.round(rawPrice)) : prev.price,
    }));
    setProductDropdownOpen(false);
    setProductDropdownSearch("");
    setLiveSearchProducts(null);
  };

  const handlePurchaseDateChange = (nextDate) => {
    setForm((prev) => {
      const next = { ...prev, date_of_purchase: nextDate };
      if (!isEdit && isIsoDate(nextDate)) {
        if (!serviceDateManual) {
          next.start_service_date = computeFirstServiceDate(
            nextDate,
            prev.service_interval,
          );
        }
        if (!emiDateManual) {
          next.emi_date = addMonthsIso(nextDate, 1);
        }
      }
      return next;
    });
  };

  const handleServiceIntervalChange = (val) => {
    const cleaned = String(val).replace(/\D/g, "");
    setForm((prev) => {
      const next = { ...prev, service_interval: cleaned };
      if (!isEdit && !serviceDateManual && isIsoDate(prev.date_of_purchase)) {
        next.start_service_date = computeFirstServiceDate(
          prev.date_of_purchase,
          cleaned,
        );
      }
      return next;
    });
  };

  const handleResetAutoServiceDate = () => {
    setServiceDateManual(false);
    if (isIsoDate(form.date_of_purchase)) {
      setForm((prev) => ({
        ...prev,
        start_service_date: computeFirstServiceDate(
          prev.date_of_purchase,
          prev.service_interval,
        ),
      }));
    }
  };

  /* ----------------------------- derived ----------------------------- */

  const filteredSuggestions = useMemo(() => {
    const query = productDropdownSearch.trim().toLowerCase();
    if (!query) {
      return Array.isArray(inventoryProducts) ? inventoryProducts : [];
    }

    const baseList = Array.isArray(liveSearchProducts)
      ? liveSearchProducts
      : inventoryProducts;
    if (!Array.isArray(baseList)) return [];

    if (Array.isArray(liveSearchProducts)) {
      return liveSearchProducts;
    }

    return baseList.filter((p) => {
      const n = String(p.name || "").toLowerCase();
      const b = String(p.brand || "").toLowerCase();
      const c = String(p.category_name || "").toLowerCase();
      const u = String(p.unit || "").toLowerCase();
      return (
        n.includes(query) ||
        b.includes(query) ||
        c.includes(query) ||
        u.includes(query)
      );
    });
  }, [inventoryProducts, liveSearchProducts, productDropdownSearch]);

  const servicePreviewDates = useMemo(() => {
    const count = Math.max(0, parseInt(form.total_services || "0", 10) || 0);
    const interval = Math.max(
      0,
      parseInt(form.service_interval || "0", 10) || 0,
    );
    if (count <= 0 || !isIsoDate(form.start_service_date)) return [];

    const list = [];
    const limit = Math.min(count, 6);
    for (let i = 0; i < limit; i += 1) {
      const dt = addMonthsIso(form.start_service_date, interval * i);
      list.push({ num: i + 1, date: dt });
    }
    return list;
  }, [form.total_services, form.service_interval, form.start_service_date]);

  const totalServicesNum = Math.max(
    0,
    parseInt(form.total_services || "0", 10) || 0,
  );
  const serviceIntervalNum = Math.max(
    0,
    parseInt(form.service_interval || "0", 10) || 0,
  );

  const priceVal = Math.round(Number(form.price) || 0);
  const downVal = Math.round(Number(form.down_payment) || 0);
  const emiMonthsVal = parseInt(form.emi_month || "0", 10) || 0;
  const financedAmount = Math.max(0, priceVal - downVal);
  const monthlyEmi =
    emiMonthsVal > 0 ? Math.round(financedAmount / emiMonthsVal) : 0;
  const isEmi = form.payment_type === "1";

  /* ------------------------------ submit ------------------------------ */

  const handleSubmit = async () => {
    if (saving) return;

    const cleanMobile = form.customer_mobile.replace(/\D/g, "");
    if (!isEdit && !form.customer_id) {
      if (customerMode === "existing") {
        appAlert(
          "Select Customer",
          "Search and select an existing customer, or switch to New Customer.",
        );
        return;
      }
      if (!form.customer_name.trim() || cleanMobile.length < 10) {
        appAlert(
          "Required Fields",
          "Please enter customer name and a 10-digit mobile number.",
        );
        return;
      }
    }
    if (!form.product_name.trim()) {
      appAlert("Required Fields", "Please enter or select a product name.");
      return;
    }
    const priceNum = Math.round(Number(form.price));
    if (form.price.trim() === "" || Number.isNaN(priceNum) || priceNum <= 0) {
      appAlert(
        "Invalid Price",
        "Please enter an order price greater than 0.",
      );
      return;
    }
    const downNum = Math.round(Number(form.down_payment || 0));
    if (Number.isNaN(downNum) || downNum < 0 || downNum > priceNum) {
      appAlert(
        "Invalid Amount",
        "Down payment must be between 0 and the order price.",
      );
      return;
    }
    if (!isIsoDate(form.date_of_purchase)) {
      appAlert(
        "Invalid Date",
        "Purchase date must be in YYYY-MM-DD format.",
      );
      return;
    }
    if (form.start_service_date.trim() && !isIsoDate(form.start_service_date)) {
      appAlert(
        "Invalid Date",
        "First service date must be in YYYY-MM-DD format.",
      );
      return;
    }

    const isEmiOrder = form.payment_type === "1";
    const emiMonthsNum = Math.max(0, parseInt(form.emi_month || "0", 10) || 0);
    if (isEmiOrder) {
      if (emiMonthsNum <= 0) {
        appAlert(
          "Invalid EMI Duration",
          "Please enter EMI duration in months greater than 0.",
        );
        return;
      }
      if (!isEdit && !isIsoDate(form.emi_date)) {
        appAlert(
          "Invalid Date",
          "First EMI date must be in YYYY-MM-DD format.",
        );
        return;
      }
    }

    setSaving(true);
    try {
      if (isEdit) {
        const editPayload = {
          product_name: form.product_name.trim(),
          product_modal: form.product_modal.trim(),
          date_of_purchase: form.date_of_purchase.trim(),
          price: priceNum,
          down_payment: downNum,
          payment_type: isEmiOrder ? 1 : 0,
          emi_month: isEmiOrder ? emiMonthsNum : 0,
          emi_date: isEmiOrder && isIsoDate(form.emi_date) ? form.emi_date.trim() : "",
          total_services: Math.max(
            0,
            parseInt(form.total_services || "0", 10) || 0,
          ),
          service_interval: Math.max(
            0,
            parseInt(form.service_interval || "0", 10) || 0,
          ),
        };
        if (form.start_service_date.trim() && isIsoDate(form.start_service_date)) {
          editPayload.start_service_date = form.start_service_date.trim();
        }
        const res = await updateOrder(orderId, editPayload);
        appAlert("Updated", res?.message || "Order updated successfully.", [
          { text: "OK", onPress: () => navigation.goBack() },
        ]);
      } else {
        const payload = {
          product_name: form.product_name.trim(),
          product_modal: form.product_modal.trim(),
          date_of_purchase: form.date_of_purchase.trim(),
          price: priceNum,
          down_payment: downNum,
          payment_type: isEmiOrder ? 1 : 0,
          emi_month: isEmiOrder ? emiMonthsNum : 0,
          emi_date: isEmiOrder ? form.emi_date.trim() : "",
          total_services: Math.max(
            0,
            parseInt(form.total_services || "0", 10) || 0,
          ),
          service_interval: Math.max(
            0,
            parseInt(form.service_interval || "0", 10) || 0,
          ),
        };
        if (form.start_service_date.trim()) {
          payload.start_service_date = form.start_service_date.trim();
        }
        if (form.customer_id > 0) {
          payload.customer_id = form.customer_id;
          payload.customer_mobile = cleanMobile.slice(-10);
        } else {
          payload.customer_name = form.customer_name.trim();
          payload.customer_mobile = cleanMobile.slice(-10);
          payload.address = form.address.trim();
        }

        const res = await addOrder(payload);
        appAlert(
          "Order Created",
          res?.message || "Order added successfully.",
          [{ text: "OK", onPress: () => navigation.goBack() }],
        );
      }
    } catch (err) {
      if (err?.isStaleSession || err?.isPlanExpired || err?.isPlanExpired) return;
      if (err?.status === 401) {
        await clearSession();
        return;
      }
      appAlert(
        isEdit ? "Update Failed" : "Create Failed",
        err?.message || "Unable to save order.",
      );
    } finally {
      setSaving(false);
    }
  };

  /* ------------------------------ render ------------------------------ */

  const orderScrollRef = useRef(null);
  const orderScrollOffsetRef = useRef(0);

  const orderCode =
    existingOrder?.order_code || `ORD-${String(orderId).padStart(5, "0")}`;

  return (
    <KeyboardAwareView
      style={styles.container}
      scrollRef={orderScrollRef}
      scrollOffsetRef={orderScrollOffsetRef}
      bottomInsetOffset={74}
    >
      <StatusBar style="light" />

      <ScrollView
        ref={orderScrollRef}
        contentContainerStyle={{ paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={(e) => {
          orderScrollOffsetRef.current = Number(e?.nativeEvent?.contentOffset?.y || 0);
        }}
        scrollEventThrottle={16}
      >
        {/* --- HEADER (scrolls with content) --- */}
        <LinearGradient
          colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.header, { paddingTop: insets.top + 12 }]}
        >
          <View style={styles.headerTopRow}>
            <TouchableOpacity
              style={styles.backBtn}
              activeOpacity={0.8}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={20} color={colors.white} />
            </TouchableOpacity>
            <View style={styles.modePill}>
              <Ionicons
                name={isEdit ? "create-outline" : "add-circle-outline"}
                size={14}
                color={colors.white}
              />
              <Text style={styles.modePillText}>
                {isEdit ? "Editing" : "New Order"}
              </Text>
            </View>
          </View>

          <Text style={styles.headerTitle}>
            {isEdit ? `Edit ${orderCode}` : "Create New Order"}
          </Text>
          <Text style={styles.headerSub}>
            {isEdit
              ? "Update product, pricing and service schedule"
              : "Customer, payment plan and service schedule"}
          </Text>
        </LinearGradient>

        <Animated.View
          style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}
        >
          {/* --- STEP 1: CUSTOMER --- */}
          <View style={[styles.card, styles.firstCard]}>
            <SectionHeader
              step={1}
              icon="person"
              title="Customer"
              subtitle={isEdit ? "Order owner" : "Who is this order for?"}
              right={
                !isEdit && form.customer_id > 0 ? (
                  <TouchableOpacity
                    onPress={handleClearCustomer}
                    style={styles.linkBtn}
                  >
                    <Text style={styles.clearLink}>Change</Text>
                  </TouchableOpacity>
                ) : null
              }
            />

            {isEdit ? (
              <View style={styles.selectedCustomerCard}>
                <View style={styles.selectedCustomerAvatar}>
                  <Text style={styles.selectedCustomerAvatarText}>
                    {(form.customer_name || "C").charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedName}>
                    {form.customer_name || "Customer"}
                  </Text>
                  <Text style={styles.selectedSub}>
                    {form.customer_mobile || "-"}
                  </Text>
                </View>
              </View>
            ) : (
              <>
                <Segmented
                  value={customerMode}
                  onChange={handleSwitchCustomerMode}
                  options={[
                    {
                      key: "existing",
                      label: "Existing",
                      icon: "search-outline",
                    },
                    {
                      key: "new",
                      label: "New Customer",
                      icon: "person-add-outline",
                    },
                  ]}
                />

                {customerMode === "existing" ? (
                  <>
                    {form.customer_id === 0 ? (
                      <Field
                        style={{ marginTop: 14 }}
                        icon="search-outline"
                        placeholder="Search by name or mobile..."
                        value={customerSearch}
                        onChangeText={handleCustomerSearch}
                        right={
                          searchingCustomers ? (
                            <ActivityIndicator
                              size="small"
                              color={colors.primary}
                            />
                          ) : null
                        }
                      />
                    ) : null}

                    {customerResults.length > 0 ? (
                      <View style={styles.dropdownBox}>
                        {customerResults.map((c, idx) => (
                          <TouchableOpacity
                            key={c.id}
                            style={[
                              styles.dropdownItem,
                              idx === customerResults.length - 1 && {
                                borderBottomWidth: 0,
                              },
                            ]}
                            onPress={() => handleSelectCustomer(c)}
                          >
                            <View style={styles.dropdownAvatar}>
                              <Text style={styles.dropdownAvatarText}>
                                {String(c.name || "C")
                                  .charAt(0)
                                  .toUpperCase()}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.dropdownName}>{c.name}</Text>
                              <Text
                                style={styles.dropdownMeta}
                                numberOfLines={1}
                              >
                                {c.mobile}
                                {c.address ? ` • ${c.address}` : ""}
                              </Text>
                            </View>
                            <Ionicons
                              name="chevron-forward"
                              size={16}
                              color={colors.primary}
                            />
                          </TouchableOpacity>
                        ))}
                      </View>
                    ) : null}

                    {form.customer_id > 0 ? (
                      <View
                        style={[styles.selectedCustomerCard, { marginTop: 14 }]}
                      >
                        <View style={styles.selectedCustomerAvatar}>
                          <Text style={styles.selectedCustomerAvatarText}>
                            {(form.customer_name || "C")
                              .charAt(0)
                              .toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.selectedName}>
                            {form.customer_name}
                          </Text>
                          <Text style={styles.selectedSub}>
                            {form.customer_mobile}
                          </Text>
                          {form.address ? (
                            <Text style={styles.selectedAddr} numberOfLines={1}>
                              {form.address}
                            </Text>
                          ) : null}
                        </View>
                        <Ionicons
                          name="checkmark-circle"
                          size={22}
                          color="#10B981"
                        />
                      </View>
                    ) : null}
                  </>
                ) : (
                  <View style={{ marginTop: 4 }}>
                    <Field
                      label="Customer Name"
                      required
                      icon="person-outline"
                      placeholder="Enter full name"
                      value={form.customer_name}
                      onChangeText={(t) =>
                        setForm((p) => ({ ...p, customer_name: t }))
                      }
                    />
                    <Field
                      label="Mobile Number"
                      required
                      icon="call-outline"
                      placeholder="10-digit mobile number"
                      keyboardType="number-pad"
                      maxLength={10}
                      value={form.customer_mobile}
                      onChangeText={(t) =>
                        setForm((p) => ({
                          ...p,
                          customer_mobile: t.replace(/\D/g, ""),
                        }))
                      }
                    />
                    <Field
                      label="Address"
                      icon="location-outline"
                      placeholder="House no., area or locality"
                      value={form.address}
                      onChangeText={(t) =>
                        setForm((p) => ({ ...p, address: t }))
                      }
                    />
                  </View>
                )}
              </>
            )}
          </View>

          {/* --- STEP 2: PRODUCT & PRICING --- */}
          <View style={styles.card}>
            <SectionHeader
              step={2}
              icon="cube"
              title="Product & Pricing"
              subtitle="What was purchased?"
              right={
                <View style={[styles.payBadge, isEmi && styles.payBadgeEmi]}>
                  <View
                    style={[
                      styles.payDot,
                      isEmi && { backgroundColor: "#0284C7" },
                    ]}
                  />
                  <Text
                    style={[styles.payBadgeText, isEmi && { color: "#0284C7" }]}
                  >
                    {isEmi ? "EMI" : "Cash"}
                  </Text>
                </View>
              }
            />

            {loadingProducts ? (
              <View style={styles.prodLoadingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.prodLoadingText}>
                  Loading products from server...
                </Text>
              </View>
            ) : (
              <View style={styles.prodDropdownSection}>
                <View style={[styles.labelRow, { marginTop: 0 }]}>
                  <Text style={styles.inputLabel}>Select Product</Text>
                  <Text style={styles.hintText}>
                    {inventoryProducts.length} in catalog • Tap to autofill
                  </Text>
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.prodSelectTrigger,
                    productDropdownOpen && styles.prodSelectTriggerOpen,
                  ]}
                  onPress={() => setProductDropdownOpen((prev) => !prev)}
                >
                  <View style={styles.prodSelectIconWrap}>
                    <Ionicons
                      name="cube-outline"
                      size={17}
                      color={colors.primary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.prodSelectText,
                        !form.product_name && styles.prodSelectPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {form.product_name
                        ? form.product_name
                        : "Search & select product from catalog..."}
                    </Text>
                    {form.product_modal ? (
                      <Text style={styles.prodSelectSub} numberOfLines={1}>
                        {form.product_modal}
                        {priceVal > 0 ? ` • ${formatWholeRupees(priceVal)}` : ""}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons
                    name={productDropdownOpen ? "chevron-up" : "chevron-down"}
                    size={18}
                    color={colors.primary}
                  />
                </TouchableOpacity>

                {productDropdownOpen ? (
                  <View style={styles.prodDropdownPanel}>
                    <View style={styles.prodSearchWrap}>
                      <Ionicons
                        name="search-outline"
                        size={16}
                        color={colors.muted}
                        style={{ marginRight: 8 }}
                      />
                      <TextInput
                        style={styles.prodSearchInput}
                        placeholder="Search product name, brand..."
                        placeholderTextColor="#94A3B8"
                        value={productDropdownSearch}
                        onChangeText={handleProductDropdownSearch}
                        autoCapitalize="none"
                      />
                      {searchingProducts ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : productDropdownSearch.length > 0 ? (
                        <TouchableOpacity
                          onPress={() => handleProductDropdownSearch("")}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons
                            name="close-circle"
                            size={17}
                            color="#94A3B8"
                          />
                        </TouchableOpacity>
                      ) : null}
                    </View>

                    <ScrollView
                      nestedScrollEnabled
                      keyboardShouldPersistTaps="handled"
                      style={styles.prodDropdownScroll}
                    >
                      {filteredSuggestions.length === 0 ? (
                        <View style={styles.prodEmptyState}>
                          <Text style={styles.prodEmptyTitle}>
                            {searchingProducts
                              ? "Searching live catalog..."
                              : "No matching products found"}
                          </Text>
                          <Text style={styles.prodEmptySub}>
                            Enter custom product details below
                          </Text>
                        </View>
                      ) : (
                        filteredSuggestions.map((prod, idx) => {
                          const active =
                            form.product_name.trim().toLowerCase() ===
                            String(prod.name || "")
                              .trim()
                              .toLowerCase();
                          const dispPrice =
                            Number(prod.sell_price) > 0
                              ? prod.sell_price
                              : Number(prod.purchase_price) || 0;
                          const stockQty = Number(
                            prod.quantity ?? prod.stock ?? 0,
                          );
                          const isLast = idx === filteredSuggestions.length - 1;

                          return (
                            <TouchableOpacity
                              key={String(prod.id || prod.name || idx)}
                              activeOpacity={0.78}
                              style={[
                                styles.prodDropdownItem,
                                active && styles.prodDropdownItemActive,
                                isLast && { borderBottomWidth: 0 },
                              ]}
                              onPress={() => handleSelectInventoryProduct(prod)}
                            >
                              <View
                                style={[
                                  styles.prodIconWrap,
                                  active && styles.prodIconWrapActive,
                                ]}
                              >
                                <Ionicons
                                  name={active ? "checkmark" : "cube-outline"}
                                  size={14}
                                  color={active ? colors.white : colors.primary}
                                />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={[
                                    styles.prodName,
                                    active && { color: colors.primary },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {prod.name}
                                </Text>
                                <Text style={styles.prodMeta} numberOfLines={1}>
                                  {prod.brand ? `${prod.brand} • ` : ""}
                                  {prod.category_name
                                    ? `${prod.category_name} • `
                                    : ""}
                                  {stockQty > 0
                                    ? `${stockQty} in stock`
                                    : "In catalog"}
                                </Text>
                              </View>
                              <View style={styles.prodPricePill}>
                                <Text style={styles.prodPriceText}>
                                  {formatWholeRupees(dispPrice)}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </ScrollView>
                  </View>
                ) : null}
              </View>
            )}

            <Field
              label="Product Name"
              required
              icon="cube-outline"
              placeholder="e.g. Aqua guard"
              value={form.product_name}
              onChangeText={(t) => setForm((p) => ({ ...p, product_name: t }))}
            />
            <Field
              label="Model / Brand"
              icon="pricetag-outline"
              placeholder="Optional model or variant"
              value={form.product_modal}
              onChangeText={(t) => setForm((p) => ({ ...p, product_modal: t }))}
            />

            <View style={styles.twoCol}>
              <Field
                style={{ flex: 1 }}
                label="Order Price"
                required
                icon="cash-outline"
                placeholder="12000"
                keyboardType="number-pad"
                value={form.price}
                onChangeText={(t) =>
                  setForm((p) => ({ ...p, price: t.replace(/\D/g, "") }))
                }
              />
              <Field
                style={{ flex: 1 }}
                label="Down Payment"
                icon="wallet-outline"
                placeholder="0"
                keyboardType="number-pad"
                value={form.down_payment}
                onChangeText={(t) =>
                  setForm((p) => ({ ...p, down_payment: t.replace(/\D/g, "") }))
                }
              />
            </View>

            <Field
              label="Purchase Date"
              required
              icon="calendar-outline"
              placeholder="YYYY-MM-DD"
              value={form.date_of_purchase}
              onChangeText={handlePurchaseDateChange}
              right={
                isIsoDate(form.date_of_purchase) ? (
                  <Text style={styles.datePreview}>
                    {formatShortDate(form.date_of_purchase)}
                  </Text>
                ) : null
              }
            />

            <View style={styles.labelRow}>
              <Text style={styles.inputLabel}>
                Payment Mode<Text style={styles.required}> *</Text>
              </Text>
            </View>
            <Segmented
              value={form.payment_type}
              onChange={(key) => setForm((p) => ({ ...p, payment_type: key }))}
              options={[
                { key: "0", label: "Cash", icon: "cash-outline" },
                { key: "1", label: "EMI Plan", icon: "card-outline" },
              ]}
            />

            {isEmi ? (
              <View style={styles.emiSection}>
                <View style={styles.twoCol}>
                  <Field
                    style={{ flex: 1 }}
                    label="EMI Months"
                    required
                    placeholder="6"
                    keyboardType="number-pad"
                    value={form.emi_month}
                    onChangeText={(t) =>
                      setForm((p) => ({
                        ...p,
                        emi_month: t.replace(/\D/g, ""),
                      }))
                    }
                  />
                  {!isEdit ? (
                    <Field
                      style={{ flex: 1.3 }}
                      label="First EMI Date"
                      required
                      placeholder="YYYY-MM-DD"
                      value={form.emi_date}
                      onChangeText={(t) => {
                        setEmiDateManual(true);
                        setForm((p) => ({ ...p, emi_date: t }));
                      }}
                    />
                  ) : null}
                </View>

                <View style={styles.presetRow}>
                  {EMI_DURATION_PRESETS.map((val) => {
                    const active = form.emi_month === val;
                    return (
                      <TouchableOpacity
                        key={val}
                        style={[
                          styles.presetChip,
                          active && styles.presetChipActive,
                        ]}
                        onPress={() =>
                          setForm((p) => ({ ...p, emi_month: val }))
                        }
                      >
                        <Text
                          style={[
                            styles.presetText,
                            active && styles.presetTextActive,
                          ]}
                        >
                          {val} months
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.emiPreviewBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.emiPreviewLabel}>Financed Amount</Text>
                    <Text style={styles.emiPreviewVal}>
                      {formatWholeRupees(financedAmount)}
                    </Text>
                  </View>
                  <View style={styles.emiDivider} />
                  <View style={{ flex: 1, alignItems: "flex-end" }}>
                    <Text style={styles.emiPreviewLabel}>Monthly EMI</Text>
                    <Text
                      style={[styles.emiPreviewVal, { color: colors.primary }]}
                    >
                      {formatWholeRupees(monthlyEmi)}
                      <Text style={styles.emiPerMonth}> /mo</Text>
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}
          </View>

          {/* --- STEP 3: SERVICE SCHEDULE --- */}
          <View style={styles.card}>
            <SectionHeader
              step={3}
              icon="construct"
              title="Service Schedule"
              subtitle={
                totalServicesNum > 0
                  ? `${totalServicesNum} visits • every ${serviceIntervalNum || 1} month${(serviceIntervalNum || 1) > 1 ? "s" : ""}`
                  : "No free services"
              }
            />

            <View style={styles.stepperRowWrap}>
              <Stepper
                label="Total Services"
                hint="Free visits"
                value={form.total_services}
                onChange={(v) => setForm((p) => ({ ...p, total_services: v }))}
                min={0}
                max={24}
              />
              <Stepper
                label="Interval"
                hint="Gap between visits"
                suffix="mo"
                value={form.service_interval}
                onChange={handleServiceIntervalChange}
                min={0}
                max={24}
              />
            </View>

            <View style={styles.presetRow}>
              {INTERVAL_PRESETS.map((val) => {
                const active = form.service_interval === val;
                return (
                  <TouchableOpacity
                    key={val}
                    style={[
                      styles.presetChip,
                      active && styles.presetChipActive,
                    ]}
                    onPress={() => handleServiceIntervalChange(val)}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        active && styles.presetTextActive,
                      ]}
                    >
                      Every {val}m
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {!isEdit ? (
              <Field
                label="First Service Date"
                icon="calendar-outline"
                placeholder="YYYY-MM-DD"
                value={form.start_service_date}
                onChangeText={(t) => {
                  setServiceDateManual(true);
                  setForm((p) => ({ ...p, start_service_date: t }));
                }}
                right={
                  serviceDateManual ? (
                    <TouchableOpacity
                      onPress={handleResetAutoServiceDate}
                      style={styles.linkBtn}
                    >
                      <Text style={styles.clearLink}>Reset auto</Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.autoTag}>Auto</Text>
                  )
                }
              />
            ) : null}

            {!isEdit && servicePreviewDates.length > 0 ? (
              <View style={styles.servicePreviewBox}>
                <View style={styles.servicePreviewHeader}>
                  <Ionicons name="calendar" size={14} color={colors.primary} />
                  <Text style={styles.servicePreviewTitle}>
                    Planned visits
                    {totalServicesNum > 6
                      ? ` (first 6 of ${totalServicesNum})`
                      : ""}
                  </Text>
                </View>
                {servicePreviewDates.map((item, idx) => (
                  <View key={item.num} style={styles.timelineRow}>
                    <View style={styles.timelineLeft}>
                      <View style={styles.timelineDot}>
                        <Text style={styles.timelineDotText}>{item.num}</Text>
                      </View>
                      {idx < servicePreviewDates.length - 1 ? (
                        <View style={styles.timelineLine} />
                      ) : null}
                    </View>
                    <Text style={styles.timelineDate}>
                      {formatShortDate(item.date)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </Animated.View>
      </ScrollView>

      {/* --- STICKY BOTTOM BAR --- */}
      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <View>
          <Text style={styles.barLabel}>
            {isEmi ? "Monthly EMI" : "Order Total"}
          </Text>
          <Text style={styles.barValue}>
            {isEmi
              ? `${formatWholeRupees(monthlyEmi)}/mo`
              : formatWholeRupees(priceVal)}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.8 }]}
          activeOpacity={0.88}
          disabled={saving}
          onPress={handleSubmit}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <>
              <Text style={styles.saveBtnText}>
                {isEdit ? "Update Order" : "Create Order"}
              </Text>
              <Ionicons name="arrow-forward" size={18} color={colors.white} />
            </>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAwareView>
  );
}

/* -------------------------------- styles -------------------------------- */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  // Header
  header: {
    paddingHorizontal: 20,
    paddingBottom: 56,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  modePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  modePillText: { color: colors.white, fontSize: 12, fontFamily: fonts.bold },
  headerTitle: {
    color: colors.white,
    fontSize: 24,
    fontFamily: fonts.extraBold,
  },
  headerSub: {
    color: "rgba(255,255,255,0.85)",
    marginTop: 4,
    fontSize: 13,
    fontFamily: fonts.medium,
  },

  // Cards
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
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  stepBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 16, fontFamily: fonts.bold, color: colors.text },
  cardSubtitle: {
    fontSize: 12,
    fontFamily: fonts.medium,
    color: colors.muted,
    marginTop: 1,
  },
  linkBtn: { paddingVertical: 4, paddingHorizontal: 4 },
  clearLink: { fontSize: 12, fontFamily: fonts.bold, color: colors.primary },

  // Fields
  fieldWrap: { marginTop: 12 },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    marginBottom: 6,
    minHeight: 18,
  },
  inputLabel: { fontSize: 12, fontFamily: fonts.semiBold, color: colors.muted },
  required: { color: colors.error },
  hintText: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.inputBg,
    gap: 8,
  },
  inputBoxFocused: {
    borderColor: colors.primary,
    backgroundColor: colors.white,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    fontFamily: fonts.medium,
    color: colors.text,
    height: "100%",
  },
  datePreview: {
    fontSize: 11.5,
    fontFamily: fonts.bold,
    color: colors.primary,
  },
  autoTag: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: "#059669",
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: "hidden",
  },
  twoCol: { flexDirection: "row", gap: 10 },

  // Segmented
  segmented: {
    flexDirection: "row",
    backgroundColor: "#EEF3FA",
    padding: 4,
    borderRadius: 14,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 42,
    borderRadius: 11,
  },
  segBtnActive: {
    backgroundColor: colors.white,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  segBtnText: { fontSize: 13, fontFamily: fonts.bold, color: colors.muted },
  segBtnTextActive: { color: colors.primary },

  // Customer
  selectedCustomerCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0F7FF",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    gap: 12,
  },
  selectedCustomerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedCustomerAvatarText: {
    color: colors.white,
    fontSize: 17,
    fontFamily: fonts.extraBold,
  },
  selectedName: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },
  selectedSub: {
    fontSize: 13,
    fontFamily: fonts.medium,
    color: colors.muted,
    marginTop: 2,
  },
  selectedAddr: {
    fontSize: 12,
    fontFamily: fonts.regular,
    color: colors.muted,
    marginTop: 2,
  },

  dropdownBox: {
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  dropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.05)",
  },
  dropdownAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  dropdownAvatarText: {
    fontSize: 14,
    fontFamily: fonts.extraBold,
    color: colors.primary,
  },
  dropdownName: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.text },
  dropdownMeta: {
    fontSize: 11.5,
    fontFamily: fonts.medium,
    color: colors.muted,
    marginTop: 2,
  },

  // Product
  payBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#D1FAE5",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  payBadgeEmi: { backgroundColor: "#E0F2FE" },
  payDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#059669",
    marginRight: 6,
  },
  payBadgeText: { fontSize: 11, fontFamily: fonts.bold, color: "#059669" },

  prodLoadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
  },
  prodLoadingText: {
    fontSize: 12,
    fontFamily: fonts.medium,
    color: colors.muted,
  },
  prodDropdownSection: {
    marginBottom: 4,
  },
  prodSelectTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  prodSelectTriggerOpen: {
    borderColor: colors.primary,
    backgroundColor: "#F8FBFF",
  },
  prodSelectIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  prodSelectText: {
    fontSize: 13.5,
    fontFamily: fonts.bold,
    color: colors.text,
  },
  prodSelectPlaceholder: {
    fontFamily: fonts.medium,
    color: "#94A3B8",
  },
  prodSelectSub: {
    fontSize: 11.5,
    fontFamily: fonts.medium,
    color: colors.primary,
    marginTop: 2,
  },
  prodDropdownPanel: {
    marginTop: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#BFDBFE",
    backgroundColor: colors.white,
    overflow: "hidden",
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  prodSearchWrap: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    height: 44,
    backgroundColor: "#F8FAFC",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  prodSearchInput: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: fonts.medium,
    color: colors.text,
    paddingVertical: 0,
  },
  prodDropdownScroll: {
    maxHeight: 240,
  },
  prodDropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  prodDropdownItemActive: {
    backgroundColor: "#EFF6FF",
  },
  prodEmptyState: {
    alignItems: "center",
    paddingVertical: 20,
    paddingHorizontal: 16,
  },
  prodEmptyTitle: {
    fontSize: 13,
    fontFamily: fonts.bold,
    color: colors.text,
  },
  prodEmptySub: {
    fontSize: 11.5,
    fontFamily: fonts.regular,
    color: colors.muted,
    marginTop: 3,
  },
  prodIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  prodIconWrapActive: { backgroundColor: colors.primary },
  prodPricePill: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  prodPriceText: {
    fontSize: 11,
    fontFamily: fonts.extraBold,
    color: "#059669",
  },
  prodName: {
    fontSize: 13,
    fontFamily: fonts.bold,
    color: colors.text,
    marginBottom: 2,
  },
  prodMeta: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted },

  // EMI
  emiSection: { marginTop: 4 },
  presetRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  presetChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: "center",
  },
  presetChipActive: { backgroundColor: "#EFF6FF", borderColor: colors.primary },
  presetText: { fontSize: 11.5, fontFamily: fonts.bold, color: colors.muted },
  presetTextActive: { color: colors.primary },
  emiPreviewBox: {
    marginTop: 14,
    padding: 14,
    borderRadius: 14,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    flexDirection: "row",
    alignItems: "center",
  },
  emiDivider: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: "#C7DBF7",
    marginHorizontal: 12,
  },
  emiPreviewLabel: {
    fontSize: 11,
    fontFamily: fonts.medium,
    color: colors.muted,
  },
  emiPreviewVal: {
    fontSize: 17,
    fontFamily: fonts.extraBold,
    color: colors.text,
    marginTop: 2,
  },
  emiPerMonth: {
    fontSize: 12,
    fontFamily: fonts.semiBold,
    color: colors.muted,
  },

  // Service schedule
  stepperRowWrap: { flexDirection: "row", gap: 10 },
  stepperCard: {
    flex: 1,
    backgroundColor: colors.inputBg,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  stepperLabel: {
    fontSize: 12,
    fontFamily: fonts.semiBold,
    color: colors.muted,
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    alignSelf: "stretch",
    marginTop: 8,
  },
  stepperBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperBtnDisabled: { backgroundColor: "#F1F5F9" },
  stepperValueWrap: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
  },
  stepperValue: {
    minWidth: 34,
    textAlign: "center",
    fontSize: 24,
    fontFamily: fonts.extraBold,
    color: colors.text,
    padding: 0,
  },
  stepperSuffix: { fontSize: 12, fontFamily: fonts.bold, color: colors.muted },
  stepperHint: {
    fontSize: 11,
    fontFamily: fonts.medium,
    color: colors.muted,
    marginTop: 6,
  },

  servicePreviewBox: {
    marginTop: 16,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#F8FAFF",
    borderWidth: 1,
    borderColor: "#DCE8FA",
  },
  servicePreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
  },
  servicePreviewTitle: {
    fontSize: 12.5,
    fontFamily: fonts.bold,
    color: colors.text,
  },
  timelineRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  timelineLeft: { alignItems: "center", width: 26 },
  timelineDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  timelineDotText: {
    fontSize: 11,
    fontFamily: fonts.extraBold,
    color: colors.white,
  },
  timelineLine: { width: 2, height: 16, backgroundColor: "#C7DBF7" },
  timelineDate: {
    fontSize: 14,
    fontFamily: fonts.semiBold,
    color: colors.text,
    paddingTop: 3,
    paddingBottom: 14,
  },

  // Bottom bar
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 12,
  },
  barLabel: { fontSize: 11, fontFamily: fonts.medium, color: colors.muted },
  barValue: {
    fontSize: 20,
    fontFamily: fonts.extraBold,
    color: colors.text,
    marginTop: 1,
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minWidth: 170,
    height: 52,
    paddingHorizontal: 22,
    borderRadius: 16,
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  saveBtnText: { fontSize: 15, fontFamily: fonts.bold, color: colors.white },
});
