import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  Bike,
  Power,
  MapPin,
  Phone,
  Navigation,
  CheckCircle2,
  XCircle,
  IndianRupee,
  PackageCheck,
  AlertCircle,
} from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";
import { getSocket } from "../services/socket";

const NEXT_STATUS = {
  RIDER_ASSIGNED: { next: "RIDER_PICKED_UP", label: "Mark Picked Up" },
  RIDER_PICKED_UP: { next: "ON_THE_WAY", label: "Start Delivery (On the Way)" },
  ON_THE_WAY: { next: "NEAR_YOUR_LOCATION", label: "Mark Arriving Soon" },
  NEAR_YOUR_LOCATION: { next: "DELIVERED", label: "Complete Delivery" },
};

const DeliveryDashboard = () => {
  const [partner, setPartner] = useState(null);
  const [stats, setStats] = useState({ dailyCompleted: 0, dailyEarnings: 0, totalDeliveries: 0, totalEarnings: 0 });
  const [assignments, setAssignments] = useState([]);
  const [sharingOrderId, setSharingOrderId] = useState(null);
  const [gpsStatus, setGpsStatus] = useState("");
  const [notice, setNotice] = useState("");
  const watchIdRef = useRef(null);

  const loadData = useCallback(async () => {
    try {
      const [meRes, asgRes] = await Promise.all([
        api.get("/api/delivery/me"),
        api.get("/api/delivery/assignments"),
      ]);
      setPartner(meRes.data.partner);
      setStats(meRes.data.stats || {});
      setAssignments(asgRes.data.assignments || []);
    } catch (err) {
      setNotice(err.userMessage || "Failed to load delivery dashboard.");
    }
  }, []);

  useEffect(() => {
    loadData();
    const socket = getSocket();
    const onNotif = () => loadData();
    socket.on("notification:new", onNotif);
    if (!socket.connected) socket.connect();
    return () => {
      socket.off("notification:new", onNotif);
      stopGps();
    };
  }, [loadData]);

  const stopGps = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharingOrderId(null);
    setGpsStatus("");
  };

  const startGpsSharing = (orderId) => {
    if (!navigator.geolocation) {
      setGpsStatus("Geolocation is not supported by this browser.");
      return;
    }
    stopGps();
    setSharingOrderId(orderId);
    setGpsStatus("Requesting GPS permission...");

    const socket = getSocket();
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const payload = {
          orderId,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          heading: pos.coords.heading || 0,
          speedKmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0,
          accuracyMeters: pos.coords.accuracy,
        };
        if (socket.connected) {
          socket.emit("rider:location", payload);
        } else {
          api.post(`/api/delivery/orders/${orderId}/location`, payload).catch(() => {});
        }
        setGpsStatus(`Sharing live GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
      },
      (err) => {
        setGpsStatus(
          err.code === 1
            ? "Location permission denied. Enable GPS to share live tracking."
            : "Unable to read GPS signal right now."
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
  };

  const handleToggleOnline = async () => {
    try {
      const next = !partner?.isOnline;
      if (!next) stopGps();
      await api.patch("/api/delivery/availability", { isOnline: next });
      await loadData();
    } catch (err) {
      setNotice(err.userMessage || "Could not update availability.");
    }
  };

  const handleRespond = async (id, action) => {
    try {
      await api.post(`/api/delivery/assignments/${id}/respond`, { action });
      setNotice(action === "ACCEPT" ? "Assignment accepted!" : "Assignment rejected.");
      await loadData();
    } catch (err) {
      setNotice(err.userMessage || "Could not respond to assignment.");
    }
  };

  const [deliveryOtpByOrder, setDeliveryOtpByOrder] = useState({});

  const handleStatusUpdate = async (orderId, nextStatus) => {
    try {
      const payload = { status: nextStatus };
      if (nextStatus === "DELIVERED") {
        const otp = String(deliveryOtpByOrder[orderId] || "").trim();
        if (!/^\d{4}$/.test(otp)) {
          setNotice("Please enter the customer's 4-digit Delivery OTP to complete delivery.");
          return;
        }
        payload.deliveryOtp = otp;
      }
      await api.patch(`/api/delivery/orders/${orderId}/status`, payload);
      if (nextStatus === "DELIVERED") {
        stopGps();
        setDeliveryOtpByOrder((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
      }
      setNotice(`Order marked as ${nextStatus.replace(/_/g, " ")}.`);
      await loadData();
    } catch (err) {
      setNotice(err.userMessage || "Status update failed.");
    }
  };

  const activeList = assignments.filter((a) => ["PENDING", "ACCEPTED"].includes(a.status));
  const historyList = assignments.filter((a) => !["PENDING", "ACCEPTED"].includes(a.status));

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-6xl px-4 pt-32 pb-24 sm:px-6">
        {/* Top Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#790d16]/12 bg-white/95 p-5 shadow-md">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#790d16]/10 text-[#790d16]">
              <Bike className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-xl font-semibold text-[#33221c]">Delivery Partner Dashboard</h1>
              <p className="text-xs text-[#33221c]/60">
                {partner?.isOnline ? "Online & ready for orders" : "Currently Offline"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleOnline}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium text-white transition ${
              partner?.isOnline ? "bg-[#15803d] hover:bg-[#166534]" : "bg-[#790d16] hover:bg-[#5a0a11]"
            }`}
          >
            <Power className="h-4 w-4" />
            {partner?.isOnline ? "Online (Tap to Go Offline)" : "Go Online"}
          </button>
        </div>

        {notice && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-[#790d16]/20 bg-[#fff5f3] px-4 py-3 text-xs text-[#790d16]">
            <AlertCircle className="h-4 w-4 shrink-0" /> {notice}
          </div>
        )}

        {gpsStatus && (
          <div className="mb-4 rounded-2xl border border-[#15803d]/25 bg-[#f0fdf4] px-4 py-2.5 text-xs text-[#15803d]">
            {gpsStatus}
          </div>
        )}

        {/* Stats */}
        <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#790d16]/10 bg-white/90 p-4">
            <PackageCheck className="h-5 w-5 text-[#15803d]" />
            <p className="mt-2 text-2xl font-semibold text-[#33221c]">{stats.dailyCompleted || 0}</p>
            <p className="text-[11px] text-[#33221c]/60">Today Completed</p>
          </div>
          <div className="rounded-2xl border border-[#790d16]/10 bg-white/90 p-4">
            <IndianRupee className="h-5 w-5 text-[#790d16]" />
            <p className="mt-2 text-2xl font-semibold text-[#790d16]">₹{stats.dailyEarnings || 0}</p>
            <p className="text-[11px] text-[#33221c]/60">Today Earnings</p>
          </div>
          <div className="rounded-2xl border border-[#790d16]/10 bg-white/90 p-4">
            <Bike className="h-5 w-5 text-[#b45309]" />
            <p className="mt-2 text-2xl font-semibold text-[#33221c]">{stats.totalDeliveries || 0}</p>
            <p className="text-[11px] text-[#33221c]/60">Total Deliveries</p>
          </div>
          <div className="rounded-2xl border border-[#790d16]/10 bg-white/90 p-4">
            <IndianRupee className="h-5 w-5 text-[#15803d]" />
            <p className="mt-2 text-2xl font-semibold text-[#15803d]">₹{stats.totalEarnings || 0}</p>
            <p className="text-[11px] text-[#33221c]/60">Total Earnings</p>
          </div>
        </div>

        {/* Active & Pending Assignments */}
        <h2 className="mb-3 text-lg font-semibold text-[#33221c]">Active Assignments</h2>
        {activeList.length === 0 ? (
          <p className="mb-8 rounded-2xl border border-dashed border-[#790d16]/20 bg-white/80 p-8 text-center text-sm text-[#33221c]/60">
            No active assignments right now. Stay online to receive new delivery requests.
          </p>
        ) : (
          <div className="mb-8 space-y-4">
            {activeList.map((a) => {
              const order = a.orderId;
              const nextAction = order ? NEXT_STATUS[order.status] : null;
              const addr = order?.deliveryAddress;
              const navQuery = addr
                ? encodeURIComponent(`${addr.houseFlat}, ${addr.streetArea}, ${addr.city} ${addr.pincode}`)
                : "";

              return (
                <div key={a._id} className="rounded-3xl border border-[#790d16]/15 bg-white/95 p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-[#790d16]">
                        #{order?.orderNumber} • Earn ₹{a.earningInr}
                      </span>
                      <p className="text-sm font-medium text-[#33221c]">
                        {a.status === "PENDING" ? "New Delivery Request" : order?.status?.replace(/_/g, " ")}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#fff5f3] px-3 py-1 text-[11px] font-medium text-[#790d16]">
                      {a.distanceKm} km
                    </span>
                  </div>

                  <div className="mt-3 grid gap-2 text-xs text-[#33221c]/75 sm:grid-cols-2">
                    <p>
                      <strong className="text-[#33221c]">Pickup:</strong>{" "}
                      {order?.outletId?.area} — {order?.outletId?.addressLine}
                    </p>
                    <p>
                      <strong className="text-[#33221c]">Drop:</strong>{" "}
                      {addr?.houseFlat}, {addr?.streetArea}, {addr?.city}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {a.status === "PENDING" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRespond(a._id, "ACCEPT")}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#15803d] px-5 py-2 text-xs font-medium text-white"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespond(a._id, "REJECT")}
                          className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-5 py-2 text-xs font-medium text-red-700"
                        >
                          <XCircle className="h-4 w-4" /> Reject
                        </button>
                      </>
                    ) : (
                      <>
                        {nextAction && (
                        <div className="flex flex-wrap items-center gap-2">
                          {nextAction.next === "DELIVERED" && (
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              placeholder="4-digit OTP"
                              value={deliveryOtpByOrder[order._id] || ""}
                              onChange={(e) =>
                                setDeliveryOtpByOrder((prev) => ({
                                  ...prev,
                                  [order._id]: e.target.value.replace(/\D/g, "").slice(0, 4),
                                }))
                              }
                              aria-label="Customer Delivery OTP"
                              className="w-28 rounded-full border border-[#790d16]/30 bg-white px-3 py-1.5 text-center text-xs font-semibold tracking-widest text-[#33221c] focus:border-[#790d16] focus:outline-none"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(order._id, nextAction.next)}
                            className="rounded-full bg-[#790d16] px-5 py-2 text-xs font-medium text-white"
                          >
                            {nextAction.label}
                          </button>
                        </div>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            sharingOrderId === order._id ? stopGps() : startGpsSharing(order._id)
                          }
                          className={`inline-flex items-center gap-1 rounded-full px-4 py-2 text-xs font-medium ${
                            sharingOrderId === order._id
                              ? "bg-amber-100 text-amber-800"
                              : "border border-[#15803d]/30 bg-[#f0fdf4] text-[#15803d]"
                          }`}
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          {sharingOrderId === order._id ? "Stop Live GPS" : "Share Live GPS"}
                        </button>
                        {order?.contactPhone && (
                          <a
                            href={`tel:${order.contactPhone}`}
                            className="inline-flex items-center gap-1 rounded-full border border-[#790d16]/20 bg-white px-4 py-2 text-xs text-[#790d16]"
                          >
                            <Phone className="h-3.5 w-3.5" /> Call Customer
                          </a>
                        )}
                        {navQuery && (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${navQuery}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-[#790d16]/20 bg-white px-4 py-2 text-xs text-[#790d16]"
                          >
                            <MapPin className="h-3.5 w-3.5" /> Navigate
                          </a>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* History */}
        <h2 className="mb-3 text-lg font-semibold text-[#33221c]">Delivery History</h2>
        {historyList.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#790d16]/20 bg-white/80 p-6 text-center text-xs text-[#33221c]/60">
            Completed & past assignments will appear here.
          </p>
        ) : (
          <div className="space-y-2">
            {historyList.map((a) => (
              <div key={a._id} className="flex items-center justify-between rounded-2xl border border-[#790d16]/10 bg-white/90 px-4 py-3 text-xs">
                <span>
                  <strong>#{a.orderId?.orderNumber || "Order"}</strong> • {a.status}
                </span>
                <span className="font-semibold text-[#15803d]">₹{a.earningInr}</span>
              </div>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default DeliveryDashboard;
