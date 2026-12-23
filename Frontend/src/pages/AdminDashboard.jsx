import React, { useEffect, useState, useCallback, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  LayoutDashboard,
  ShoppingBag,
  UtensilsCrossed,
  Layers,
  Users,
  Store,
  Boxes,
  Bike,
  MapPinned,
  MapPin,
  CreditCard,
  ReceiptText,
  Tag,
  Gift,
  Megaphone,
  Star,
  Briefcase,
  LayoutTemplate,
  Bell,
  BarChart3,
  Headset,
  ShieldCheck,
  Settings,
  ShieldAlert,
  Search,
  Download,
  Volume2,
  VolumeX,
  Menu,
  X,
  Truck,
  Plus,
  Trash2,
  MessageCircle,
  ExternalLink,
  RefreshCw,
  Power,
  Copy,
  Eye,
  EyeOff,
  FileDown,
  Printer,
  Share2,
  XCircle,
  SlidersHorizontal,
} from "lucide-react";

import api, { API_BASE_URL } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { getSocket } from "../services/socket";
import InvoiceActions, { fetchInvoicePdfBlobUrl } from "../components/InvoiceActions";
import InvoiceDocument from "../components/InvoiceDocument";
import ActionMenu from "../components/admin/ActionMenu";
import AnalyticsOverview from "../components/admin/AnalyticsOverview";
import AdminCatalog from "./AdminCatalog";
import AdminCms from "./AdminCms";
import Support from "./Support";
import logo from "../assets/logo.png";

const ALL_ROLES = [
  "customer",
  "admin",
  "super_admin",
  "outlet_manager",
  "delivery_partner",
  "support_staff",
];

// Unique RG Biryani King Royal Indian musical ringtone (Raag Bhupali pentatonic motif)
// Plays continuously for 30s per cycle and stops immediately when stopRing() is called.
let activeRingCtx = null;
let activeRingTimers = [];

const getStoredRingVolume = () => {
  try {
    const v = Number(localStorage.getItem("rg_admin_ring_volume"));
    return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.7;
  } catch {
    return 0.7;
  }
};

const stopRing = () => {
  activeRingTimers.forEach((t) => clearTimeout(t));
  activeRingTimers = [];
  if (activeRingCtx) {
    try {
      activeRingCtx.close();
    } catch {
      // ignore
    }
    activeRingCtx = null;
  }
};

const playRing = (durationMs = 30000) => {
  try {
    stopRing();
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    activeRingCtx = ctx;
    const vol = Math.max(0.02, getStoredRingVolume() * 0.16);

    // Raag Bhupali ascending/descending notes (Sa Re Ga Pa Dha Sa' Dha Pa Ga Re Sa)
    const motif = [
      [261.63, 0.24], [293.66, 0.24], [329.63, 0.28], [392.00, 0.34],
      [440.00, 0.28], [523.25, 0.45], [440.00, 0.24], [392.00, 0.30],
      [329.63, 0.26], [293.66, 0.24], [261.63, 0.55], [0, 0.65],
    ];
    const motifSecs = motif.reduce((s, [, d]) => s + d, 0);
    const totalSecs = Math.max(4, durationMs / 1000);
    let offset = ctx.currentTime + 0.02;
    const endAt = ctx.currentTime + totalSecs;

    while (offset < endAt) {
      for (const [freq, dur] of motif) {
        if (offset >= endAt) break;
        if (freq > 0) {
          const osc = ctx.createOscillator();
          const harm = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "triangle";
          harm.type = "sine";
          osc.frequency.setValueAtTime(freq, offset);
          harm.frequency.setValueAtTime(freq * 1.5, offset); // soft tanpura fifth
          gain.gain.setValueAtTime(0.0001, offset);
          gain.gain.exponentialRampToValueAtTime(vol, offset + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, offset + dur);
          osc.connect(gain);
          harm.connect(gain);
          gain.connect(ctx.destination);
          osc.start(offset);
          harm.start(offset);
          osc.stop(offset + dur + 0.02);
          harm.stop(offset + dur + 0.02);
        }
        offset += dur;
      }
    }

    const cleanup = setTimeout(() => {
      if (activeRingCtx === ctx) stopRing();
    }, durationMs + 150);
    activeRingTimers.push(cleanup);
  } catch {
    // autoplay blocked until user gesture
  }
};

const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) arr[i] = raw.charCodeAt(i);
  return arr;
};

