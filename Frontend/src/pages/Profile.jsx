import React, { useEffect, useState, useCallback } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  UserRound,
  Phone,
  Mail,
  Package,
  MapPin,
  Gift,
  Heart,
  ShieldCheck,
  LogOut,
  Edit3,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Wallet,
  Laptop,
  Calendar,
  Bell,
} from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import FoodVisual from "../components/home/FoodVisual";
import InvoiceActions from "../components/InvoiceActions";
import { useAuth } from "../context/AuthContext";
import { useWishlist } from "../context/WishlistContext";
import api from "../services/api";

const TABS = [
  { id: "profile", label: "Edit Profile", icon: Edit3 },
  { id: "addresses", label: "Addresses", icon: MapPin },
  { id: "orders", label: "My Orders", icon: Package },
  { id: "wishlist", label: "Wishlist", icon: Heart },
  { id: "rewards", label: "Rewards", icon: Gift },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security", icon: ShieldCheck },
];

const ROLE_LABELS = {
  customer: "Customer",
  admin: "Admin",
  super_admin: "Super Admin",
  outlet_manager: "Outlet Manager",
  delivery_partner: "Delivery Partner",
  support_staff: "Support Staff",
};

const Profile = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, refreshUser, logout, logoutAll } = useAuth();
  const { removeFromWishlist } = useWishlist();

  const initialTab = searchParams.get("tab") || "profile";
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.id === initialTab) ? initialTab : "profile"
  );
  const [notice, setNotice] = useState({ type: "", text: "" });

  useEffect(() => {
    const qTab = searchParams.get("tab");
    if (qTab && TABS.some((t) => t.id === qTab) && qTab !== activeTab) {
      setActiveTab(qTab);
    }
  }, [searchParams, activeTab]);

  // Edit profile state
  const [form, setForm] = useState({
    name: "",
    email: "",
    dateOfBirth: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Sub-resource states
  const [addresses, setAddresses] = useState([]);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: "Home",
    houseFlat: "",
    streetArea: "",
    landmark: "",
    city: "Raipur",
    pincode: "",
    isDefault: false,
  });
  const [orders, setOrders] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [rewards, setRewards] = useState({ points: 0, walletBalance: 0, loyaltyTier: "Bronze", history: [] });
  const [loyalty, setLoyalty] = useState(null);
  const [notifCenter, setNotifCenter] = useState({
    notifications: [],
    unreadCount: 0,
    devices: [],
    preferences: { orderUpdatesPush: true, soundEnabled: true, marketingOptIn: false, loyaltyUpdatesPush: true },
  });
  const [sessions, setSessions] = useState([]);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || "",
        email: user.email || "",
        dateOfBirth: user.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : "",
      });
    }
  }, [user]);

  const loadTabData = useCallback(async (tab) => {
    try {
      if (tab === "addresses") {
        const { data } = await api.get("/api/profile/addresses");
        setAddresses(data.addresses || []);
      } else if (tab === "orders") {
        const { data } = await api.get("/api/profile/orders");
        setOrders(data.orders || []);
      } else if (tab === "wishlist") {
        const { data } = await api.get("/api/profile/wishlist");
        setWishlist(data.items || []);
      } else if (tab === "rewards") {
        const [rRes, lRes] = await Promise.all([
          api.get("/api/profile/rewards").catch(() => ({ data: {} })),
          api.get("/api/loyalty/me").catch(() => ({ data: {} })),
        ]);
        setRewards(
          rRes.data?.rewards || { points: 0, walletBalance: 0, loyaltyTier: "Regular Member", history: [] }
        );
        if (lRes.data?.loyalty) setLoyalty(lRes.data.loyalty);
      } else if (tab === "notifications") {
        const [histRes, prefRes, devRes] = await Promise.all([
          api.get("/api/customer-push/history").catch(() => ({ data: {} })),
          api.get("/api/customer-push/preferences").catch(() => ({ data: {} })),
          api.get("/api/customer-push/devices").catch(() => ({ data: {} })),
        ]);
        setNotifCenter({
          notifications: histRes.data?.notifications || [],
          unreadCount: histRes.data?.unreadCount || 0,
          preferences: prefRes.data?.preferences || {
            orderUpdatesPush: true,
            soundEnabled: true,
            marketingOptIn: false,
            loyaltyUpdatesPush: true,
          },
          devices: devRes.data?.devices || [],
        });
      } else if (tab === "security") {
        const { data } = await api.get("/api/auth/sessions");
        setSessions(data.sessions || []);
      }
    } catch {
      // Keep existing state cleanly
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "profile") {
      loadTabData(activeTab);
    }
  }, [activeTab, loadTabData]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice({ type: "", text: "" });
    try {
      const { data } = await api.patch("/api/auth/profile", {
        name: form.name,
        email: form.email,
        dateOfBirth: form.dateOfBirth || null,
      });
      if (data?.success && data?.user) {
        await refreshUser();
        setNotice({ type: "success", text: "Profile updated successfully!" });
      }
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Could not update profile." });
    } finally {
      setSavingProfile(false);
    }
  };

  const [editingAddressId, setEditingAddressId] = useState(null);
  const [detectingGps, setDetectingGps] = useState(false);

  const handleDetectCurrentLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setNotice({ type: "error", text: "Geolocation is not supported by your browser. Please enter address manually." });
      return;
    }
    setDetectingGps(true);
    setNotice({ type: "", text: "" });
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const { data } = await api.post("/api/profile/addresses/detect-location", { latitude, longitude });
          const d = data.detected || {};
          setAddrForm((prev) => ({
            ...prev,
            houseFlat: d.houseFlat || prev.houseFlat,
            streetArea: d.streetArea || prev.streetArea,
            city: d.city || "Indore",
            state: d.state || "Madhya Pradesh",
            pincode: d.pincode || prev.pincode,
            latitude: d.latitude,
            longitude: d.longitude,
            source: "GPS",
          }));
          setShowAddressForm(true);
          try { localStorage.removeItem("rg_geo_denied"); } catch {}
          setNotice({ type: "success", text: "Location detected! Please confirm details and click Save Address." });
        } catch (err) {
          setNotice({ type: "error", text: err.userMessage || "Could not detect address. Please enter manually." });
        } finally {
          setDetectingGps(false);
        }
      },
      () => {
        setDetectingGps(false);
        try { localStorage.setItem("rg_geo_denied", "1"); } catch {}
        setShowAddressForm(true);
        setNotice({ type: "error", text: "Location permission denied. You can enter your address manually below." });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const [addressActionId, setAddressActionId] = useState(null);
  const [confirmDeleteAddr, setConfirmDeleteAddr] = useState(null);

  const handleAddAddress = async (e) => {
    e.preventDefault();
    if (addressActionId) return;
    setAddressActionId(editingAddressId || "new");
    setNotice({ type: "", text: "" });
    try {
      if (editingAddressId) {
        await api.patch(`/api/profile/addresses/${editingAddressId}`, addrForm);
        setNotice({ type: "success", text: "Address updated!" });
      } else {
        await api.post("/api/profile/addresses", addrForm);
        setNotice({ type: "success", text: "Address saved!" });
      }
      setEditingAddressId(null);
      setAddrForm({ label: "Home", houseFlat: "", streetArea: "", landmark: "", city: "Indore", state: "Madhya Pradesh", pincode: "", isDefault: false, source: "MANUAL" });
      setShowAddressForm(false);
      await loadTabData("addresses");
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Could not save address." });
    } finally {
      setAddressActionId(null);
    }
  };

  const handleSetDefaultAddress = async (id) => {
    if (addressActionId) return;
    setAddressActionId(id);
    setNotice({ type: "", text: "" });
    try {
      await api.patch(`/api/profile/addresses/${id}/default`);
      await loadTabData("addresses");
      setNotice({ type: "success", text: "Default address updated!" });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Could not update default address." });
    } finally {
      setAddressActionId(null);
    }
  };

  const handleDeleteAddress = async (id) => {
    if (addressActionId) return;
    setAddressActionId(id);
    setNotice({ type: "", text: "" });
    try {
      await api.delete(`/api/profile/addresses/${id}`);
      setConfirmDeleteAddr(null);
      await loadTabData("addresses");
      setNotice({ type: "success", text: "Address deleted." });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Could not delete address." });
    } finally {
      setAddressActionId(null);
    }
  };

  const handleRemoveWishlist = async (productId) => {
    try {
      await removeFromWishlist(productId);
      await loadTabData("wishlist");
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const handleLogoutAll = async () => {
    await logoutAll();
    navigate("/login");
  };

  if (!user) return null;

  const initial = (user.name || user.mobile || "U").trim().charAt(0).toUpperCase();

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-6xl px-4 pt-32 pb-24 sm:px-6 lg:pt-32">
        {/* Profile Header Card */}
        <div className="mb-6 flex flex-col gap-5 rounded-3xl border border-[#790d16]/12 bg-white/92 p-6 shadow-[0_12px_36px_rgba(51,34,28,0.06)] backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {user.profile_photo || user.profilePhoto ? (
              <img
                src={user.profile_photo || user.profilePhoto}
                alt={user.name || "Profile"}
                className="h-20 w-20 rounded-full border-2 border-[#f8c28b] object-cover shadow-md"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#f8c28b] bg-gradient-to-br from-[#790d16] to-[#5a0a11] text-2xl font-semibold text-[#f8c28b] shadow-md">
                {initial}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-semibold text-[#33221c]">
                  {user.name || "RG Guest"}
                </h1>
                <span className="rounded-full bg-[#790d16]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#790d16]">
                  {ROLE_LABELS[user.role] || user.role}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#33221c]/65">
                {user.mobile && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-[#790d16]" /> +91 {user.mobile}
                  </span>
                )}
                {user.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-[#790d16]" /> {user.email}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#790d16]/25 bg-[#fff5f3] px-5 py-2.5 text-sm font-medium text-[#790d16] transition hover:bg-[#790d16] hover:text-white"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </div>

        {/* Notice banner */}
        {notice.text && (
          <div
            className={`mb-5 flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm ${
              notice.type === "success"
                ? "border-[#15803d]/25 bg-[#f0fdf4] text-[#15803d]"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {notice.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Layout: Sidebar Tabs + Content Panel */}
        <div className="grid gap-6 lg:grid-cols-12">
          <nav className="flex gap-2 overflow-x-auto pb-1 lg:col-span-3 lg:flex-col lg:overflow-visible">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSearchParams(tab.id === "profile" ? {} : { tab: tab.id }, { replace: true });
                    setNotice({ type: "", text: "" });
                  }}
                  className={`flex shrink-0 items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium transition ${
                    active
                      ? "bg-[#790d16] text-white shadow-md"
                      : "border border-[#790d16]/10 bg-white/85 text-[#33221c]/80 hover:bg-[#fff5f3] hover:text-[#790d16]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <section className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-6 shadow-sm backdrop-blur-xl lg:col-span-9">
            {/* EDIT PROFILE */}
            {activeTab === "profile" && (
              <div>
                <h2 className="text-xl font-semibold text-[#33221c]">Edit Profile</h2>
                <p className="mt-1 text-xs text-[#33221c]/60">
                  Changes are saved directly to your local MongoDB account.
                </p>

                <form onSubmit={handleSaveProfile} className="mt-6 grid max-w-xl gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-medium text-[#33221c]/75">
                      Full Name
                    </label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#790d16]/15 bg-[#fffdf8] px-3.5 py-2.5">
                      <UserRound className="h-4 w-4 text-[#790d16]" />
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        className="w-full bg-transparent text-sm focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#33221c]/75">
                      Email Address
                    </label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#790d16]/15 bg-[#fffdf8] px-3.5 py-2.5">
                      <Mail className="h-4 w-4 text-[#790d16]" />
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="you@example.com"
                        className="w-full bg-transparent text-sm focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#33221c]/75">
                      Date of Birth
                    </label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#790d16]/15 bg-[#fffdf8] px-3.5 py-2.5">
                      <Calendar className="h-4 w-4 text-[#790d16]" />
                      <input
                        type="date"
                        value={form.dateOfBirth}
                        onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                        className="w-full bg-transparent text-sm focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2 pt-2">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="rounded-full bg-gradient-to-r from-[#790d16] to-[#5a0a11] px-6 py-2.5 text-sm font-medium text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
                    >
                      {savingProfile ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* ADDRESSES */}
            {activeTab === "addresses" && (
              <div>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold text-[#33221c]">Saved Addresses</h2>
                    <p className="text-xs text-[#33221c]/60">Used for automatic nearest-outlet delivery routing.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={detectingGps}
                      onClick={handleDetectCurrentLocation}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#790d16]/25 bg-white px-4 py-2 text-xs font-medium text-[#790d16] hover:bg-[#fff5f3] disabled:opacity-60"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {detectingGps ? "Detecting GPS..." : "Detect Current Location"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAddressId(null);
                        setShowAddressForm((v) => !v);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#790d16] px-4 py-2 text-xs font-medium text-white hover:bg-[#5a0a11]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Another Location
                    </button>
                  </div>
                </div>

                {showAddressForm && (
                  <form onSubmit={handleAddAddress} className="mb-6 grid gap-3 rounded-2xl border border-[#790d16]/15 bg-[#fff5f3]/60 p-4 sm:grid-cols-2">
                    <select
                      value={addrForm.label}
                      onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-sm"
                    >
                      <option value="Home">Home</option>
                      <option value="Work">Work</option>
                      <option value="Other">Other</option>
                    </select>
                    <input
                      required
                      placeholder="House / Flat No."
                      value={addrForm.houseFlat}
                      onChange={(e) => setAddrForm({ ...addrForm, houseFlat: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      required
                      placeholder="Street / Colony / Area"
                      value={addrForm.streetArea}
                      onChange={(e) => setAddrForm({ ...addrForm, streetArea: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Landmark (optional)"
                      value={addrForm.landmark}
                      onChange={(e) => setAddrForm({ ...addrForm, landmark: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      required
                      placeholder="City"
                      value={addrForm.city}
                      onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      required
                      placeholder="Pincode"
                      value={addrForm.pincode}
                      onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })}
                      className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="sm:col-span-2 rounded-xl bg-[#790d16] py-2.5 text-sm font-medium text-white hover:bg-[#5a0a11]"
                    >
                      Save Address
                    </button>
                  </form>
                )}

                {addresses.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[#790d16]/20 p-8 text-center text-sm text-[#33221c]/60">
                    No saved addresses yet. Add your first delivery address above.
                  </p>
                ) : (
                  <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {addresses.map((addr) => {
                      const lng = addr.location?.coordinates?.[0];
                      const lat = addr.location?.coordinates?.[1];
                      const hasGps = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
                      const fullAddressText = [
                        addr.houseFlat,
                        addr.streetArea,
                        addr.landmark,
                        addr.city,
                        addr.state,
                        addr.pincode,
                      ]
                        .filter(Boolean)
                        .join(", ");
                      const mapsHref = hasGps
                        ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddressText)}`;
                      const isBusy = addressActionId === addr._id;

                      return (
                        <div
                          key={addr._id}
                          className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[#790d16]/12 bg-[#fffdf8] p-4 shadow-xs transition hover:border-[#790d16]/25 hover:shadow-sm"
                        >
                          <div className="min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-full bg-[#790d16]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#790d16]">
                                  {addr.label || "HOME"}
                                </span>
                                {addr.isDefault && (
                                  <span className="rounded-full bg-[#15803d]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#15803d]">
                                    DEFAULT
                                  </span>
                                )}
                                {addr.source === "GPS" && (
                                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                                    GPS
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteAddr(addr)}
                                title="Delete address"
                                aria-label={`Delete ${addr.label || "saved"} address`}
                                className="shrink-0 rounded-lg p-1.5 text-[#33221c]/45 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                            <p className="mt-2.5 break-words text-sm font-semibold leading-snug text-[#33221c]">
                              {addr.houseFlat}, {addr.streetArea}
                            </p>
                            <p className="mt-0.5 break-words text-xs leading-relaxed text-[#33221c]/65">
                              {addr.landmark ? `${addr.landmark}, ` : ""}
                              {addr.city}{addr.state ? `, ${addr.state}` : ""} - {addr.pincode}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 border-t border-[#790d16]/10 pt-3 text-[11px]">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setEditingAddressId(addr._id);
                                setAddrForm({
                                  label: addr.label || "Home",
                                  houseFlat: addr.houseFlat || "",
                                  streetArea: addr.streetArea || "",
                                  landmark: addr.landmark || "",
                                  city: addr.city || "Indore",
                                  state: addr.state || "Madhya Pradesh",
                                  pincode: addr.pincode || "",
                                  latitude: hasGps ? lat : undefined,
                                  longitude: hasGps ? lng : undefined,
                                  isDefault: Boolean(addr.isDefault),
                                  source: addr.source || "MANUAL",
                                });
                                setShowAddressForm(true);
                              }}
                              className="min-h-[32px] rounded-full border border-[#790d16]/25 bg-white px-3 py-1 font-semibold text-[#790d16] transition hover:bg-[#fff5f3] disabled:opacity-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={addr.isDefault || isBusy}
                              onClick={() => handleSetDefaultAddress(addr._id)}
                              className={`min-h-[32px] rounded-full border px-3 py-1 font-semibold transition ${
                                addr.isDefault
                                  ? "cursor-not-allowed border-[#15803d]/20 bg-[#f0fdf4]/60 text-[#15803d]/60"
                                  : "border-[#15803d]/30 bg-white text-[#15803d] hover:bg-[#f0fdf4] disabled:opacity-50"
                              }`}
                            >
                              {isBusy ? "Updating..." : addr.isDefault ? "Default" : "Set as Default"}
                            </button>
                            <a
                              href={mapsHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[32px] items-center rounded-full border border-[#33221c]/15 bg-white px-3 py-1 font-semibold text-[#33221c]/80 transition hover:bg-[#fff5f3]"
                            >
                              View on Maps
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {confirmDeleteAddr && (
                    <div
                      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
                      onClick={() => !addressActionId && setConfirmDeleteAddr(null)}
                    >
                      <div
                        role="alertdialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-sm rounded-3xl border border-[#790d16]/15 bg-white p-6 shadow-2xl"
                      >
                        <h3 className="text-base font-bold text-[#33221c]">Delete this address?</h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#6b5a54]">
                          {confirmDeleteAddr.houseFlat}, {confirmDeleteAddr.streetArea}, {confirmDeleteAddr.city} - {confirmDeleteAddr.pincode}
                        </p>
                        <div className="mt-5 flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={Boolean(addressActionId)}
                            onClick={() => setConfirmDeleteAddr(null)}
                            className="rounded-xl border border-[#790d16]/20 px-4 py-2 text-xs font-semibold text-[#33221c] hover:bg-[#fff5f3]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(addressActionId)}
                            onClick={() => handleDeleteAddress(confirmDeleteAddr._id)}
                            className="rounded-xl bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                          >
                            {addressActionId === confirmDeleteAddr._id ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                  </>
                )}
              </div>
            )}

            {/* ORDERS */}
            {activeTab === "orders" && (
              <div>
                <h2 className="text-xl font-semibold text-[#33221c]">My Orders</h2>
                {orders.length === 0 ? (
                  <div className="mt-5 rounded-2xl border border-dashed border-[#790d16]/20 p-10 text-center">
                    <Package className="mx-auto mb-2 h-8 w-8 text-[#790d16]/40" />
                    <p className="text-sm text-[#33221c]/70">No orders placed yet.</p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {orders.map((order) => (
                      <div key={order._id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#790d16]/12 p-4">
                        <div>
                          <p className="text-sm font-semibold text-[#33221c]">#{order.orderNumber}</p>
                          <p className="text-xs text-[#33221c]/60">{order.outletId?.area || "RG Kitchen"} • {order.status}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#790d16]">₹{order.pricing?.grandTotal}</span>
                          {!["CANCELLED", "REJECTED"].includes(order.status) && order.paymentStatus !== "FAILED" && (
                            <InvoiceActions idOrOrderNumber={order.orderNumber} grandTotal={order.pricing?.grandTotal} compact />
                          )}
                          <button
                            type="button"
                            onClick={() => navigate(`/orders/${order.orderNumber}/track`)}
                            className="rounded-full bg-[#15803d] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#166534]"
                          >
                            Track
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* WISHLIST */}
            {activeTab === "wishlist" && (
              <div>
                <h2 className="text-xl font-semibold text-[#33221c]">Wishlist</h2>
                {wishlist.length === 0 ? (
                  <div className="mt-5 rounded-2xl border border-dashed border-[#790d16]/20 p-10 text-center">
                    <Heart className="mx-auto mb-2 h-8 w-8 text-[#790d16]/40" />
                    <p className="text-sm text-[#33221c]/70">Your wishlist is empty.</p>
                  </div>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {wishlist.map((item) => {
                      const imgSrc = Array.isArray(item.images)
                        ? item.images[0]?.url || item.images[0]
                        : item.image;
                      const detailUrl = item.slug ? `/product/${item.slug}` : "/menu";
                      const finalPrice = item.discountPrice ?? item.price;
                      const hasDiscount =
                        item.discountPrice != null &&
                        item.price != null &&
                        Number(item.discountPrice) < Number(item.price);

                      return (
                        <div
                          key={item._id}
                          className="group flex items-center gap-3 rounded-2xl border border-[#790d16]/12 bg-white p-2.5 transition hover:border-[#790d16]/30 hover:shadow-md"
                        >
                          <Link
                            to={detailUrl}
                            className="flex min-w-0 flex-1 items-center gap-3"
                          >
                            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#790d16]/10 bg-[#fff5f3]">
                              <FoodVisual
                                src={imgSrc}
                                alt={item.name}
                                slug={item.slug}
                                compact
                                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-[#33221c] transition group-hover:text-[#790d16]">
                                {item.name}
                              </p>
                              <div className="mt-0.5 flex items-center gap-1.5">
                                <span className="text-xs font-bold text-[#790d16]">
                                  ₹{finalPrice}
                                </span>
                                {hasDiscount && (
                                  <span className="text-[11px] text-[#33221c]/45 line-through">
                                    ₹{item.price}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[10px] font-medium text-[#790d16]/75">
                                View Details →
                              </p>
                            </div>
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleRemoveWishlist(item._id)}
                            aria-label={`Remove ${item.name} from wishlist`}
                            className="shrink-0 rounded-lg p-1.5 text-[#33221c]/50 transition hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* REWARDS & 5-TIER LOYALTY */}
            {activeTab === "rewards" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-semibold text-[#33221c]">Rewards & Loyalty Membership</h2>
                  <p className="mt-0.5 text-xs text-[#33221c]/60">
                    Only successfully completed and delivered orders count toward your membership tier.
                  </p>
                </div>

                {/* Membership Hero Card */}
                <div className="rounded-3xl bg-gradient-to-br from-[#4a070d] via-[#790d16] to-[#5a0a11] p-5 text-white shadow-lg sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-widest text-[#f8c28b]">
                        Current Membership
                      </p>
                      <h3 className="mt-1 text-2xl font-semibold sm:text-3xl">
                        {loyalty?.currentTier?.name || rewards.loyaltyTier || "Regular Member"}
                      </h3>
                      <p className="mt-1 text-xs text-white/80">
                        {loyalty?.deliveredOrders ?? 0} delivered order(s) completed
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white/10 px-4 py-2 text-right backdrop-blur-sm">
                      <p className="text-lg font-semibold text-[#f8c28b]">{rewards.points || 0} pts</p>
                      <p className="text-[10px] text-white/75">Wallet: ₹{rewards.walletBalance || 0}</p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-5">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] text-white/85">
                      <span>
                        {loyalty?.nextTier
                          ? `${loyalty.remainingOrders} more delivered order(s) to unlock ${loyalty.nextTier.name}`
                          : "You have unlocked our highest Diamond royal tier!"}
                      </span>
                      <span className="font-semibold text-[#f8c28b]">
                        {loyalty?.progressPercent ?? 0}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#f8c28b] to-amber-300 transition-all duration-500"
                        style={{ width: `${Math.min(100, loyalty?.progressPercent ?? 0)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* 5-Tier Visual Timeline */}
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-[#33221c]">
                    All 5 Membership Levels
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {(
                      loyalty?.allTiers || [
                        { key: "regular", name: "Regular Member", minOrders: 0, maxOrders: 9, giftDescription: "Earn loyalty points on delivered orders" },
                        { key: "silver", name: "Silver", minOrders: 10, maxOrders: 19, giftDescription: "Complimentary dessert / starter reward" },
                        { key: "gold", name: "Gold", minOrders: 20, maxOrders: 49, giftDescription: "Special Gold coupon + priority support" },
                        { key: "platinum", name: "Platinum", minOrders: 50, maxOrders: 99, giftDescription: "Curated Platinum royal gift box" },
                        { key: "diamond", name: "Diamond", minOrders: 100, maxOrders: null, giftDescription: "VIP Diamond royal hamper & feast" },
                      ]
                    ).map((tier) => {
                      const delivered = loyalty?.deliveredOrders ?? 0;
                      const unlocked = delivered >= tier.minOrders;
                      const isCurrent = loyalty?.currentTier?.key === tier.key;
                      return (
                        <div
                          key={tier.key}
                          className={`rounded-2xl border p-4 transition ${
                            isCurrent
                              ? "border-[#790d16] bg-[#fff5f3] shadow-sm"
                              : unlocked
                              ? "border-[#15803d]/25 bg-[#f0fdf4]/70"
                              : "border-[#790d16]/12 bg-white"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-[#33221c]">
                              {tier.name}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                isCurrent
                                  ? "bg-[#790d16] text-white"
                                  : unlocked
                                  ? "bg-[#15803d]/15 text-[#15803d]"
                                  : "bg-gray-100 text-gray-600"
                              }`}
                            >
                              {isCurrent ? "Current" : unlocked ? "Unlocked" : "Locked"}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] font-medium text-[#790d16]">
                            {tier.maxOrders
                              ? `${tier.minOrders}–${tier.maxOrders} delivered orders`
                              : `${tier.minOrders}+ delivered orders`}
                          </p>
                          <p className="mt-2 text-xs text-[#33221c]/75">
                            {tier.giftDescription || "Exclusive royal member perks."}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Reward Grant History */}
                {loyalty?.grants?.length > 0 && (
                  <div>
                    <h3 className="mb-2.5 text-sm font-semibold text-[#33221c]">
                      Your Membership Gift Status
                    </h3>
                    <div className="space-y-2">
                      {loyalty.grants.map((g) => (
                        <div
                          key={g._id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#790d16]/12 bg-[#fffdf8] px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#33221c]">
                              {g.tierName} Reward
                            </p>
                            <p className="text-[#33221c]/65">
                              {g.giftDescription} • Achieved{" "}
                              {new Date(g.achievedAt).toLocaleDateString()}
                            </p>
                          </div>
                          <span className="rounded-full bg-[#790d16]/10 px-3 py-1 text-[10px] font-semibold uppercase text-[#790d16]">
                            {g.status}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] text-[#33221c]/60">
                      Our team manually reaches out via your registered WhatsApp/mobile number to coordinate approved membership gifts.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* NOTIFICATIONS CENTER */}
            {activeTab === "notifications" && (
              <div className="space-y-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-semibold text-[#33221c]">
                      Notifications &amp; Preferences
                      {notifCenter.unreadCount > 0 && (
                        <span className="ml-2 rounded-full bg-[#790d16] px-2 py-0.5 text-[11px] text-white">
                          {notifCenter.unreadCount} unread
                        </span>
                      )}
                    </h2>
                    <p className="text-[#33221c]/60">
                      Order status updates and optional promotional consent.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
                            setNotice({ type: "error", text: "Push notifications are not supported by this browser." });
                            return;
                          }
                          const perm = await Notification.requestPermission();
                          if (perm !== "granted") {
                            setNotice({ type: "error", text: "Notification permission denied." });
                            return;
                          }
                          const reg = await navigator.serviceWorker.register("/sw.js");
                          await navigator.serviceWorker.ready;
                          const { data: keyData } = await api.get("/api/customer-push/public-key");
                          const raw = window.atob(
                            (keyData.publicKey + "=".repeat((4 - (keyData.publicKey.length % 4)) % 4))
                              .replace(/-/g, "+")
                              .replace(/_/g, "/")
                          );
                          const keyBytes = Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
                          const sub = await reg.pushManager.subscribe({
                            userVisibleOnly: true,
                            applicationServerKey: keyBytes,
                          });
                          await api.post("/api/customer-push/subscribe", {
                            subscription: sub.toJSON(),
                            deviceLabel: `${navigator.platform || "Device"} • Browser`,
                          });
                          setNotice({ type: "success", text: "Order push notifications enabled on this device!" });
                          loadTabData("notifications");
                        } catch (err) {
                          setNotice({ type: "error", text: err.userMessage || err.message || "Could not enable push." });
                        }
                      }}
                      className="rounded-full bg-[#15803d] px-4 py-1.5 font-medium text-white"
                    >
                      Enable Push
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.patch("/api/customer-push/history/read-all");
                        loadTabData("notifications");
                      }}
                      className="rounded-full border border-[#790d16]/25 px-3.5 py-1.5 font-medium text-[#790d16]"
                    >
                      Mark all read
                    </button>
                  </div>
                </div>

                {/* Preferences */}
                <div className="grid gap-2.5 sm:grid-cols-2 rounded-2xl border border-[#790d16]/12 bg-[#fffaf5] p-4">
                  {[
                    { key: "orderUpdatesPush", label: "Order Status Push Updates" },
                    { key: "soundEnabled", label: "Optional In-App Alert Chime (no repeat)" },
                    { key: "loyaltyUpdatesPush", label: "Loyalty Tier & Reward Alerts" },
                    { key: "marketingOptIn", label: "Promotional Offers & Coupons (Explicit Opt-In)" },
                  ].map((p) => (
                    <label key={p.key} className="flex items-center gap-2 font-medium text-[#33221c]">
                      <input
                        type="checkbox"
                        checked={Boolean(notifCenter.preferences?.[p.key])}
                        onChange={async (e) => {
                          const nextVal = e.target.checked;
                          await api.patch("/api/customer-push/preferences", { [p.key]: nextVal });
                          setNotifCenter((prev) => ({
                            ...prev,
                            preferences: { ...prev.preferences, [p.key]: nextVal },
                          }));
                        }}
                      />
                      {p.label}
                    </label>
                  ))}
                </div>

                {/* Registered Devices */}
                {notifCenter.devices.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="font-semibold text-[#33221c]">Registered Devices</h3>
                    {notifCenter.devices.map((d) => (
                      <div key={d._id} className="flex items-center justify-between rounded-xl border border-[#790d16]/10 bg-white px-3 py-2">
                        <span>{d.deviceLabel}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.delete("/api/customer-push/unsubscribe", { data: { id: d._id } });
                            loadTabData("notifications");
                          }}
                          className="text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* History */}
                <div className="space-y-2">
                  <h3 className="font-semibold text-[#33221c]">Recent Updates</h3>
                  {notifCenter.notifications.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[#790d16]/20 p-6 text-center text-[#33221c]/60">
                      No order notifications yet.
                    </p>
                  ) : (
                    notifCenter.notifications.map((n) => (
                      <div
                        key={n._id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 ${
                          n.isRead ? "border-[#790d16]/8 bg-white" : "border-[#790d16]/25 bg-[#fff5f3]"
                        }`}
                      >
                        <div>
                          <p className="font-semibold text-[#33221c]">{n.title}</p>
                          <p className="text-[#33221c]/70">{n.body}</p>
                          <p className="text-[10px] text-[#33221c]/50">
                            {new Date(n.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          {n.meta?.orderNumber && (
                            <button
                              type="button"
                              onClick={() => navigate(`/orders/${n.meta.orderNumber}/track`)}
                              className="rounded-full bg-[#15803d] px-3 py-1 text-[10px] font-medium text-white"
                            >
                              Track
                            </button>
                          )}
                          {!n.isRead && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.patch(`/api/customer-push/history/${n._id}/read`);
                                loadTabData("notifications");
                              }}
                              className="text-[10px] text-[#790d16] hover:underline"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* SECURITY */}
            {activeTab === "security" && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold text-[#33221c]">Account Security</h2>
                    <p className="text-xs text-[#33221c]/60">Active login sessions backed by rotated refresh tokens.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogoutAll}
                    className="rounded-full border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-600 hover:text-white transition"
                  >
                    Logout All Devices
                  </button>
                </div>

                <div className="mt-5 space-y-2.5">
                  {sessions.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[#790d16]/20 p-6 text-center text-xs text-[#33221c]/60">
                      No active refresh sessions recorded.
                    </p>
                  ) : (
                    sessions.map((s) => (
                      <div key={s._id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#790d16]/10 bg-[#fffdf8] p-3.5 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Laptop className="h-4 w-4 shrink-0 text-[#790d16]" />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#33221c]">
                              {s.userAgent || "Web Browser Session"}
                            </p>
                            <p className="text-[#33221c]/55">
                              {new Date(s.createdAt).toLocaleString()}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#15803d]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#15803d]">
                          Active
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Profile;
