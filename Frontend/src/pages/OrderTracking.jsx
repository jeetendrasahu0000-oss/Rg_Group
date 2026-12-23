import React, { useEffect, useState, useCallback, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Bike,
  Volume2,
  VolumeX,
  Navigation,
  Bell,
  Radio,
} from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";
import { getSocket } from "../services/socket";

const TIMELINE_STEPS = [
  { key: "ORDER_PLACED", label: "Order Placed" },
  { key: "ORDER_ACCEPTED", label: "Order Confirmed" },
  { key: "PREPARING_FOOD", label: "Preparing Food" },
  { key: "FOOD_READY", label: "Ready for Pickup" },
  { key: "RIDER_ASSIGNED", label: "Delivery Partner Assigned" },
  { key: "RIDER_PICKED_UP", label: "Picked Up" },
  { key: "ON_THE_WAY", label: "On the Way" },
  { key: "NEAR_YOUR_LOCATION", label: "Arriving Soon" },
  { key: "DELIVERED", label: "Delivered" },
];

const playAlertTone = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch {
    // autoplay blocked gracefully
  }
};

const OrderTracking = () => {
  const { id } = useParams();
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [socketConnected, setSocketConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [sfxShipment, setSfxShipment] = useState(null);
  const mutedRef = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const loadTracking = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/delivery/orders/${id}/tracking`);
      setTracking(data.tracking);
      setError("");
      api
        .get(`/api/shadowfax/shipments/${id}/track`)
        .then((r) => setSfxShipment(r.data?.shipment || null))
        .catch(() => {});
    } catch (err) {
      setError(err.userMessage || "Could not load order tracking.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTracking();
  }, [loadTracking]);

  useEffect(() => {
    if (!tracking?.orderId) return;
    const socket = getSocket();

    const onConnect = () => {
      setSocketConnected(true);
      socket.emit("order:subscribe", String(tracking.orderId));
    };
    const onDisconnect = () => setSocketConnected(false);

    const onStatus = (payload) => {
      if (String(payload?.orderId) !== String(tracking.orderId)) return;
      if (!mutedRef.current) playAlertTone();
      loadTracking();
    };

    const onLocation = (packet) => {
      if (String(packet?.orderId) !== String(tracking.orderId)) return;
      setTracking((prev) => (prev ? { ...prev, latestLocation: packet } : prev));
    };

    const onNotification = (notif) => {
      if (String(notif?.orderId) !== String(tracking.orderId)) return;
      if (!mutedRef.current) playAlertTone();
      setTracking((prev) =>
        prev
          ? { ...prev, notifications: [notif, ...(prev.notifications || [])].slice(0, 15) }
          : prev
      );
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("order:status", onStatus);
    socket.on("order:rider_location", onLocation);
    socket.on("notification:new", onNotification);

    if (socket.connected) onConnect();
    else socket.connect();

    return () => {
      socket.emit("order:unsubscribe", String(tracking.orderId));
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("order:status", onStatus);
      socket.off("order:rider_location", onLocation);
      socket.off("notification:new", onNotification);
    };
  }, [tracking?.orderId, loadTracking]);

  if (loading) {
    return (
      <div className="min-h-screen">
        <Header />
        <main className="mx-auto max-w-5xl px-4 pt-36 pb-24 text-center text-sm text-[#790d16]">
          Loading live order tracking...
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !tracking) {
    return (
      <div className="min-h-screen">
        <Header />
        <main className="mx-auto max-w-xl px-4 pt-36 pb-24 text-center">
          <p className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
            {error || "Order not found."}
          </p>
          <Link to="/profile" className="mt-4 inline-block text-sm text-[#790d16] underline">
            Back to My Orders
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const normalizedStatus =
    tracking.status === "PAYMENT_CONFIRMED" ? "ORDER_PLACED" : tracking.status;
  const activeStepIdx = TIMELINE_STEPS.findIndex((s) => s.key === normalizedStatus);
  const isTerminalIssue = ["CANCELLED", "REJECTED", "REFUND_INITIATED", "REFUNDED"].includes(
    tracking.status
  );

  const etaMins = tracking.estimatedArrivalAt
    ? Math.max(1, Math.round((new Date(tracking.estimatedArrivalAt).getTime() - Date.now()) / 60000))
    : null;

  const loc = tracking.latestLocation;

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-5xl px-4 pt-32 pb-24 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link to="/profile" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#790d16] hover:underline">
            <ArrowLeft className="h-4 w-4" /> My Orders
          </Link>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium ${
                socketConnected ? "bg-[#15803d]/12 text-[#15803d]" : "bg-amber-100 text-amber-800"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              {socketConnected ? "Live Updates On" : "Reconnecting..."}
            </span>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="inline-flex items-center gap-1 rounded-full border border-[#790d16]/15 bg-white px-3 py-1 text-xs text-[#790d16]"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {muted ? "Muted" : "Sound On"}
            </button>
          </div>
        </div>

        {/* Summary Header */}
        <div className="mb-6 rounded-3xl border border-[#790d16]/12 bg-white/95 p-6 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium tracking-widest uppercase text-[#790d16]/70">
                Order #{tracking.orderNumber}
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-[#33221c]">
                {tracking.status.replace(/_/g, " ")}
              </h1>
            </div>
            {etaMins && tracking.status !== "DELIVERED" && !isTerminalIssue && (
              <div className="rounded-2xl bg-[#fff5f3] px-4 py-2 text-center">
                <p className="text-[10px] uppercase tracking-widest text-[#790d16]/70">Est. Arrival</p>
                <p className="inline-flex items-center gap-1 text-lg font-semibold text-[#790d16]">
                  <Clock className="h-4 w-4" /> ~{etaMins} mins
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Timeline */}
          <section className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-6 shadow-sm lg:col-span-7">
            <h2 className="mb-5 text-base font-semibold text-[#33221c]">Live Order Timeline</h2>

            {isTerminalIssue ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                Current Status: <strong>{tracking.status.replace(/_/g, " ")}</strong>
              </div>
            ) : (
              <ol className="space-y-4">
                {TIMELINE_STEPS.map((step, idx) => {
                  const done = activeStepIdx >= idx;
                  const current = activeStepIdx === idx;
                  return (
                    <li key={step.key} className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                          done
                            ? "border-[#15803d] bg-[#15803d] text-white"
                            : "border-[#790d16]/25 bg-white text-transparent"
                        } ${current ? "ring-4 ring-[#15803d]/20" : ""}`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                      <div>
                        <p className={`text-sm font-medium ${done ? "text-[#33221c]" : "text-[#33221c]/45"}`}>
                          {step.label}
                        </p>
                        {current && (
                          <p className="text-[11px] text-[#15803d]">Current live stage</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {/* Notifications History */}
            {tracking.notifications?.length > 0 && (
              <div className="mt-7 border-t border-[#790d16]/10 pt-5">
                <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-[#33221c]">
                  <Bell className="h-4 w-4 text-[#790d16]" /> Updates
                </h3>
                <div className="space-y-2 text-xs">
                  {tracking.notifications.map((n) => (
                    <div key={n._id} className="rounded-xl bg-[#fffaf5] px-3 py-2">
                      <p className="font-medium text-[#33221c]">{n.body}</p>
                      <p className="text-[10px] text-[#33221c]/50">
                        {new Date(n.createdAt).toLocaleTimeString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right: Live Map, Rider, Outlet & Items */}
          <div className="space-y-5 lg:col-span-5">
            {/* Shadowfax Shipment / AWB Card (Polling mode, no simulated movement) */}
            {sfxShipment && (
              <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 shadow-sm text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-[#790d16]">Shadowfax 360 Tracking</p>
                  <span className="rounded-full bg-[#fff5f3] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#790d16]">
                    {sfxShipment.environment}
                  </span>
                </div>
                {sfxShipment.awbNumber && (
                  <p>AWB: <strong className="font-mono">{sfxShipment.awbNumber}</strong></p>
                )}
                <p>Status: <strong>{sfxShipment.providerStatus || sfxShipment.status}</strong></p>
                {sfxShipment.riderName && (
                  <p>Rider: {sfxShipment.riderName} {sfxShipment.riderPhone ? `• ${sfxShipment.riderPhone}` : ""}</p>
                )}
                {sfxShipment.lastPolledAt && (
                  <p className="text-[10px] text-[#33221c]/55">
                    Last updated: {new Date(sfxShipment.lastPolledAt).toLocaleString()}
                  </p>
                )}
                {sfxShipment.trackingUrl && (
                  <a
                    href={sfxShipment.trackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#15803d] px-3.5 py-1.5 text-[11px] font-medium text-white"
                  >
                    Open Provider Tracking
                  </a>
                )}
              </div>
            )}

            {/* Live GPS Location Card */}
            <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 shadow-sm">
              <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-[#33221c]">
                <Navigation className="h-4 w-4 text-[#790d16]" /> Live Rider Location
              </h2>
              {loc ? (
                <div className="rounded-2xl border border-[#15803d]/20 bg-[#f0fdf4] p-4 text-xs">
                  <p className="font-medium text-[#15803d]">Live GPS signal active</p>
                  <p className="mt-1 text-[#33221c]/75">
                    Lat: {Number(loc.latitude).toFixed(5)} • Lng: {Number(loc.longitude).toFixed(5)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#33221c]/55">
                    Updated: {new Date(loc.recordedAt).toLocaleTimeString()}
                  </p>
                  <a
                    href={`https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#15803d] px-4 py-1.5 text-[11px] font-medium text-white"
                  >
                    <MapPin className="h-3.5 w-3.5" /> Open Live Map
                  </a>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#790d16]/20 bg-[#fffaf5] p-4 text-xs text-[#33221c]/65">
                  Waiting for your assigned delivery partner to share live GPS coordinates. We never show simulated/fake map locations.
                </div>
              )}
            </div>

            {/* Rider Info */}
            {tracking.rider && (
              <div className="flex items-center justify-between rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#790d16]/10 text-[#790d16]">
                    <Bike className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#33221c]">{tracking.rider.name}</p>
                    <p className="text-[11px] text-[#33221c]/60">
                      {tracking.rider.vehicleType} {tracking.rider.vehicleNumber}
                    </p>
                  </div>
                </div>
                {tracking.rider.mobile && (
                  <a
                    href={`tel:${tracking.rider.mobile}`}
                    className="inline-flex items-center gap-1 rounded-full bg-[#15803d] px-3.5 py-2 text-xs font-medium text-white"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                )}
              </div>
            )}

            {/* Outlet & Bill */}
            <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 shadow-sm text-xs space-y-3">
              <div>
                <p className="font-semibold text-[#790d16]">Kitchen Outlet</p>
                <p className="text-[#33221c]">{tracking.outlet?.name || "RG Kitchen"}</p>
                <p className="text-[#33221c]/60">{tracking.outlet?.addressLine}</p>
              </div>
              <div className="border-t border-[#790d16]/10 pt-3 space-y-1">
                {(tracking.items || []).map((i, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>{i.quantity}× {i.name}</span>
                    <span className="font-medium">₹{i.lineTotal}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 font-semibold text-sm text-[#790d16]">
                  <span>Total ({tracking.paymentMethod} • {tracking.paymentStatus})</span>
                  <span>₹{tracking.pricing?.grandTotal}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default OrderTracking;