const BarChart = ({ data = [], labelKey, valueKey, color = "from-[#790d16] to-[#b91c1c]", prefix = "" }) => {
  const max = Math.max(1, ...data.map((d) => Number(d[valueKey] || 0)));
  if (!data.length) {
    return <p className="py-6 text-center text-xs text-[#6b5a54]">No database records in this range yet.</p>;
  }
  return (
    <div className="space-y-2.5">
      {data.map((item, idx) => {
        const val = Number(item[valueKey] || 0);
        const pct = Math.max(4, Math.round((val / max) * 100));
        return (
          <div key={item[labelKey] || idx} className="space-y-1 text-xs">
            <div className="flex justify-between gap-2">
              <span className="truncate font-medium text-[#33221c]">{item[labelKey]}</span>
              <span className="shrink-0 font-semibold text-[#790d16]">
                {prefix}
                {val.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#efe7df]">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${color} transition-all duration-500`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

const AdminDashboard = ({ initialSection = "dashboard" }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isSuperAdmin = user?.role === "super_admin";
  const [searchParams, setSearchParams] = useSearchParams();

  const urlTab = searchParams.get("tab") || initialSection || "dashboard";
  const [tab, setTabState] = useState(urlTab);

  // Keep browser Back/Forward & direct URL (?tab=...) synchronized with active sidebar section
  useEffect(() => {
    const next = searchParams.get("tab") || initialSection || "dashboard";
    if (next !== tab) setTabState(next);
  }, [searchParams, initialSection]);

  const setTab = useCallback(
    (nextTab) => {
      setTabState(nextTab);
      setSearchParams(
        (prev) => {
          const sp = new URLSearchParams(prev);
          sp.set("tab", nextTab);
          return sp;
        },
        { replace: false }
      );
    },
    [setSearchParams]
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Lock background scroll while mobile sidebar drawer is open
  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [sidebarOpen]);
  const [selectedOutlet, setSelectedOutlet] = useState("all");
  const [dateRange, setDateRange] = useState("30d");
  const [soundOn, setSoundOn] = useState(() => {
    try {
      const saved = localStorage.getItem("rg_admin_sound_enabled");
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });
  const soundRef = useRef(true);
  const [livePopup, setLivePopup] = useState(null);
  const [pendingOrderAlerts, setPendingOrderAlerts] = useState([]);
  const [pushDevices, setPushDevices] = useState([]);
  const [pushSupported] = useState(
    () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
  );
  const [pushPermission, setPushPermission] = useState(
    () => (typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported")
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [globalQuery, setGlobalQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchActiveIdx, setSearchActiveIdx] = useState(-1);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const searchBoxRef = useRef(null);
  const searchInputRef = useRef(null);

  // Core data states
  const [analytics, setAnalytics] = useState(null);
  const [orders, setOrders] = useState([]);
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [customers, setCustomers] = useState([]);
  const [outlets, setOutlets] = useState([]);
  const [editingOutletId, setEditingOutletId] = useState(null);
  const [outletForm, setOutletForm] = useState({});
  const [inventory, setInventory] = useState([]);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [riders, setRiders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [couponForm, setCouponForm] = useState({
    code: "",
    title: "",
    discountType: "PERCENTAGE",
    discountValue: 15,
    minCartValue: 299,
    maxDiscountAmount: 150,
    expiresAt: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });
  const [loyaltyData, setLoyaltyData] = useState({ config: null, grants: [] });
  const [franchiseData, setFranchiseData] = useState({ packages: [], enquiries: [] });
  const [deliveryPricing, setDeliveryPricing] = useState({ global: null, outlets: [] });
  const [integration, setIntegration] = useState(null);
  const [integrationSecrets, setIntegrationSecrets] = useState({
    apiKey: "",
    apiSecret: "",
    accessToken: "",
    webhookSecret: "",
  });
  const [billing, setBilling] = useState({
    invoices: [],
    summary: null,
    periodSales: null,
    q: "",
    paymentMethod: "all",
    paymentStatus: "all",
  });
  const [previewInvoice, setPreviewInvoice] = useState(null);
  const [previewPdfBusy, setPreviewPdfBusy] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [users, setUsers] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [sfxStatus, setSfxStatus] = useState(null);
  const [sfxShipments, setSfxShipments] = useState([]);
  const [sfxPincode, setSfxPincode] = useState("452010");
  const [sfxServiceResult, setSfxServiceResult] = useState(null);
  const [sfxOutletCheck, setSfxOutletCheck] = useState(null);
  const [sfxOutletChecking, setSfxOutletChecking] = useState(false);

  useEffect(() => {
    soundRef.current = soundOn;
    try {
      localStorage.setItem("rg_admin_sound_enabled", String(soundOn));
    } catch {
      // ignore storage errors
    }
  }, [soundOn]);

  const [ringVolume, setRingVolume] = useState(getStoredRingVolume);

  // Repeat full 30-second Royal Indian musical ringtone cycle until acknowledged
  useEffect(() => {
    if (!pendingOrderAlerts.length || !soundOn) {
      stopRing();
      return undefined;
    }
    playRing(30000);
    const timer = setInterval(() => {
      if (soundRef.current) playRing(30000);
    }, 30500);
    return () => {
      clearInterval(timer);
      stopRing();
    };
  }, [pendingOrderAlerts.length, soundOn]);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 4000);
  };

  const loadAnalytics = useCallback(async () => {
    try {
      const { data } = await api.get("/api/central-admin/analytics", {
        params: { outletId: selectedOutlet, range: dateRange },
      });
      setAnalytics(data);
      if (data?.outlets?.length) setOutlets(data.outlets);
    } catch {
      // handled silently
    }
  }, [selectedOutlet, dateRange]);

  const loadTabData = useCallback(
    async (active) => {
      try {
        if (active === "dashboard" || active === "analytics") {
          await loadAnalytics();
        } else if (active === "orders") {
          const [ordRes, shRes] = await Promise.all([
            api.get("/api/super-admin/orders", {
              params: {
                outletId: selectedOutlet !== "all" ? selectedOutlet : undefined,
                q: orderSearch || undefined,
                status: orderStatusFilter !== "all" ? orderStatusFilter : undefined,
              },
            }),
            api.get("/api/shadowfax/shipments").catch(() => ({ data: { shipments: [] } })),
          ]);
          setOrders(ordRes.data?.orders || []);
          setSfxShipments(shRes.data?.shipments || []);
        } else if (active === "customers") {
          const { data } = await api.get("/api/central-admin/customers");
          setCustomers(data.customers || []);
        } else if (active === "outlets") {
          const { data } = await api.get("/api/super-admin/outlets");
          setOutlets(data.outlets || []);
        } else if (active === "inventory") {
          const { data } = await api.get("/api/central-admin/inventory", {
            params: {
              outletId: selectedOutlet !== "all" ? selectedOutlet : undefined,
              lowStock: lowStockOnly ? "true" : undefined,
            },
          });
          setInventory(data.inventory || []);
        } else if (active === "riders" || active === "tracking") {
          const { data } = await api.get("/api/central-admin/live-riders", {
            params: { outletId: selectedOutlet !== "all" ? selectedOutlet : undefined },
          });
          setRiders(data.riders || []);
        } else if (active === "payments") {
          const { data } = await api.get("/api/central-admin/payments");
          setPayments(data.payments || []);
        } else if (active === "billing") {
          const params = {
            outletId: selectedOutlet !== "all" ? selectedOutlet : undefined,
            q: billing.q || undefined,
            paymentMethod: billing.paymentMethod !== "all" ? billing.paymentMethod : undefined,
            paymentStatus: billing.paymentStatus !== "all" ? billing.paymentStatus : undefined,
          };
          const [invRes, repRes] = await Promise.all([
            api.get("/api/invoices/admin/all", { params }),
            api.get("/api/invoices/admin/reports", { params }),
          ]);
          setBilling((p) => ({
            ...p,
            invoices: invRes.data?.invoices || [],
            summary: repRes.data?.summary || null,
            periodSales: repRes.data?.periodSales || null,
          }));
        } else if (active === "coupons") {
          const { data } = await api.get("/api/super-admin/coupons");
          setCoupons(data.coupons || []);
        } else if (active === "loyalty") {
          const { data } = await api.get("/api/loyalty/admin/overview");
          setLoyaltyData({ config: data.config || null, grants: data.grants || [] });
        } else if (active === "reviews") {
          const { data } = await api.get("/api/central-admin/reviews");
          setReviews(data.reviews || []);
        } else if (active === "franchise") {
          const [pRes, eRes] = await Promise.all([
            api.get("/api/franchise/admin/packages"),
            api.get("/api/franchise/admin/enquiries"),
          ]);
          setFranchiseData({ packages: pRes.data?.packages || [], enquiries: eRes.data?.enquiries || [] });
        } else if (active === "notifications") {
          const [alRes, devRes] = await Promise.all([
            api.get("/api/super-admin/alerts"),
            api.get("/api/push/devices").catch(() => ({ data: { devices: [] } })),
          ]);
          setAlerts(alRes.data?.alerts || []);
          setPushDevices(devRes.data?.devices || []);
        } else if (active === "staff" && isSuperAdmin) {
          const { data } = await api.get("/api/super-admin/users");
          setUsers(data.users || []);
        } else if (active === "settings") {
          const dpRes = await api.get("/api/delivery-pricing/admin");
          setDeliveryPricing({ global: dpRes.data?.global || null, outlets: dpRes.data?.outlets || [] });
          if (isSuperAdmin) {
            const intRes = await api.get("/api/central-admin/delivery-integration");
            setIntegration(intRes.data?.config || null);
          }
        } else if (active === "audit" && isSuperAdmin) {
          const { data } = await api.get("/api/super-admin/audit-logs");
          setAuditLogs(data.logs || []);
        } else if (active === "shipments") {
          const [stRes, shRes] = await Promise.all([
            api.get("/api/shadowfax/status"),
            api.get("/api/shadowfax/shipments", {
              params: { outletId: selectedOutlet !== "all" ? selectedOutlet : undefined },
            }),
          ]);
          setSfxStatus(stRes.data?.shadowfax || null);
          setSfxShipments(shRes.data?.shipments || []);
        }
      } catch (err) {
        flash(err.userMessage || "Failed to load section data.");
      }
    },
    [
      loadAnalytics,
      selectedOutlet,
      orderSearch,
      orderStatusFilter,
      lowStockOnly,
      billing.q,
      billing.paymentMethod,
      billing.paymentStatus,
      isSuperAdmin,
    ]
  );

  useEffect(() => {
    loadTabData(tab);
  }, [tab, selectedOutlet, dateRange, loadTabData]);

  // Global header search debounce with loading state & click-outside close
  useEffect(() => {
    const q = globalQuery.trim();
    if (q.length < 2) {
      setSearchResults(null);
      setSearchLoading(false);
      setSearchOpen(false);
      setSearchActiveIdx(-1);
      return;
    }
    setSearchLoading(true);
    setSearchOpen(true);
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get("/api/central-admin/search", { params: { q } });
        setSearchResults(data);
        setSearchActiveIdx(0);
      } catch {
        setSearchResults(null);
      } finally {
        setSearchLoading(false);
      }
    }, 260);
    return () => clearTimeout(t);
  }, [globalQuery]);

  useEffect(() => {
    const onDocDown = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, []);

  // Real-time Socket.IO alerts + multi-admin acknowledgement sync
  useEffect(() => {
    const socket = getSocket();
    const onNewOrder = (payload) => {
      const id = String(payload?.orderId || payload?.orderNumber || "");
      if (id) {
        setPendingOrderAlerts((prev) =>
          prev.some((p) => String(p.orderId || p.orderNumber) === id)
            ? prev
            : [payload, ...prev]
        );
      }
      if (soundRef.current) playRing();
      setLivePopup({
        title: `New Order #${payload.orderNumber}`,
        body: `₹${payload.amount} • ${payload.outletArea || "RG Kitchen"}`,
      });
      loadAnalytics();
    };
    const onOrderAck = (payload) => {
      const id = String(payload?.orderId || "");
      const num = String(payload?.orderNumber || "");
      setPendingOrderAlerts((prev) =>
        prev.filter((p) => String(p.orderId) !== id && String(p.orderNumber) !== num)
      );
      setLivePopup(null);
      loadAnalytics();
    };
    const onAdminAlert = (payload) => {
      if (soundRef.current) playRing();
      setLivePopup({ title: payload.title, body: payload.body });
      setTimeout(() => setLivePopup(null), 5000);
    };
    socket.on("order:new", onNewOrder);
    socket.on("order:acknowledged", onOrderAck);
    socket.on("admin:alert", onAdminAlert);
    if (!socket.connected) socket.connect();
    return () => {
      socket.off("order:new", onNewOrder);
      socket.off("order:acknowledged", onOrderAck);
      socket.off("admin:alert", onAdminAlert);
    };
  }, [loadAnalytics]);

  const handleEnablePush = async () => {
    if (!pushSupported) {
      flash("Push notifications are not supported by this browser.");
      return;
    }
    setPushBusy(true);
    try {
      const perm = await Notification.requestPermission();
      setPushPermission(perm);
      if (perm !== "granted") {
        flash("Notification permission was denied or dismissed.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const keyRes = await api.get("/api/push/public-key");
      const pubKey = keyRes.data?.publicKey;
      if (!pubKey) {
        flash("Server VAPID public key is not configured.");
        return;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(pubKey),
      });
      await api.post("/api/push/subscribe", {
        subscription: sub.toJSON(),
        deviceLabel: `${navigator.platform || "Device"} • ${navigator.userAgent.includes("Mobile") ? "Mobile" : "Desktop"}`,
      });
      flash("Push notifications enabled on this device!");
      loadTabData("notifications");
    } catch (err) {
      flash(err.userMessage || err.message || "Could not enable push notifications.");
    } finally {
      setPushBusy(false);
    }
  };

  const exportCsv = async (path, filename) => {
    const token = localStorage.getItem("rg_token");
    const res = await fetch(`${API_BASE_URL}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sidebarGroups = [
    {
      title: "Core",
      items: [
        { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
        { id: "orders", label: "Orders", icon: ShoppingBag },
        { id: "menu", label: "Menu Items", icon: UtensilsCrossed },
        { id: "categories", label: "Categories", icon: Layers },
        { id: "customers", label: "Customers", icon: Users },
      ],
    },
    {
      title: "Five Outlets & Delivery",
      items: [
        { id: "outlets", label: "Outlets (5)", icon: Store },
        { id: "inventory", label: "Inventory", icon: Boxes },
        { id: "shipments", label: "Shadowfax 360", icon: Truck },
      ],
    },
    {
      title: "Finance & Growth",
      items: [
        { id: "payments", label: "Payments", icon: CreditCard },
        { id: "billing", label: "Billing & Invoices", icon: ReceiptText },
        { id: "coupons", label: "Offers & Coupons", icon: Tag },
        { id: "loyalty", label: "Loyalty & Rewards", icon: Gift },
        { id: "marketing", label: "Marketing", icon: Megaphone },
        { id: "reviews", label: "Reviews", icon: Star },
        { id: "franchise", label: "Franchise", icon: Briefcase },
      ],
    },
    {
      title: "System & Control",
      items: [
        { id: "cms", label: "Website CMS", icon: LayoutTemplate },
        { id: "notifications", label: "Notifications", icon: Bell },
        { id: "analytics", label: "Analytics & Reports", icon: BarChart3 },
        { id: "support", label: "Support", icon: Headset },
        ...(isSuperAdmin ? [{ id: "staff", label: "Staff & Roles", icon: ShieldCheck }] : []),
        { id: "settings", label: "Settings & Delivery API", icon: Settings },
        ...(isSuperAdmin ? [{ id: "audit", label: "Audit Logs", icon: ShieldAlert }] : []),
      ],
    },
  ];

  const kpis = analytics?.kpis || {};
  const charts = analytics?.charts || {};

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-gradient-to-br from-[#faf6f0] via-[#fffdf9] to-[#f4ece3] text-[#33221c]">
      {/* Live Socket Toast */}
      {livePopup && (
        <div className="fixed right-4 top-20 z-50 w-72 rounded-2xl border border-[#f8c28b] bg-[#790d16] p-4 text-white shadow-2xl">
          <p className="text-[10px] uppercase tracking-widest text-[#f8c28b]">Live Alert</p>
          <p className="mt-1 text-sm font-semibold">{livePopup.title}</p>
          <p className="text-xs text-white/85">{livePopup.body}</p>
        </div>
      )}

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* CENTRAL SIDEBAR (Permanently Fixed 100vh on desktop, drawer on mobile) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-64 shrink-0 flex-col border-r border-[#790d16]/12 bg-[#fffdf9] shadow-sm transition-transform lg:z-40 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#790d16]/10 px-4 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <img src={logo} alt="RG Biryani King" className="h-9 w-9 object-contain" />
            <div className="leading-tight">
              <p className="text-sm font-bold text-[#790d16]">RG Biryani King</p>
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#15803d]">
                {isSuperAdmin ? "Super Admin" : "Central Admin"}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-[#790d16] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-5">
          {sidebarGroups.map((group) => (
            <div key={group.title}>
              <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-[#790d16]/55">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const cls = `flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-[#790d16] text-white shadow-sm"
                      : "text-[#33221c]/80 hover:bg-[#fff3ec] hover:text-[#790d16]"
                  }`;
                  if (item.link) {
                    return (
                      <Link key={item.id} to={item.link} className={cls}>
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="flex-1 text-left">{item.label}</span>
                        <ExternalLink className="h-3 w-3 opacity-50" />
                      </Link>
                    );
                  }
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={cls}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* MAIN WORKSPACE (Offset by fixed sidebar width on desktop, independently scrollable) */}
      <div className="flex h-dvh min-w-0 flex-1 flex-col overflow-hidden lg:pl-64">
        {/* TOP HEADER (Slim 58px on mobile, compact aligned bar on desktop) */}
        <header className="relative z-30 shrink-0 border-b border-[#790d16]/10 bg-[#fffdf9]/95 px-3 backdrop-blur-md md:px-6 md:py-2.5">
          <div className="flex h-[58px] items-center justify-between gap-2 md:h-auto">
            {/* Left: Hamburger (mobile) + Compact Logo (mobile/tablet) + Welcome */}
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open admin menu"
                className="shrink-0 rounded-lg border border-[#790d16]/15 bg-white p-1.5 text-[#790d16] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <img
                src={logo}
                alt="RG Biryani King"
                className="h-7 w-7 shrink-0 object-contain lg:hidden"
              />
              <div className="min-w-0">
                <h1 className="truncate text-xs font-bold leading-tight text-[#33221c] sm:text-sm md:text-base">
                  <span className="hidden md:inline">Welcome, </span>
                  <span className="text-[#790d16]">{user?.name || "Admin"}</span>
                </h1>
                <p className="hidden text-[10px] text-[#6b5a54] md:block">
                  Centralized 5-Outlet Pure Veg Command Center
                </p>
              </div>
            </div>

            {/* Right Mobile Compact Icons (< md) */}
            <div className="flex shrink-0 items-center gap-1 md:hidden">
              <button
                type="button"
                aria-label="Search dashboard"
                onClick={() => {
                  setMobileSearchOpen((v) => !v);
                  setMobileFiltersOpen(false);
                  setTimeout(() => searchInputRef.current?.focus(), 60);
                }}
                className={`rounded-lg border p-1.5 transition ${
                  mobileSearchOpen
                    ? "border-[#790d16] bg-[#790d16] text-white"
                    : "border-[#790d16]/15 bg-white text-[#790d16]"
                }`}
              >
                <Search className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Toggle filters"
                onClick={() => {
                  setMobileFiltersOpen((v) => !v);
                  setMobileSearchOpen(false);
                }}
                className={`rounded-lg border p-1.5 transition ${
                  mobileFiltersOpen
                    ? "border-[#790d16] bg-[#790d16] text-white"
                    : "border-[#790d16]/15 bg-white text-[#790d16]"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={soundOn ? "Mute order alerts" : "Enable order alerts"}
                onClick={() => setSoundOn((s) => !s)}
                className="rounded-lg border border-[#790d16]/15 bg-white p-1.5 text-[#790d16]"
              >
                {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                aria-label="Refresh data"
                onClick={() => loadTabData(tab)}
                className="rounded-lg border border-[#790d16]/15 bg-white p-1.5 text-[#790d16]"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>

            {/* Right Desktop Controls (>= md) */}
            <div className="hidden shrink-0 items-center gap-2 md:flex">
              <select
                value={selectedOutlet}
                onChange={(e) => setSelectedOutlet(e.target.value)}
                className="rounded-xl border border-[#790d16]/20 bg-white px-3 py-1.5 text-xs font-medium text-[#790d16]"
              >
                <option value="all">All Outlets ({outlets.length || 5})</option>
                {outlets.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.area} ({o.code})
                  </option>
                ))}
              </select>

              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-1.5 text-xs text-[#33221c]"
              >
                <option value="today">Today</option>
                <option value="7d">7 Days</option>
                <option value="30d">30 Days</option>
                <option value="90d">90 Days</option>
              </select>

              <button
                type="button"
                onClick={() => exportCsv("/api/super-admin/orders/export", "rg-orders-report.csv")}
                className="inline-flex items-center gap-1 rounded-xl bg-[#15803d] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#166534]"
                title="Export CSV report"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Report</span>
              </button>

              <button
                type="button"
                onClick={() => setSoundOn((s) => !s)}
                className="rounded-xl border border-[#790d16]/15 bg-white p-1.5 text-[#790d16]"
                title={soundOn ? "Mute alerts" : "Enable alert sound"}
              >
                {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => loadTabData(tab)}
                className="rounded-xl border border-[#790d16]/15 bg-white p-1.5 text-[#790d16]"
                title="Refresh data"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Expandable Mobile Filters Strip (hidden by default so mobile header stays ~58px) */}
          {mobileFiltersOpen && (
            <div className="flex items-center gap-1.5 border-t border-[#790d16]/10 py-2 md:hidden">
              <select
                value={selectedOutlet}
                onChange={(e) => setSelectedOutlet(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-[#790d16]/20 bg-white px-2 py-1.5 text-[11px] font-medium text-[#790d16]"
              >
                <option value="all">All Outlets ({outlets.length || 5})</option>
                {outlets.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.area} ({o.code})
                  </option>
                ))}
              </select>
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="shrink-0 rounded-lg border border-[#790d16]/15 bg-white px-2 py-1.5 text-[11px] text-[#33221c]"
              >
                <option value="today">Today</option>
                <option value="7d">7 Days</option>
                <option value="30d">30 Days</option>
                <option value="90d">90 Days</option>
              </select>
              <button
                type="button"
                onClick={() => exportCsv("/api/super-admin/orders/export", "rg-orders-report.csv")}
                className="inline-flex shrink-0 items-center rounded-lg bg-[#15803d] p-1.5 text-white"
                title="Export CSV"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* GLOBAL SEARCH (Overlay/expandable on mobile, always inline on md+ desktop) */}
          <div
            ref={searchBoxRef}
            className={`relative w-full ${
              mobileSearchOpen ? "border-t border-[#790d16]/10 py-2 md:border-t-0 md:py-0 md:pt-2" : "hidden md:block md:pt-2"
            }`}
          >
            {(() => {
              const qTrim = globalQuery.trim();
              const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const highlight = (text = "") => {
                const str = String(text || "");
                if (!qTrim || qTrim.length < 2) return str;
                const parts = str.split(new RegExp(`(${escapeRx(qTrim)})`, "gi"));
                return parts.map((part, i) =>
                  part.toLowerCase() === qTrim.toLowerCase() ? (
                    <mark key={i} className="rounded bg-[#f8c28b]/60 px-0.5 text-[#5a0a11]">
                      {part}
                    </mark>
                  ) : (
                    part
                  )
                );
              };

              const flatItems = searchResults
                ? [
                    ...(searchResults.orders || []).map((o) => ({
                      key: `ord-${o._id}`,
                      group: "Orders",
                      title: `#${o.orderNumber}`,
                      meta: `${o.deliveryAddress?.recipientName || "Customer"} • ₹${o.pricing?.grandTotal ?? 0} • ${o.status}`,
                      onSelect: () => {
                        setOrderSearch(o.orderNumber);
                        setTab("orders");
                      },
                    })),
                    ...(searchResults.customers || []).map((c) => ({
                      key: `cust-${c._id}`,
                      group: "Customers",
                      title: c.name || "Customer",
                      meta: `${c.mobile || "-"} ${c.email ? `• ${c.email}` : ""}`,
                      onSelect: () => setTab("customers"),
                    })),
                    ...(searchResults.products || []).map((p) => ({
                      key: `prod-${p._id}`,
                      group: "Products",
                      title: p.name,
                      meta: `₹${p.discountPrice ?? p.price}${p.sku ? ` • ${p.sku}` : ""} • ${p.isAvailable ? "In Stock" : "Out"}`,
                      onSelect: () => setTab("menu"),
                    })),
                    ...(searchResults.categories || []).map((cat) => ({
                      key: `cat-${cat._id}`,
                      group: "Categories",
                      title: cat.name,
                      meta: cat.isActive ? "Active" : "Disabled",
                      onSelect: () => setTab("categories"),
                    })),
                    ...(searchResults.outlets || []).map((out) => ({
                      key: `out-${out._id}`,
                      group: "Outlets",
                      title: `${out.code} — ${out.area}`,
                      meta: `${out.city || ""} ${out.pincode ? `• PIN ${out.pincode}` : ""}`,
                      onSelect: () => setTab("outlets"),
                    })),
                    ...(searchResults.coupons || []).map((cp) => ({
                      key: `cp-${cp._id}`,
                      group: "Coupons",
                      title: cp.code,
                      meta: `${cp.title} • ${cp.discountType === "PERCENTAGE" ? `${cp.discountValue}%` : `₹${cp.discountValue}`}`,
                      onSelect: () => setTab("coupons"),
                    })),
                    ...(searchResults.invoices || []).map((inv) => ({
                      key: `inv-${inv._id}`,
                      group: "Invoices",
                      title: inv.invoiceNumber,
                      meta: `#${inv.orderNumber} • ${inv.customer?.name || "Customer"} • ₹${inv.pricing?.grandTotal ?? 0}`,
                      onSelect: () => {
                        setBilling((p) => ({ ...p, q: inv.invoiceNumber }));
                        setTab("billing");
                      },
                    })),
                    ...(searchResults.shipments || []).map((sh) => ({
                      key: `sh-${sh._id}`,
                      group: "Shadowfax Shipments",
                      title: sh.awbNumber ? `AWB ${sh.awbNumber}` : `#${sh.orderNumber}`,
                      meta: `Order #${sh.orderNumber} • ${sh.status} (${sh.environment})`,
                      onSelect: () => setTab("shipments"),
                    })),
                  ]
                : [];

              const runItem = (item) => {
                item.onSelect();
                setSearchOpen(false);
                setMobileSearchOpen(false);
                setGlobalQuery("");
                setSearchActiveIdx(-1);
              };

              return (
                <>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#790d16]/60 md:top-[calc(50%+4px)]" />
                  <input
                    ref={searchInputRef}
                    value={globalQuery}
                    onFocus={() => {
                      if (qTrim.length >= 2) setSearchOpen(true);
                    }}
                    onChange={(e) => setGlobalQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setSearchOpen(false);
                        setMobileSearchOpen(false);
                      } else if (e.key === "ArrowDown" && flatItems.length > 0) {
                        e.preventDefault();
                        setSearchOpen(true);
                        setSearchActiveIdx((i) => (i + 1) % flatItems.length);
                      } else if (e.key === "ArrowUp" && flatItems.length > 0) {
                        e.preventDefault();
                        setSearchActiveIdx((i) => (i <= 0 ? flatItems.length - 1 : i - 1));
                      } else if (e.key === "Enter" && searchOpen && flatItems[searchActiveIdx]) {
                        e.preventDefault();
                        runItem(flatItems[searchActiveIdx]);
                      }
                    }}
                    placeholder="Search orders, customers, products, categories, outlets, coupons, invoices, AWB..."
                    className="w-full rounded-xl border border-[#790d16]/15 bg-white py-2 pl-9 pr-14 text-xs focus:border-[#790d16] focus:outline-none focus:ring-2 focus:ring-[#790d16]/15"
                  />
                  <div className="absolute right-2.5 top-2 flex items-center gap-1.5">
                    {searchLoading && (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#790d16]/25 border-t-[#790d16]" />
                    )}
                    {globalQuery && (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => {
                          setGlobalQuery("");
                          setSearchResults(null);
                          setSearchOpen(false);
                        }}
                        className="rounded-full p-0.5 text-[#6b5a54] hover:bg-[#fff3ec] hover:text-[#790d16]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {searchOpen && qTrim.length >= 2 && (
                    <div className="absolute left-0 right-0 top-10 z-50 max-h-80 overflow-y-auto overscroll-contain rounded-2xl border border-[#790d16]/15 bg-white p-2 text-xs shadow-2xl">
                      {searchLoading && flatItems.length === 0 ? (
                        <p className="px-3 py-4 text-center text-[#6b5a54]">Searching live records...</p>
                      ) : flatItems.length === 0 ? (
                        <p className="px-3 py-4 text-center text-[#6b5a54]">
                          No results found for &ldquo;{qTrim}&rdquo;.
                        </p>
                      ) : (
                        flatItems.map((item, idx) => {
                          const prevGroup = idx > 0 ? flatItems[idx - 1].group : null;
                          const isActive = idx === searchActiveIdx;
                          return (
                            <div key={item.key}>
                              {item.group !== prevGroup && (
                                <p className="mt-1.5 px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#790d16]/70">
                                  {item.group}
                                </p>
                              )}
                              <button
                                type="button"
                                onMouseEnter={() => setSearchActiveIdx(idx)}
                                onClick={() => runItem(item)}
                                className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                                  isActive ? "bg-[#fff3ec] text-[#790d16]" : "hover:bg-[#fff8f4]"
                                }`}
                              >
                                <span className="min-w-0">
                                  <span className="block truncate font-semibold">
                                    {highlight(item.title)}
                                  </span>
                                  <span className="block truncate text-[10px] text-[#6b5a54]">
                                    {highlight(item.meta)}
                                  </span>
                                </span>
                                <span className="shrink-0 rounded-full bg-[#790d16]/8 px-2 py-0.5 text-[9px] font-semibold text-[#790d16]">
                                  Open
                                </span>
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </header>

        {/* CONTENT (Independently scrollable area — header & sidebar stay fixed) */}
        <main className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain space-y-4 p-3 pb-24 sm:space-y-5 sm:p-6 lg:pb-6">
          {notice && (
            <div className="rounded-xl border border-[#15803d]/25 bg-[#f0fdf4] px-4 py-2 text-xs text-[#15803d]">
              {notice}
            </div>
          )}

          {/* 1. DASHBOARD & ANALYTICS (Premium RG Biryani King Overview) */}
          {(tab === "dashboard" || tab === "analytics") && (
            <AnalyticsOverview
              analytics={analytics}
              onNavigateTab={(target) => setTab(target)}
              onSelectOutlet={(outletId) => setSelectedOutlet(outletId)}
            />
          )}

          {/* 2. ORDERS (REAL-TIME WORKFLOW CONTROL + SEPARATE SHADOWFAX STATUS) */}
          {tab === "orders" && (() => {
            const sfxByOrder = new Map(sfxShipments.map((s) => [String(s.orderId), s]));
            const stageButtons = [
              { id: "all", label: "All" },
              { id: "ORDER_PLACED", label: "New Orders" },
              { id: "ORDER_ACCEPTED", label: "Accepted" },
              { id: "PREPARING_FOOD", label: "Preparing" },
              { id: "FOOD_READY", label: "Ready for Dispatch" },
              { id: "ON_THE_WAY", label: "Out for Delivery" },
              { id: "DELIVERED", label: "Delivered" },
            ];
            return (
            <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">Real-Time Order Control ({orders.length})</h2>
                <div className="flex flex-wrap gap-2 text-xs">
                  <input
                    placeholder="Order # / Name / Mobile"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    className="rounded-xl border border-[#790d16]/15 px-3 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => loadTabData("orders")}
                    className="rounded-xl bg-[#790d16] px-4 py-1.5 font-medium text-white"
                  >
                    Filter
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {stageButtons.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setOrderStatusFilter(st.id)}
                    className={`rounded-full px-3 py-1 font-medium transition ${
                      orderStatusFilter === st.id
                        ? "bg-[#790d16] text-white"
                        : "border border-[#790d16]/15 bg-[#fffaf5] text-[#33221c]"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#790d16]/12 text-[#790d16]">
                      <th className="py-2 pr-3">Order</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Outlet (Transfer)</th>
                      <th className="py-2 pr-3">RG Order Status</th>
                      <th className="py-2 pr-3">Shadowfax Status / AWB</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => {
                      const sh = sfxByOrder.get(String(o._id));
                      return (
                      <tr key={o._id} className="border-b border-[#790d16]/8 align-top">
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold">{o.orderNumber}</p>
                          <p className="font-semibold text-[#790d16]">₹{o.pricing?.grandTotal}</p>
                        </td>
                        <td className="py-2.5 pr-3">
                          {o.userId?.name || o.deliveryAddress?.recipientName}
                          <p className="text-[10px] text-[#6b5a54]">{o.contactPhone}</p>
                        </td>
                        <td className="py-2.5 pr-3">
                          <select
                            value={o.outletId?._id || o.outletId}
                            onChange={async (e) => {
                              await api.patch(`/api/central-admin/orders/${o._id}/outlet`, {
                                outletId: e.target.value,
                              });
                              flash("Order transferred to new outlet.");
                              loadTabData("orders");
                            }}
                            className="rounded-lg border border-[#790d16]/15 bg-white px-2 py-1 text-[11px]"
                          >
                            {outlets.map((out) => (
                              <option key={out._id} value={out._id}>
                                {out.area}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 pr-3 space-y-1">
                          <select
                            value={o.status}
                            onChange={async (e) => {
                              await api.patch(`/api/super-admin/orders/${o._id}/status`, {
                                status: e.target.value,
                              });
                              flash(`Order updated to ${e.target.value}`);
                              loadTabData("orders");
                            }}
                            className="rounded-lg border border-[#790d16]/15 bg-white px-2 py-1 text-[11px]"
                          >
                            {[
                              "ORDER_PLACED",
                              "PAYMENT_CONFIRMED",
                              "ORDER_ACCEPTED",
                              "PREPARING_FOOD",
                              "FOOD_READY",
                              "RIDER_ASSIGNED",
                              "RIDER_PICKED_UP",
                              "ON_THE_WAY",
                              "DELIVERED",
                              "CANCELLED",
                            ].map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                          <div className="flex flex-wrap gap-1">
                            {["ORDER_PLACED", "PAYMENT_CONFIRMED"].includes(o.status) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.patch(`/api/super-admin/orders/${o._id}/status`, { status: "ORDER_ACCEPTED" });
                                  loadTabData("orders");
                                }}
                                className="rounded bg-[#15803d]/15 px-2 py-0.5 text-[10px] font-medium text-[#15803d]"
                              >
                                Accept
                              </button>
                            )}
                            {o.status === "ORDER_ACCEPTED" && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.patch(`/api/super-admin/orders/${o._id}/status`, { status: "PREPARING_FOOD" });
                                  loadTabData("orders");
                                }}
                                className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800"
                              >
                                Prepare
                              </button>
                            )}
                            {o.status === "PREPARING_FOOD" && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.patch(`/api/super-admin/orders/${o._id}/status`, { status: "FOOD_READY" });
                                  loadTabData("orders");
                                }}
                                className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-800"
                              >
                                Ready for Dispatch
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          {sh ? (
                            <div className="space-y-0.5">
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  sh.status === "FAILED"
                                    ? "bg-red-100 text-red-700"
                                    : sh.status === "BOOKED"
                                    ? "bg-[#15803d]/15 text-[#15803d]"
                                    : "bg-gray-100 text-gray-700"
                                }`}
                              >
                                {sh.status}
                              </span>
                              {sh.awbNumber && (
                                <p className="font-mono text-[10px]">AWB: {sh.awbNumber}</p>
                              )}
                              {sh.errorMessage && (
                                <p className="max-w-[180px] text-[10px] text-red-700">{sh.errorMessage}</p>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] text-[#6b5a54]">Not booked</span>
                          )}
                        </td>
                        <td className="py-2.5 text-center">
                          <ActionMenu
                            label={`Actions for order ${o.orderNumber}`}
                            items={[
                              {
                                id: "view",
                                label: "View Order",
                                icon: Eye,
                                onClick: () => navigate(`/orders/${o.orderNumber}/track`),
                              },
                              {
                                id: "pdf",
                                label: "Download Invoice PDF",
                                icon: FileDown,
                                disabled: ["CANCELLED", "REJECTED"].includes(o.status) || o.paymentStatus === "FAILED",
                                disabledReason: "No invoice for cancelled/failed order",
                                onClick: async () => {
                                  try {
                                    const { url, filename } = await fetchInvoicePdfBlobUrl(o.orderNumber);
                                    const a = document.createElement("a");
                                    a.href = url;
                                    a.download = filename;
                                    document.body.appendChild(a);
                                    a.click();
                                    a.remove();
                                    setTimeout(() => URL.revokeObjectURL(url), 5000);
                                  } catch (err) {
                                    flash(err?.message || "Could not generate invoice PDF.");
                                  }
                                },
                              },
                              {
                                id: "print",
                                label: "Print Invoice",
                                icon: Printer,
                                disabled: ["CANCELLED", "REJECTED"].includes(o.status) || o.paymentStatus === "FAILED",
                                disabledReason: "No invoice for cancelled/failed order",
                                onClick: () => {
                                  const invoicePath = `/invoice/${encodeURIComponent(o.orderNumber)}?print=1`;
                                  const win = window.open(invoicePath, "_blank", "noopener");
                                  if (!win) navigate(invoicePath);
                                },
                              },
                              {
                                id: "share",
                                label: "Share Invoice",
                                icon: Share2,
                                disabled: ["CANCELLED", "REJECTED"].includes(o.status) || o.paymentStatus === "FAILED",
                                disabledReason: "No invoice for cancelled/failed order",
                                onClick: async () => {
                                  const shareUrl = `${window.location.origin}/invoice/${encodeURIComponent(o.orderNumber)}`;
                                  const text = `RG Biryani King Invoice — Order #${o.orderNumber} (₹${Number(o.pricing?.grandTotal || 0).toFixed(2)})`;
                                  if (navigator.share) {
                                    try {
                                      await navigator.share({ title: `Order #${o.orderNumber}`, text, url: shareUrl });
                                      return;
                                    } catch (err) {
                                      if (err?.name === "AbortError") return;
                                    }
                                  }
                                  try {
                                    await navigator.clipboard.writeText(`${text} ${shareUrl}`);
                                    flash("Invoice link copied to clipboard!");
                                  } catch {
                                    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
                                  }
                                },
                              },
                              {
                                id: "ship",
                                label: "Ship with Shadowfax",
                                icon: Truck,
                                hidden: !["admin", "super_admin"].includes(user?.role),
                                disabled:
                                  ["CANCELLED", "REJECTED", "DELIVERED"].includes(o.status) ||
                                  ["BOOKED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"].includes(sh?.status),
                                disabledReason: ["CANCELLED", "REJECTED"].includes(o.status)
                                  ? "Order is cancelled/rejected"
                                  : o.status === "DELIVERED"
                                  ? "Order already delivered"
                                  : sh?.awbNumber
                                  ? `Already booked (${sh.awbNumber})`
                                  : undefined,
                                onClick: async () => {
                                  try {
                                    const { data } = await api.post(`/api/shadowfax/orders/${o._id}/ship`, {
                                      weightKg: 0.5,
                                      isTestBooking: false,
                                    });
                                    flash(
                                      data?.shipment?.awbNumber
                                        ? `Shipped! AWB: ${data.shipment.awbNumber}`
                                        : data?.message || "Shipment created."
                                    );
                                    loadTabData("orders");
                                  } catch (err) {
                                    flash(
                                      err.response?.data?.message ||
                                        err.userMessage ||
                                        "Shadowfax booking blocked."
                                    );
                                    loadTabData("orders");
                                  }
                                },
                              },
                              {
                                id: "track",
                                label: `Track Shipment (${sh?.awbNumber || ""})`,
                                icon: MapPin,
                                hidden: !sh?.awbNumber,
                                onClick: () => {
                                  if (sh?.trackingUrl) {
                                    window.open(sh.trackingUrl, "_blank", "noopener,noreferrer");
                                  } else {
                                    navigate(`/orders/${o.orderNumber}/track`);
                                  }
                                },
                              },
                              {
                                id: "cancel-shipment",
                                label: "Cancel Shipment",
                                icon: XCircle,
                                danger: true,
                                hidden:
                                  !["admin", "super_admin"].includes(user?.role) ||
                                  !sh ||
                                  !["BOOKED", "PICKED_UP"].includes(sh.status),
                                confirmTitle: "Cancel Shadowfax Shipment?",
                                confirmMessage: `Cancel shipment ${sh?.awbNumber || sh?.clientOrderId || ""} for order #${o.orderNumber}?`,
                                onClick: async () => {
                                  try {
                                    await api.post(`/api/shadowfax/shipments/${sh._id}/cancel`);
                                    flash("Shadowfax shipment cancelled.");
                                    loadTabData("orders");
                                  } catch (err) {
                                    flash(
                                      err.response?.data?.message ||
                                        err.userMessage ||
                                        "Could not cancel shipment."
                                    );
                                  }
                                },
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    );})}
                  </tbody>
                </table>
              </div>
            </div>
            );
          })()}

          {/* 3. CUSTOMERS */}
          {tab === "customers" && (
            <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 shadow-xs overflow-x-auto">
              <h2 className="mb-3 text-base font-bold">Customers ({customers.length})</h2>
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#790d16]/12 text-[#790d16]">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Mobile</th>
                    <th className="py-2 pr-3">Tier</th>
                    <th className="py-2 pr-3">Orders</th>
                    <th className="py-2">Lifetime Spend</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c._id} className="border-b border-[#790d16]/8">
                      <td className="py-2.5 pr-3 font-medium">{c.name || "—"}</td>
                      <td className="py-2.5 pr-3">{c.mobile || c.email}</td>
                      <td className="py-2.5 pr-3">{c.loyaltyTier || "Regular Member"}</td>
                      <td className="py-2.5 pr-3">{c.orderCount}</td>
                      <td className="py-2.5 font-semibold text-[#15803d]">₹{c.totalSpent}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 4. OUTLETS + LOCATION VERIFICATION & EDITOR */}
          {tab === "outlets" && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {outlets.map((o) => {
                  const isEditing = editingOutletId === o._id;
                  const lng = o.location?.coordinates?.[0] ?? "";
                  const lat = o.location?.coordinates?.[1] ?? "";
                  const verified = Boolean(o.locationVerified && o.locationStatus === "VERIFIED");

                  return (
                    <div key={o._id} className="rounded-3xl border border-[#790d16]/12 bg-white p-5 shadow-xs text-xs space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#33221c]">{o.name}</p>
                          <p className="text-[#6b5a54]">{o.area}, {o.city}{o.state ? `, ${o.state}` : ""} • {o.code}</p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            o.isOpen ? "bg-[#15803d]/15 text-[#15803d]" : "bg-red-100 text-red-700"
                          }`}
                        >
                          {o.isOpen ? "OPEN" : "CLOSED"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            verified
                              ? "bg-[#15803d]/15 text-[#15803d]"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {verified ? "LOCATION VERIFIED" : "NEEDS VERIFICATION"}
                        </span>
                      </div>

                      {!isEditing ? (
                        <>
                          <p className="text-[#6b5a54]">{o.addressLine} ({o.pincode})</p>
                          <p>GPS: {lat}, {lng}</p>
                          <p>Hours: {o.openingTime} – {o.closingTime} • Radius: {o.deliveryRadiusKm} km</p>
                          <div className="flex flex-wrap gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingOutletId(o._id);
                                setOutletForm({
                                  name: o.name || "",
                                  addressLine: o.addressLine || "",
                                  area: o.area || "",
                                  city: o.city || "Indore",
                                  state: o.state || "Madhya Pradesh",
                                  pincode: o.pincode || "",
                                  phone: o.phone || "",
                                  mapsUrl: o.mapsUrl || "",
                                  managerName: o.managerName || "",
                                  managerPhone: o.managerPhone || "",
                                  latitude: lat,
                                  longitude: lng,
                                  deliveryRadiusKm: o.deliveryRadiusKm || 10,
                                  openingTime: o.openingTime || "10:00",
                                  closingTime: o.closingTime || "23:00",
                                });
                              }}
                              className="rounded-full border border-[#790d16]/25 px-3.5 py-1.5 font-medium text-[#790d16]"
                            >
                              Edit Location
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.patch(`/api/super-admin/outlets/${o._id}`, { isOpen: !o.isOpen });
                                loadTabData("outlets");
                              }}
                              className="rounded-full bg-[#790d16] px-3.5 py-1.5 font-medium text-white"
                            >
                              {o.isOpen ? "Close" : "Open"}
                            </button>
                            {(o.mapsUrl || (lat !== "" && lng !== "")) && (
                              <a
                                href={o.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-full border border-[#15803d]/30 bg-[#15803d]/5 px-3.5 py-1.5 font-medium text-[#15803d] transition hover:bg-[#15803d]/10"
                              >
                                View on Google Maps
                              </a>
                            )}
                          </div>
                        </>
                      ) : (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const { data } = await api.patch(`/api/super-admin/outlets/${o._id}`, {
                              ...outletForm,
                              latitude: Number(outletForm.latitude),
                              longitude: Number(outletForm.longitude),
                              deliveryRadiusKm: Number(outletForm.deliveryRadiusKm),
                            });
                            flash(data?.warning || "Outlet location updated.");
                            setEditingOutletId(null);
                            loadTabData("outlets");
                          }}
                          className="space-y-2 pt-2"
                        >
                          <input required placeholder="Outlet Name" value={outletForm.name} onChange={(e) => setOutletForm({ ...outletForm, name: e.target.value })} className="w-full rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                          <input required placeholder="Address line" value={outletForm.addressLine} onChange={(e) => setOutletForm({ ...outletForm, addressLine: e.target.value })} className="w-full rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                          <div className="grid grid-cols-2 gap-1.5">
                            <input required placeholder="Area" value={outletForm.area} onChange={(e) => setOutletForm({ ...outletForm, area: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input required placeholder="City (Indore)" value={outletForm.city} onChange={(e) => setOutletForm({ ...outletForm, city: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input placeholder="State (MP)" value={outletForm.state} onChange={(e) => setOutletForm({ ...outletForm, state: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input required placeholder="Pincode" value={outletForm.pincode} onChange={(e) => setOutletForm({ ...outletForm, pincode: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input placeholder="Outlet Phone" value={outletForm.phone} onChange={(e) => setOutletForm({ ...outletForm, phone: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input required type="number" step="0.5" placeholder="Radius km" value={outletForm.deliveryRadiusKm} onChange={(e) => setOutletForm({ ...outletForm, deliveryRadiusKm: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input required type="number" step="0.0001" placeholder="Latitude (22.xx)" value={outletForm.latitude} onChange={(e) => setOutletForm({ ...outletForm, latitude: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input required type="number" step="0.0001" placeholder="Longitude (75.xx)" value={outletForm.longitude} onChange={(e) => setOutletForm({ ...outletForm, longitude: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input placeholder="Manager Name" value={outletForm.managerName} onChange={(e) => setOutletForm({ ...outletForm, managerName: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input placeholder="Manager Phone" value={outletForm.managerPhone} onChange={(e) => setOutletForm({ ...outletForm, managerPhone: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input placeholder="Open (10:00)" value={outletForm.openingTime} onChange={(e) => setOutletForm({ ...outletForm, openingTime: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                            <input placeholder="Close (23:00)" value={outletForm.closingTime} onChange={(e) => setOutletForm({ ...outletForm, closingTime: e.target.value })} className="rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                          </div>
                          <input placeholder="Google Maps Link (https://maps.google.com/...)" value={outletForm.mapsUrl} onChange={(e) => setOutletForm({ ...outletForm, mapsUrl: e.target.value })} className="w-full rounded-lg border border-[#790d16]/15 px-2.5 py-1.5" />
                          <div className="flex gap-2">
                            <button type="submit" className="rounded-full bg-[#15803d] px-4 py-1.5 font-medium text-white">Save Location</button>
                            <button type="button" onClick={() => setEditingOutletId(null)} className="rounded-full border border-[#790d16]/20 px-3 py-1.5">Cancel</button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. INVENTORY */}
          {tab === "inventory" && (
            <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">Outlet Inventory ({inventory.length})</h2>
                <label className="inline-flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={lowStockOnly}
                    onChange={(e) => setLowStockOnly(e.target.checked)}
                  />
                  Low-stock only
                </label>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#790d16]/12 text-[#790d16]">
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Outlet</th>
                      <th className="py-2 pr-3">Stock</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inventory.map((inv) => (
                      <tr key={inv._id} className="border-b border-[#790d16]/8">
                        <td className="py-2 pr-3 font-medium">{inv.productId?.name || "—"}</td>
                        <td className="py-2 pr-3">{inv.outletId?.area}</td>
                        <td className="py-2 pr-3">
                          <input
                            type="number"
                            min="0"
                            defaultValue={inv.stockQty}
                            onBlur={async (e) => {
                              const qty = Number(e.target.value);
                              if (qty !== inv.stockQty) {
                                await api.patch(`/api/central-admin/inventory/${inv._id}`, { stockQty: qty });
                                flash("Stock updated.");
                              }
                            }}
                            className="w-20 rounded-lg border border-[#790d16]/15 px-2 py-1"
                          />
                        </td>
                        <td className="py-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.patch(`/api/central-admin/inventory/${inv._id}`, {
                                isAvailable: !inv.isAvailable,
                              });
                              loadTabData("inventory");
                            }}
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                              inv.isAvailable ? "bg-[#15803d]/15 text-[#15803d]" : "bg-red-100 text-red-700"
                            }`}
                          >
                            {inv.isAvailable ? "Available" : "Disabled"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SHADOWFAX 360 STAGING SHIPMENTS */}
          {tab === "shipments" && (
            <div className="space-y-4 text-xs">
              <div className="rounded-3xl border border-[#790d16]/12 bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold">Shadowfax 360 Delivery Automation</h2>
                    <p className="text-[#6b5a54]">
                      Env: <strong>{sfxStatus?.env || "staging"}</strong> • Mode:{" "}
                      <strong>{sfxStatus?.mode || "polling-only"}</strong> • Host:{" "}
                      <span className="font-mono">{sfxStatus?.baseUrl || "https://dale.staging.shadowfax.in/api"}</span>
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 font-semibold ${
                      sfxStatus?.configured ? "bg-[#15803d]/15 text-[#15803d]" : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {sfxStatus?.configured ? "TOKEN CONFIGURED" : "NOT CONFIGURED"}
                  </span>
                </div>

                <div
                  className={`rounded-2xl border px-4 py-3 text-[11px] ${
                    sfxStatus?.configured
                      ? "border-[#15803d]/25 bg-[#f0fdf4] text-[#14532d]"
                      : "border-amber-200 bg-amber-50 text-amber-900"
                  }`}
                >
                  {sfxStatus?.configured ? (
                    <>
                      <strong>Shadowfax 360 Connected:</strong> Real staging Forward Order Creation, tracking, and cancellation are active on{" "}
                      <span className="font-mono">{sfxStatus?.baseUrl}</span>. Real customer bookings remain gated until Indore outlet locations are verified.
                    </>
                  ) : (
                    <>
                      <strong>Configuration Required:</strong> Set <code>SHADOWFAX_API_TOKEN</code> in backend environment to enable Shadowfax 360 bookings.
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    value={sfxPincode}
                    onChange={(e) => setSfxPincode(e.target.value)}
                    placeholder="6-digit PIN (e.g. 452001)"
                    className="rounded-xl border border-[#790d16]/15 px-3 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      setSfxServiceResult(null);
                      try {
                        const { data } = await api.get("/api/shadowfax/serviceability", {
                          params: { pincodes: sfxPincode },
                        });
                        setSfxServiceResult({ ok: true, data: data.serviceability });
                      } catch (err) {
                        setSfxServiceResult({ ok: false, error: err.userMessage || err.response?.data?.message || "Failed" });
                      }
                    }}
                    className="rounded-full bg-[#790d16] px-4 py-1.5 font-medium text-white"
                  >
                    Check Serviceability
                  </button>
                  {isSuperAdmin && sfxStatus?.isStaging && (
                    <button
                      type="button"
                      onClick={async () => {
                        setSfxServiceResult(null);
                        try {
                          const { data } = await api.post("/api/shadowfax/test-booking");
                          setSfxServiceResult({ ok: true, testBooking: data });
                          flash(data?.message || "Staging test booking succeeded!");
                          loadTabData("shipments");
                        } catch (err) {
                          setSfxServiceResult({
                            ok: false,
                            permissionDenied: Boolean(err.response?.data?.errors?.permissionDenied),
                            error: err.response?.data?.message || err.userMessage || "Test booking blocked by provider.",
                          });
                        }
                      }}
                      className="rounded-full border border-[#15803d] bg-white px-4 py-1.5 font-medium text-[#15803d] hover:bg-[#f0fdf4]"
                    >
                      Run Staging Test Booking (test_)
                    </button>
                  )}
                </div>
                {sfxServiceResult && (
                  <pre className="max-h-40 overflow-auto rounded-xl bg-[#fffaf5] p-3 text-[10px]">
                    {JSON.stringify(sfxServiceResult, null, 2)}
                  </pre>
                )}
              </div>

              {/* Per-Outlet Pickup PIN Serviceability Test */}
              <div className="rounded-3xl border border-[#790d16]/12 bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#790d16]">Outlet Pickup PIN Serviceability</h2>
                    <p className="text-[11px] text-[#6b5a54]">
                      Verifies every outlet&apos;s real pickup PIN against Shadowfax ({sfxStatus?.env || "staging"}) separately from customer delivery PINs.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={sfxOutletChecking}
                    onClick={async () => {
                      setSfxOutletChecking(true);
                      try {
                        const { data } = await api.get("/api/shadowfax/outlets-serviceability");
                        setSfxOutletCheck(data);
                      } catch (err) {
                        setSfxOutletCheck({ apiError: err.userMessage || "Failed to check outlets." });
                      } finally {
                        setSfxOutletChecking(false);
                      }
                    }}
                    className="rounded-full bg-[#15803d] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                  >
                    {sfxOutletChecking ? "Checking..." : "Test All 5 Outlets"}
                  </button>
                </div>

                {sfxOutletCheck?.note && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    <strong>{sfxOutletCheck.environment?.toUpperCase()} NOTE:</strong> {sfxOutletCheck.note}
                  </p>
                )}
                {sfxOutletCheck?.apiError && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] text-red-700">
                    {sfxOutletCheck.apiError}
                  </p>
                )}
                {Array.isArray(sfxOutletCheck?.outlets) && (
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {sfxOutletCheck.outlets.map((o) => (
                      <div
                        key={o._id || o.code}
                        className="rounded-2xl border border-[#790d16]/12 bg-[#fffaf6] p-3.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-[#790d16]">{o.code} — {o.area}</p>
                            <p className="text-[11px] text-[#6b5a54]">Pickup PIN: <strong>{o.pincode || "Missing"}</strong></p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              o.serviceable
                                ? "bg-[#15803d]/12 text-[#15803d]"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {o.serviceable ? "Serviceable" : "Not Serviceable"}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[10px] text-[#6b5a54]">{o.note}</p>
                        <p className="mt-1 text-[10px] font-semibold">
                          Location:{" "}
                          <span className={o.locationVerified ? "text-[#15803d]" : "text-amber-700"}>
                            {o.locationVerified ? "Verified" : "Needs Verification"}
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-3xl border border-[#790d16]/12 bg-white p-5 overflow-x-auto space-y-3">
                <h2 className="text-base font-bold">Shipments &amp; Request History ({sfxShipments.length})</h2>
                {sfxShipments.length === 0 ? (
                  <p className="text-[#6b5a54]">
                    No Shadowfax shipments booked yet. Customer order status remains completely independent from Shadowfax shipment status.
                  </p>
                ) : (
                  <table className="w-full min-w-[760px] text-left">
                    <thead>
                      <tr className="border-b border-[#790d16]/12 text-[#790d16]">
                        <th className="py-2 pr-3">Order</th>
                        <th className="py-2 pr-3">AWB</th>
                        <th className="py-2 pr-3">Env</th>
                        <th className="py-2 pr-3">Status &amp; Request History</th>
                        <th className="py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sfxShipments.map((sh) => (
                        <tr key={sh._id} className="border-b border-[#790d16]/8 align-top">
                          <td className="py-2 pr-3 font-semibold">
                            {sh.orderNumber}
                            {sh.isTestBooking && (
                              <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] text-amber-800">
                                TEST
                              </span>
                            )}
                          </td>
                          <td className="py-2 pr-3 font-mono">{sh.awbNumber || "—"}</td>
                          <td className="py-2 pr-3 uppercase">{sh.environment}</td>
                          <td className="py-2 pr-3 space-y-1">
                            <span className="font-semibold">{sh.status}</span>
                            {sh.errorMessage && (
                              <p className="text-[10px] text-red-700">{sh.errorMessage}</p>
                            )}
                            {sh.requestHistory?.length > 0 && (
                              <ul className="space-y-0.5 text-[10px] text-[#6b5a54]">
                                {sh.requestHistory.slice(-3).map((h, i) => (
                                  <li key={i}>
                                    [{h.action}] HTTP {h.httpStatus || "—"} • {h.success ? "OK" : "FAILED"} — {new Date(h.timestamp).toLocaleString()}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td className="py-2 flex gap-1.5">
                            {sh.awbNumber && sh.status !== "CANCELLED" && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.post(`/api/shadowfax/shipments/${sh._id}/cancel`);
                                  flash("Shipment cancelled.");
                                  loadTabData("shipments");
                                }}
                                className="rounded-full border border-red-200 px-3 py-1 text-[10px] font-medium text-red-700"
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* 6. DELIVERY PARTNERS & LIVE TRACKING */}
          {(tab === "riders" || tab === "tracking") && (
            <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">
                  {tab === "tracking" ? "Live Rider GPS Tracking" : "Delivery Partners"} ({riders.length})
                </h2>
                <span className="text-[11px] text-[#6b5a54]">
                  Shows real GPS coordinates only — never simulated movement
                </span>
              </div>
              {riders.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#790d16]/20 p-6 text-center text-xs text-[#6b5a54]">
                  No delivery partners registered yet. Configure a third-party provider under Settings → Delivery API or register partners via /delivery.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  {riders.map((r) => (
                    <div key={r._id} className="rounded-2xl border border-[#790d16]/12 bg-[#fffaf5] p-4 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-[#33221c]">{r.userId?.name || "Rider"}</p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            r.isOnline ? "bg-[#15803d]/15 text-[#15803d]" : "bg-gray-200 text-gray-600"
                          }`}
                        >
                          {r.isOnline ? "ONLINE" : "OFFLINE"}
                        </span>
                      </div>
                      <p>Phone: {r.userId?.mobile || "—"}</p>
                      <p>Vehicle: {r.vehicleType} {r.vehicleNumber}</p>
                      {r.activeOrderId && (
                        <p className="font-medium text-[#790d16]">
                          Active Order: #{r.activeOrderId.orderNumber}
                        </p>
                      )}
                      {r.latestLocation ? (
                        <div className="pt-1">
                          <p className="text-[11px] text-[#15803d]">
                            GPS: {Number(r.latestLocation.latitude).toFixed(5)},{" "}
                            {Number(r.latestLocation.longitude).toFixed(5)}
                          </p>
                          <a
                            href={`https://www.google.com/maps?q=${r.latestLocation.latitude},${r.latestLocation.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#15803d] px-3 py-1 text-[10px] font-medium text-white"
                          >
                            <MapPinned className="h-3 w-3" /> Open Live Map
                          </a>
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#6b5a54]">No live GPS ping received yet.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 7. PAYMENTS */}
          {tab === "payments" && (
            <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 shadow-xs overflow-x-auto">
              <h2 className="mb-3 text-base font-bold">Payments Ledger ({payments.length})</h2>
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#790d16]/12 text-[#790d16]">
                    <th className="py-2 pr-3">Order</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p._id} className="border-b border-[#790d16]/8">
                      <td className="py-2 pr-3 font-semibold">{p.orderId?.orderNumber || "—"}</td>
                      <td className="py-2 pr-3">{p.userId?.name || "—"}</td>
                      <td className="py-2 pr-3">{p.method}</td>
                      <td className="py-2 pr-3 font-semibold text-[#790d16]">₹{p.amount}</td>
                      <td className="py-2">{p.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 8. BILLING & INVOICES */}
          {tab === "billing" && (
            <div className="space-y-4">
              {billing.summary && (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
                  {[
                    { label: "Gross Order Value", val: `₹${Number(billing.summary.grossOrderValue || 0).toFixed(2)}` },
                    { label: "Net Revenue", val: `₹${Number(billing.summary.netBusinessRevenue || 0).toFixed(2)}` },
                    { label: "Total Sales", val: `₹${Number(billing.summary.totalSales || 0).toFixed(2)}` },
                    { label: "Delivery Fees", val: `₹${Number(billing.summary.deliveryCollected || 0).toFixed(2)}` },
                    { label: "Tax (CGST+SGST)", val: `₹${Number(billing.summary.taxCollected || 0).toFixed(2)}` },
                    { label: "Refunds", val: `₹${Number(billing.summary.refundsTotal || 0).toFixed(2)}` },
                  ].map((k) => (
                    <div key={k.label} className="min-w-0 rounded-2xl border border-[#790d16]/10 bg-white p-3.5 sm:p-4">
                      <p className="truncate text-[10px] font-medium text-[#6b5a54] sm:text-[11px]">{k.label}</p>
                      <p className="mt-1 truncate text-base font-bold text-[#790d16] sm:text-lg">{k.val}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-3xl border border-[#790d16]/10 bg-white p-4 shadow-xs sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#241916]">Invoices ({billing.invoices.length})</h2>
                    <p className="text-[11px] text-[#6b5a54]">
                      Real MongoDB food bills • PDF download &amp; print ready
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => loadTabData("billing")}
                      className="inline-flex items-center gap-1 rounded-full border border-[#790d16]/25 px-3 py-1.5 text-xs font-medium text-[#790d16] hover:bg-[#fff5f3]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Refresh
                    </button>
                    <button
                      type="button"
                      onClick={() => exportCsv("/api/invoices/admin/export", "rg-billing.csv")}
                      className="inline-flex items-center gap-1 rounded-full bg-[#15803d] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#166534]"
                    >
                      <Download className="h-3.5 w-3.5" /> CSV
                    </button>
                  </div>
                </div>

                {/* Search & Filters */}
                <div className="mb-4 grid gap-2 sm:grid-cols-3">
                  <input
                    type="search"
                    placeholder="Search invoice #, order #, customer, mobile..."
                    value={billing.q}
                    onChange={(e) => setBilling((p) => ({ ...p, q: e.target.value }))}
                    className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2 text-xs text-[#241916] focus:border-[#790d16] focus:outline-none"
                  />
                  <select
                    value={billing.paymentMethod}
                    onChange={(e) => setBilling((p) => ({ ...p, paymentMethod: e.target.value }))}
                    className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2 text-xs text-[#241916]"
                  >
                    <option value="all">All Payment Methods</option>
                    <option value="RAZORPAY">RAZORPAY</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">CARD</option>
                    <option value="NETBANKING">NETBANKING</option>
                    <option value="COD">COD</option>
                  </select>
                  <select
                    value={billing.paymentStatus}
                    onChange={(e) => setBilling((p) => ({ ...p, paymentStatus: e.target.value }))}
                    className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2 text-xs text-[#241916]"
                  >
                    <option value="all">All Payment Statuses</option>
                    <option value="PAID">PAID</option>
                    <option value="PENDING">PENDING</option>
                    <option value="FAILED">FAILED</option>
                    <option value="REFUNDED">REFUNDED</option>
                  </select>
                </div>

                {billing.invoices.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[#790d16]/20 py-10 text-center text-xs text-[#6b5a54]">
                    No invoices found matching the current filters.
                  </p>
                ) : (
                  <>
                    {/* Mobile Cards (< md) */}
                    <div className="space-y-3 md:hidden">
                      {billing.invoices.map((inv) => (
                        <div
                          key={inv._id}
                          className="rounded-2xl border border-[#e6d5c8] bg-[#fffaf6] p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[#790d16]">
                                {inv.invoiceNumber}
                              </p>
                              <p className="text-[11px] text-[#6b5a54]">
                                Order #{inv.orderNumber}
                              </p>
                            </div>
                            <span className="shrink-0 text-sm font-bold text-[#790d16]">
                              ₹{Number(inv.pricing?.grandTotal || 0).toFixed(2)}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[#241916]">
                            <span className="font-semibold">{inv.customer?.name || "Customer"}</span>
                            {inv.customer?.mobile && (
                              <span className="text-[#6b5a54]">• {inv.customer.mobile}</span>
                            )}
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[#790d16]/10 px-2 py-0.5 text-[10px] font-bold text-[#790d16]">
                              {inv.paymentMethod}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                inv.paymentStatus === "PAID"
                                  ? "bg-[#15803d]/12 text-[#15803d]"
                                  : inv.paymentStatus === "FAILED"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {inv.paymentStatus}
                            </span>
                            <span className="text-[10px] text-[#6b5a54]">
                              {new Date(inv.issuedAt).toLocaleDateString("en-IN", {
                                timeZone: "Asia/Kolkata",
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          </div>

                          <div className="mt-3 border-t border-[#e6d5c8] pt-2.5">
                            <InvoiceActions
                              idOrOrderNumber={inv.invoiceNumber}
                              grandTotal={inv.pricing?.grandTotal}
                              compact
                              onView={() => {
                                setPreviewError("");
                                setPreviewInvoice(inv);
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table (>= md) */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full min-w-[760px] text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#790d16]/15 text-[#790d16]">
                            <th className="py-2.5 pr-3">Invoice</th>
                            <th className="py-2.5 pr-3">Date (IST)</th>
                            <th className="py-2.5 pr-3">Customer</th>
                            <th className="py-2.5 pr-3">Payment</th>
                            <th className="py-2.5 pr-3 text-right">Total</th>
                            <th className="py-2.5 pr-3">Status</th>
                            <th className="py-2.5">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {billing.invoices.map((inv) => (
                            <tr key={inv._id} className="border-b border-[#790d16]/8 hover:bg-[#fffaf6]">
                              <td className="py-2.5 pr-3">
                                <p className="font-bold text-[#790d16]">{inv.invoiceNumber}</p>
                                <p className="text-[10px] text-[#6b5a54]">#{inv.orderNumber}</p>
                              </td>
                              <td className="whitespace-nowrap py-2.5 pr-3 text-[#6b5a54]">
                                {new Date(inv.issuedAt).toLocaleDateString("en-IN", {
                                  timeZone: "Asia/Kolkata",
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </td>
                              <td className="py-2.5 pr-3">
                                <p className="font-medium text-[#241916]">{inv.customer?.name || "Customer"}</p>
                                <p className="text-[10px] text-[#6b5a54]">{inv.customer?.mobile || "-"}</p>
                              </td>
                              <td className="py-2.5 pr-3">
                                <span className="rounded-full bg-[#790d16]/10 px-2 py-0.5 text-[10px] font-bold text-[#790d16]">
                                  {inv.paymentMethod}
                                </span>
                                <span
                                  className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    inv.paymentStatus === "PAID"
                                      ? "bg-[#15803d]/12 text-[#15803d]"
                                      : inv.paymentStatus === "FAILED"
                                      ? "bg-red-100 text-red-700"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {inv.paymentStatus}
                                </span>
                              </td>
                              <td className="whitespace-nowrap py-2.5 pr-3 text-right font-bold text-[#790d16]">
                                ₹{Number(inv.pricing?.grandTotal || 0).toFixed(2)}
                              </td>
                              <td className="py-2.5 pr-3 text-[11px] font-medium">{inv.status}</td>
                              <td className="py-2.5">
                                <InvoiceActions
                                  idOrOrderNumber={inv.invoiceNumber}
                                  grandTotal={inv.pricing?.grandTotal}
                                  compact
                                  onView={() => {
                                    setPreviewError("");
                                    setPreviewInvoice(inv);
                                  }}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              {/* Invoice Preview Modal */}
              {previewInvoice && (
                <div
                  className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/55 p-2 sm:p-6 print:hidden"
                  onClick={() => setPreviewInvoice(null)}
                >
                  <div
                    className="relative my-2 w-full max-w-[820px] rounded-2xl bg-[#f8f1ea] p-3 shadow-2xl sm:p-5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#790d16]">
                        Invoice Preview — {previewInvoice.invoiceNumber}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={previewPdfBusy}
                          onClick={async () => {
                            setPreviewPdfBusy(true);
                            setPreviewError("");
                            try {
                              const { url, filename } = await fetchInvoicePdfBlobUrl(
                                previewInvoice.invoiceNumber
                              );
                              const a = document.createElement("a");
                              a.href = url;
                              a.download = filename;
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                              setTimeout(() => URL.revokeObjectURL(url), 5000);
                            } catch (err) {
                              setPreviewError(err.message || "Could not generate invoice PDF.");
                            } finally {
                              setPreviewPdfBusy(false);
                            }
                          }}
                          className="rounded-full bg-[#790d16] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5a0a11] disabled:opacity-60"
                        >
                          {previewPdfBusy ? "Generating..." : "Download PDF"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const url = `/invoice/${encodeURIComponent(
                              previewInvoice.invoiceNumber
                            )}?print=1`;
                            const win = window.open(url, "_blank", "noopener");
                            if (!win) {
                              window.location.href = url;
                            }
                          }}
                          className="rounded-full border border-[#790d16]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#790d16] hover:bg-[#fff5f3]"
                        >
                          Print / Save as PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewInvoice(null)}
                          className="rounded-full border border-[#790d16]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#241916]"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                    {previewError && (
                      <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                        {previewError}
                      </p>
                    )}
                    <InvoiceDocument invoice={previewInvoice} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 9. COUPONS */}
          {tab === "coupons" && (
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.post("/api/super-admin/coupons", couponForm);
                  setCouponForm({ ...couponForm, code: "", title: "" });
                  flash("Coupon created.");
                  loadTabData("coupons");
                }}
                className="grid gap-2 rounded-3xl border border-[#790d16]/10 bg-white p-5 text-xs sm:grid-cols-4"
              >
                <input required placeholder="CODE" value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} className="rounded-xl border border-[#790d16]/15 px-3 py-2 uppercase" />
                <input required placeholder="Title" value={couponForm.title} onChange={(e) => setCouponForm({ ...couponForm, title: e.target.value })} className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
                <input type="number" min="1" value={couponForm.discountValue} onChange={(e) => setCouponForm({ ...couponForm, discountValue: Number(e.target.value) })} className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
                <button type="submit" className="rounded-xl bg-[#790d16] px-4 py-2 font-medium text-white">Create Coupon</button>
              </form>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                {coupons.map((c) => (
                  <div key={c._id} className="flex items-center justify-between gap-2 rounded-2xl border border-[#790d16]/10 bg-white p-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-bold text-[#790d16]">{c.code}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${c.isActive !== false ? "bg-[#15803d]/15 text-[#15803d]" : "bg-gray-200 text-gray-600"}`}>
                          {c.isActive !== false ? "Active" : "Paused"}
                        </span>
                      </div>
                      <p className="truncate text-[#6b5a54]">{c.title}</p>
                    </div>
                    <ActionMenu
                      label={`Actions for coupon ${c.code}`}
                      items={[
                        {
                          id: "toggle",
                          label: c.isActive !== false ? "Pause Coupon" : "Activate Coupon",
                          icon: Power,
                          onClick: async () => {
                            await api.patch(`/api/super-admin/coupons/${c._id}`, { isActive: c.isActive === false });
                            loadTabData("coupons");
                          },
                        },
                        {
                          id: "duplicate",
                          label: "Duplicate Code",
                          icon: Copy,
                          onClick: async () => {
                            await api.post("/api/super-admin/coupons", {
                              code: `${c.code}COPY`,
                              title: `${c.title || c.code} (Copy)`,
                              discountType: c.discountType || "FLAT",
                              discountValue: Number(c.discountValue) || 50,
                              minOrderAmount: Number(c.minOrderAmount) || 0,
                              isActive: false,
                            });
                            loadTabData("coupons");
                          },
                        },
                        {
                          id: "delete",
                          label: "Delete Coupon",
                          icon: Trash2,
                          danger: true,
                          confirmTitle: `Delete coupon ${c.code}?`,
                          confirmMessage: "Customers will no longer be able to apply this coupon.",
                          confirmLabel: "Delete",
                          onClick: async () => {
                            await api.delete(`/api/super-admin/coupons/${c._id}`);
                            loadTabData("coupons");
                          },
                        },
                      ]}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 10. LOYALTY */}
          {tab === "loyalty" && (
            <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 space-y-3 text-xs">
              <h2 className="text-base font-bold">5-Tier Loyalty Gifts & Manual WhatsApp Contact</h2>
              {(loyaltyData.config?.tiers || []).map((tier, idx) => (
                <div key={tier.key} className="grid items-center gap-2 rounded-2xl bg-[#fffaf5] p-3 sm:grid-cols-12">
                  <div className="sm:col-span-3 font-semibold">{tier.name}</div>
                  <input
                    value={tier.giftDescription || ""}
                    onChange={(e) => {
                      const tiers = [...loyaltyData.config.tiers];
                      tiers[idx] = { ...tiers[idx], giftDescription: e.target.value };
                      setLoyaltyData({ ...loyaltyData, config: { ...loyaltyData.config, tiers } });
                    }}
                    className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-1.5 sm:col-span-9"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={async () => {
                  await api.patch("/api/loyalty/admin/config", { tiers: loyaltyData.config?.tiers || [] });
                  flash("Loyalty gifts updated.");
                }}
                className="rounded-full bg-[#790d16] px-5 py-2 font-medium text-white"
              >
                Save Loyalty Config
              </button>
              {loyaltyData.grants.map((g) => (
                <div key={g._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fffaf5] px-3 py-2">
                  <span>{g.userId?.name} • {g.tierName} ({g.status})</span>
                  {g.userId?.mobile && (
                    <a
                      href={`https://wa.me/91${String(g.userId.mobile).replace(/\D/g, "").slice(-10)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-[#15803d] px-3 py-1 text-[10px] text-white"
                    >
                      <MessageCircle className="h-3 w-3" /> WhatsApp
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 11. REVIEWS */}
          {tab === "reviews" && (
            <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 space-y-2 text-xs">
              <h2 className="text-base font-bold">Customer Reviews ({reviews.length})</h2>
              {reviews.length === 0 ? (
                <p className="text-[#6b5a54]">No customer reviews submitted yet.</p>
              ) : (
                reviews.map((rv) => (
                  <div key={rv._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fffaf5] p-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">{rv.productId?.name || "Dish"} • ★ {rv.rating}</p>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${rv.isApproved ? "bg-[#15803d]/15 text-[#15803d]" : "bg-gray-200 text-gray-600"}`}>
                          {rv.isApproved ? "Approved" : "Hidden"}
                        </span>
                      </div>
                      <p className="text-[#6b5a54]">{rv.comment}</p>
                    </div>
                    <ActionMenu
                      label="Review actions"
                      items={[
                        {
                          id: "moderate",
                          label: rv.isApproved ? "Hide Review" : "Approve Review",
                          icon: rv.isApproved ? EyeOff : Eye,
                          onClick: async () => {
                            await api.patch(`/api/central-admin/reviews/${rv._id}`, { isApproved: !rv.isApproved });
                            loadTabData("reviews");
                          },
                        },
                      ]}
                    />
                  </div>
                ))
              )}
            </div>
          )}

          {/* 12. FRANCHISE */}
          {tab === "franchise" && (
            <div className="space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {franchiseData.packages.map((p) => (
                  <div key={p._id} className="rounded-2xl border border-[#790d16]/12 bg-white p-4">
                    <p className="font-bold">{p.name}</p>
                    <p className="text-base font-bold text-[#790d16]">₹{Number(p.priceInr).toLocaleString("en-IN")}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5">
                <h2 className="mb-3 text-base font-bold">Franchise Enquiries ({franchiseData.enquiries.length})</h2>
                {franchiseData.enquiries.map((e) => (
                  <div key={e._id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#790d16]/8 py-2">
                    <span><strong>{e.fullName}</strong> • {e.mobile} • {e.city}</span>
                    <span>{e.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 13. ORDER ALERTS & PUSH NOTIFICATIONS */}
          {tab === "notifications" && (
            <div className="space-y-4 text-xs">
              <div className="rounded-3xl border border-[#790d16]/12 bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold">Order Alerts &amp; Push Notifications</h2>
                    <p className="text-[#6b5a54]">
                      Permission: <strong className="uppercase">{pushPermission}</strong> • Sound:{" "}
                      <strong>{soundOn ? "ON" : "MUTED"}</strong> • Repeating chime active while pending orders wait.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 rounded-full border border-[#790d16]/15 bg-[#fffaf5] px-3 py-1 text-[11px] font-medium text-[#33221c]">
                      Vol
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={ringVolume}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setRingVolume(v);
                          try {
                            localStorage.setItem("rg_admin_ring_volume", String(v));
                          } catch {}
                        }}
                        className="w-16 accent-[#790d16]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !soundOn;
                        setSoundOn(next);
                        if (next) playRing(4200);
                        else stopRing();
                      }}
                      className="rounded-full border border-[#790d16]/25 px-4 py-1.5 font-medium text-[#790d16]"
                    >
                      {soundOn ? "Mute Sound" : "Enable Sound"}
                    </button>
                    <button
                      type="button"
                      disabled={pushBusy || !pushSupported}
                      onClick={handleEnablePush}
                      className="rounded-full bg-[#15803d] px-4 py-1.5 font-medium text-white disabled:opacity-50"
                    >
                      {pushBusy ? "Enabling..." : "Enable Push on This Device"}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const { data } = await api.post("/api/push/test");
                          flash(data?.message || "Test push sent.");
                        } catch (err) {
                          flash(err.response?.data?.message || err.userMessage || "No registered push device yet.");
                        }
                      }}
                      className="rounded-full bg-[#790d16] px-4 py-1.5 font-medium text-white"
                    >
                      Send Test Push
                    </button>
                  </div>
                </div>
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                  <strong>Browser / OS Note:</strong> OS Push Notifications work when the browser is in background or closed via the Service Worker. Continuous repeating audio plays while this dashboard tab is open (after one user gesture per browser autoplay policy). On iOS Safari, add RG Biryani King to the Home Screen first for PWA push support.
                </p>
              </div>

              {pendingOrderAlerts.length > 0 && (
                <div className="rounded-3xl border border-red-200 bg-red-50 p-5 space-y-2">
                  <h3 className="text-sm font-bold text-red-800">
                    Pending Order Alerts ({pendingOrderAlerts.length})
                  </h3>
                  {pendingOrderAlerts.map((pa) => (
                    <div key={pa.orderId || pa.orderNumber} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2">
                      <span>
                        <strong>#{pa.orderNumber}</strong> • ₹{pa.amount}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patch(`/api/super-admin/orders/${pa.orderId}/status`, { status: "ORDER_ACCEPTED" });
                            setPendingOrderAlerts((prev) => prev.filter((x) => x.orderId !== pa.orderId));
                            flash(`Accepted #${pa.orderNumber}`);
                          }}
                          className="rounded-full bg-[#15803d] px-3 py-1 text-[10px] font-medium text-white"
                        >
                          ACCEPT ORDER
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOrderSearch(pa.orderNumber);
                            setTab("orders");
                          }}
                          className="rounded-full border border-[#790d16]/25 px-3 py-1 text-[10px] font-medium text-[#790d16]"
                        >
                          VIEW ORDER
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 space-y-2">
                <h3 className="text-sm font-bold">Registered Admin Push Devices ({pushDevices.length})</h3>
                {pushDevices.length === 0 ? (
                  <p className="text-[#6b5a54]">No push devices registered for this admin account yet.</p>
                ) : (
                  pushDevices.map((d) => (
                    <div key={d._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fffaf5] px-3 py-2">
                      <div>
                        <p className="font-semibold">{d.deviceLabel}</p>
                        <p className="text-[10px] text-[#6b5a54]">
                          Last sent: {d.lastSentAt ? new Date(d.lastSentAt).toLocaleString() : "Never"}
                          {d.lastError ? ` • Err: ${d.lastError}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.delete("/api/push/unsubscribe", { data: { id: d._id } });
                          flash("Device removed.");
                          loadTabData("notifications");
                        }}
                        className="rounded-full border border-red-200 px-3 py-1 text-[10px] font-medium text-red-700"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 space-y-2">
                <div className="flex justify-between">
                  <h3 className="text-sm font-bold">Notification History</h3>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.patch("/api/super-admin/alerts/read");
                      loadTabData("notifications");
                    }}
                    className="text-[#790d16] hover:underline"
                  >
                    Mark all read
                  </button>
                </div>
                {alerts.map((a) => (
                  <div key={a._id} className="rounded-xl bg-[#fffaf5] px-3 py-2">
                    <p className="font-semibold">{a.title}</p>
                    <p className="text-[#6b5a54]">{a.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 14. STAFF & ROLES (SUPER ADMIN) */}
          {tab === "staff" && isSuperAdmin && (
            <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 overflow-x-auto text-xs">
              <h2 className="mb-3 text-base font-bold">Staff & Roles (Super Admin Only)</h2>
              <table className="w-full min-w-[600px] text-left">
                <thead>
                  <tr className="border-b border-[#790d16]/12 text-[#790d16]">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Contact</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u._id} className="border-b border-[#790d16]/8">
                      <td className="py-2 pr-3 font-medium">{u.name}</td>
                      <td className="py-2 pr-3">{u.mobile || u.email}</td>
                      <td className="py-2 pr-3">
                        <select
                          value={u.role}
                          onChange={async (e) => {
                            await api.patch(`/api/super-admin/users/${u._id}/role`, { role: e.target.value });
                            flash("Role updated.");
                            loadTabData("staff");
                          }}
                          className="rounded-lg border border-[#790d16]/15 px-2 py-1"
                        >
                          {ALL_ROLES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patch(`/api/super-admin/users/${u._id}/status`, { isBlocked: !u.isBlocked });
                            loadTabData("staff");
                          }}
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                            u.isBlocked ? "bg-red-100 text-red-700" : "bg-[#15803d]/15 text-[#15803d]"
                          }`}
                        >
                          {u.isBlocked ? "Blocked" : "Active"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 15. SETTINGS: DELIVERY SLABS + ENCRYPTED 3RD-PARTY DELIVERY API */}
          {tab === "settings" && (
            <div className="space-y-5 text-xs">
              {isSuperAdmin && integration && (
                <div className="rounded-3xl border border-[#790d16]/12 bg-white p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold">Third-Party Delivery Provider Integration</h2>
                      <p className="text-[#6b5a54]">
                        Secrets are AES-256-GCM encrypted in MongoDB and never exposed to frontend.
                      </p>
                    </div>
                    <span className="rounded-full bg-[#fff5f3] px-3 py-1 font-semibold text-[#790d16]">
                      {integration.connectionStatus}
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      placeholder="Provider Name (e.g. Shiprocket / Porter)"
                      value={integration.providerName || ""}
                      onChange={(e) => setIntegration({ ...integration, providerName: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 px-3 py-2"
                    />
                    <input
                      placeholder="API Base URL (https://...)"
                      value={integration.apiBaseUrl || ""}
                      onChange={(e) => setIntegration({ ...integration, apiBaseUrl: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 px-3 py-2"
                    />
                    <input
                      placeholder="Merchant ID"
                      value={integration.merchantId || ""}
                      onChange={(e) => setIntegration({ ...integration, merchantId: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 px-3 py-2"
                    />
                    <select
                      value={integration.mode || "sandbox"}
                      onChange={(e) => setIntegration({ ...integration, mode: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2"
                    >
                      <option value="sandbox">Sandbox Mode</option>
                      <option value="production">Production Mode</option>
                    </select>
                    <input
                      type="password"
                      placeholder={integration.hasApiKey ? "API Key saved (leave blank to keep)" : "API Key"}
                      value={integrationSecrets.apiKey}
                      onChange={(e) => setIntegrationSecrets({ ...integrationSecrets, apiKey: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 px-3 py-2"
                    />
                    <input
                      type="password"
                      placeholder={integration.hasApiSecret ? "API Secret saved" : "API Secret"}
                      value={integrationSecrets.apiSecret}
                      onChange={(e) => setIntegrationSecrets({ ...integrationSecrets, apiSecret: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 px-3 py-2"
                    />
                    <input
                      type="password"
                      placeholder={integration.hasAccessToken ? "Access Token saved" : "Access Token"}
                      value={integrationSecrets.accessToken}
                      onChange={(e) => setIntegrationSecrets({ ...integrationSecrets, accessToken: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 px-3 py-2"
                    />
                    <input
                      type="password"
                      placeholder={integration.hasWebhookSecret ? "Webhook Secret saved" : "Webhook Secret"}
                      value={integrationSecrets.webhookSecret}
                      onChange={(e) => setIntegrationSecrets({ ...integrationSecrets, webhookSecret: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 px-3 py-2"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const { data } = await api.patch("/api/central-admin/delivery-integration", {
                          ...integration,
                          ...integrationSecrets,
                        });
                        setIntegration(data.config);
                        setIntegrationSecrets({ apiKey: "", apiSecret: "", accessToken: "", webhookSecret: "" });
                        flash("Delivery integration saved securely.");
                      }}
                      className="rounded-full bg-[#790d16] px-5 py-2 font-medium text-white"
                    >
                      Save Integration
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const { data } = await api.post("/api/central-admin/delivery-integration/test");
                          setIntegration(data.config);
                          flash(data.message);
                        } catch (err) {
                          flash(err.userMessage || "Connection test failed.");
                        }
                      }}
                      className="rounded-full border border-[#790d16]/25 px-5 py-2 font-medium text-[#790d16]"
                    >
                      Test Connection
                    </button>
                  </div>
                </div>
              )}

              {deliveryPricing.global && (
                <div className="rounded-3xl border border-[#790d16]/12 bg-white p-5 space-y-3">
                  <h2 className="text-base font-bold flex items-center gap-1.5">
                    <Truck className="h-4 w-4 text-[#790d16]" /> Distance-Based Delivery Pricing Slabs
                  </h2>
                  <div className="grid gap-2 sm:grid-cols-4">
                    <label className="space-y-1">
                      <span>Tax (₹)</span>
                      <input type="number" min="0" value={deliveryPricing.global.taxFlatInr ?? 0} onChange={(e) => setDeliveryPricing({ ...deliveryPricing, global: { ...deliveryPricing.global, taxFlatInr: Number(e.target.value) } })} className="w-full rounded-xl border border-[#790d16]/15 px-3 py-1.5" />
                    </label>
                    <label className="space-y-1">
                      <span>Packaging (₹)</span>
                      <input type="number" min="0" value={deliveryPricing.global.packagingFeeInr ?? 0} onChange={(e) => setDeliveryPricing({ ...deliveryPricing, global: { ...deliveryPricing.global, packagingFeeInr: Number(e.target.value) } })} className="w-full rounded-xl border border-[#790d16]/15 px-3 py-1.5" />
                    </label>
                    <label className="space-y-1">
                      <span>Free Delivery Above (₹)</span>
                      <input type="number" min="0" value={deliveryPricing.global.freeDeliveryThreshold ?? 499} onChange={(e) => setDeliveryPricing({ ...deliveryPricing, global: { ...deliveryPricing.global, freeDeliveryThreshold: Number(e.target.value) } })} className="w-full rounded-xl border border-[#790d16]/15 px-3 py-1.5" />
                    </label>
                    <label className="space-y-1">
                      <span>Max Auto KM</span>
                      <input type="number" min="1" value={deliveryPricing.global.maxAutoDeliveryKm ?? 10} onChange={(e) => setDeliveryPricing({ ...deliveryPricing, global: { ...deliveryPricing.global, maxAutoDeliveryKm: Number(e.target.value) } })} className="w-full rounded-xl border border-[#790d16]/15 px-3 py-1.5" />
                    </label>
                  </div>
                  {(deliveryPricing.global.deliverySlabs || []).map((s, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 rounded-xl bg-[#fffaf5] p-2">
                      <input value={s.label} onChange={(e) => { const arr=[...deliveryPricing.global.deliverySlabs]; arr[idx]={...arr[idx],label:e.target.value}; setDeliveryPricing({...deliveryPricing,global:{...deliveryPricing.global,deliverySlabs:arr}}); }} className="col-span-5 rounded-lg border border-[#790d16]/15 bg-white px-2 py-1" />
                      <input type="number" value={s.minKm} onChange={(e) => { const arr=[...deliveryPricing.global.deliverySlabs]; arr[idx]={...arr[idx],minKm:Number(e.target.value)}; setDeliveryPricing({...deliveryPricing,global:{...deliveryPricing.global,deliverySlabs:arr}}); }} className="col-span-2 rounded-lg border border-[#790d16]/15 bg-white px-2 py-1" />
                      <input type="number" value={s.maxKm} onChange={(e) => { const arr=[...deliveryPricing.global.deliverySlabs]; arr[idx]={...arr[idx],maxKm:Number(e.target.value)}; setDeliveryPricing({...deliveryPricing,global:{...deliveryPricing.global,deliverySlabs:arr}}); }} className="col-span-2 rounded-lg border border-[#790d16]/15 bg-white px-2 py-1" />
                      <input type="number" value={s.feeInr} onChange={(e) => { const arr=[...deliveryPricing.global.deliverySlabs]; arr[idx]={...arr[idx],feeInr:Number(e.target.value)}; setDeliveryPricing({...deliveryPricing,global:{...deliveryPricing.global,deliverySlabs:arr}}); }} className="col-span-3 rounded-lg border border-[#790d16]/15 bg-white px-2 py-1" />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={async () => {
                      await api.patch("/api/delivery-pricing/admin/global", deliveryPricing.global);
                      flash("Delivery slabs updated.");
                    }}
                    className="rounded-full bg-[#790d16] px-5 py-2 font-medium text-white"
                  >
                    Save Delivery Slabs
                  </button>
                </div>
              )}
            </div>
          )}

          {/* EMBEDDED: MENU ITEMS & CATEGORIES */}
          {(tab === "menu" || tab === "categories") && (
            <AdminCatalog
              embedded
              initialTab={tab === "categories" ? "categories" : "products"}
            />
          )}

          {/* EMBEDDED: MARKETING & WEBSITE CMS */}
          {(tab === "marketing" || tab === "cms") && (
            <AdminCms embedded initialTab={tab === "marketing" ? "campaigns" : "banners"} />
          )}

          {/* EMBEDDED: SUPPORT */}
          {tab === "support" && <Support embedded />}

          {/* 16. AUDIT LOGS */}
          {tab === "audit" && isSuperAdmin && (
            <div className="rounded-3xl border border-[#790d16]/10 bg-white p-5 space-y-2 text-xs">
              <h2 className="text-base font-bold">Audit Logs</h2>
              {auditLogs.map((l) => (
                <div key={l._id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-[#fffaf5] px-3 py-2">
                  <span>
                    <strong className="text-[#790d16]">{l.action}</strong> • {l.resourceType} ({l.actorRole})
                  </span>
                  <span className="text-[#6b5a54]">{new Date(l.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </main>

        {/* Mobile Bottom Quick-Nav Bar */}
        <nav
          aria-label="Admin mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[#790d16]/12 bg-[#fffdf9]/95 px-1 py-1.5 backdrop-blur-md lg:hidden"
        >
          <div className="grid grid-cols-5 items-center">
            {[
              { id: "dashboard", label: "Home", Icon: LayoutDashboard },
              { id: "orders", label: "Orders", Icon: ShoppingBag },
              { id: "menu", label: "Menu", Icon: UtensilsCrossed },
              { id: "outlets", label: "Outlets", Icon: Store },
              { id: "shipments", label: "Shadowfax", Icon: Truck },
            ].map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
                    active ? "bg-[#790d16]/10 text-[#790d16]" : "text-[#6b5a54]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};

export default AdminDashboard;
