import React, { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  MapPin,
  Plus,
  CreditCard,
  Banknote,
  Clock,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";

const Checkout = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { cart, clearCartLocal } = useCart();

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [showNewAddr, setShowNewAddr] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: "Home",
    recipientName: user?.name || "",
    phone: user?.mobile || "",
    houseFlat: "",
    streetArea: "",
    landmark: "",
    city: "Raipur",
    state: "Chhattisgarh",
    pincode: "",
    isDefault: true,
  });

  const [quote, setQuote] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("COD");
  const [instructions, setInstructions] = useState("");
  const [contactPhone, setContactPhone] = useState(user?.mobile || "");
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");

  // Stable idempotency key per checkout session to block duplicate orders
  const idempotencyKeyRef = useRef(
    `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  const loadAddresses = useCallback(async () => {
    try {
      const { data } = await api.get("/api/profile/addresses");
      const list = data.addresses || [];
      setAddresses(list);
      if (!selectedAddressId && list.length > 0) {
        const def = list.find((a) => a.isDefault) || list[0];
        setSelectedAddressId(def._id);
      }
      if (list.length === 0) setShowNewAddr(true);
    } catch {
      setAddresses([]);
    }
  }, [selectedAddressId]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  useEffect(() => {
    if (!cart.items?.length) return;
    api
      .post("/api/orders/quote", {
        addressId: selectedAddressId || undefined,
        couponCode: cart.couponCode || undefined,
      })
      .then(({ data }) => setQuote(data.quote))
      .catch(() => setQuote(null));
  }, [selectedAddressId, cart.items?.length, cart.couponCode]);

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const { data } = await api.post("/api/profile/addresses", addrForm);
      setShowNewAddr(false);
      await loadAddresses();
      if (data.address?._id) setSelectedAddressId(data.address._id);
    } catch (err) {
      setError(err.userMessage || "Could not save address.");
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      setError("Please select or add a delivery address.");
      return;
    }
    setPlacing(true);
    setError("");

    try {
      const { data } = await api.post("/api/orders", {
        addressId: selectedAddressId,
        paymentMethod,
        couponCode: cart.couponCode || undefined,
        deliveryInstructions: instructions,
        contactPhone: contactPhone || user?.mobile,
        idempotencyKey: idempotencyKeyRef.current,
      });

      if (paymentMethod === "COD") {
        clearCartLocal();
        navigate(`/order-confirmation/${data.order.orderNumber}`, {
          state: { order: data.order, outlet: data.outlet },
        });
        return;
      }

      // Razorpay Test Mode checkout
      if (data.razorpay && window.Razorpay) {
        const options = {
          key: data.razorpay.keyId,
          amount: data.razorpay.amount,
          currency: data.razorpay.currency,
          name: "RG Biryani King",
          description: `Order #${data.order.orderNumber}`,
          order_id: data.razorpay.orderId,
          prefill: {
            name: user?.name || "",
            contact: contactPhone || user?.mobile || "",
            email: user?.email || "",
          },
          theme: { color: "#790d16" },
          handler: async (response) => {
            try {
              const verifyRes = await api.post("/api/orders/verify-payment", {
                orderId: data.order._id,
                ...response,
              });
              clearCartLocal();
              navigate(`/order-confirmation/${verifyRes.data.order.orderNumber}`, {
                state: { order: verifyRes.data.order, outlet: data.outlet },
              });
            } catch (vErr) {
              setError(vErr.userMessage || "Payment verification failed.");
            }
          },
          modal: {
            ondismiss: () => setError("Payment cancelled. You can retry anytime."),
          },
        };
        const rzp = new window.Razorpay(options);
        rzp.open();
      } else {
        setError("Razorpay checkout script is not loaded. Try Cash on Delivery.");
      }
    } catch (err) {
      setError(err.userMessage || "Could not place order. Please try again.");
    } finally {
      setPlacing(false);
    }
  };

  const pricing = quote?.pricing || cart.pricing || {};
  const routedOutlet = quote?.routedOutlet || cart.routedOutlet;

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-6xl px-4 pt-32 pb-24 sm:px-6 lg:px-8">
        <Link to="/cart" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#790d16] hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Cart
        </Link>

        <h1 className="mb-6 text-3xl font-semibold text-[#33221c]">
          Secure <span className="text-[#790d16]">Checkout</span>
        </h1>

        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column */}
          <div className="space-y-5 lg:col-span-7">
            {/* Address Selection */}
            <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-semibold text-[#33221c]">
                  <MapPin className="h-4 w-4 text-[#790d16]" /> Delivery Address
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewAddr((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#fff5f3] px-3 py-1.5 text-xs font-medium text-[#790d16]"
                >
                  <Plus className="h-3.5 w-3.5" /> New Address
                </button>
              </div>

              {addresses.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {addresses.map((addr) => (
                    <label
                      key={addr._id}
                      className={`cursor-pointer rounded-2xl border p-3.5 text-xs transition ${
                        selectedAddressId === addr._id
                          ? "border-[#790d16] bg-[#fff5f3] ring-2 ring-[#790d16]/15"
                          : "border-[#790d16]/12 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#790d16]">{addr.label}</span>
                        <input
                          type="radio"
                          name="address"
                          checked={selectedAddressId === addr._id}
                          onChange={() => setSelectedAddressId(addr._id)}
                          className="accent-[#790d16]"
                        />
                      </div>
                      <p className="mt-1 font-medium text-[#33221c]">
                        {addr.houseFlat}, {addr.streetArea}
                      </p>
                      <p className="text-[#33221c]/65">
                        {addr.city} - {addr.pincode}
                      </p>
                    </label>
                  ))}
                </div>
              )}

              {showNewAddr && (
                <form onSubmit={handleSaveAddress} className="mt-4 grid gap-3 rounded-2xl border border-[#790d16]/15 bg-[#fffdf8] p-4 sm:grid-cols-2">
                  <select
                    value={addrForm.label}
                    onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                    className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-xs"
                  >
                    <option value="Home">Home</option>
                    <option value="Work">Work</option>
                    <option value="Other">Other</option>
                  </select>
                  <input required placeholder="Full Name" value={addrForm.recipientName} onChange={(e) => setAddrForm({ ...addrForm, recipientName: e.target.value })} className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-xs" />
                  <input required placeholder="10-digit Mobile" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-xs" />
                  <input required placeholder="House / Flat No." value={addrForm.houseFlat} onChange={(e) => setAddrForm({ ...addrForm, houseFlat: e.target.value })} className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-xs" />
                  <input required placeholder="Street / Area / Colony" value={addrForm.streetArea} onChange={(e) => setAddrForm({ ...addrForm, streetArea: e.target.value })} className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-xs" />
                  <input placeholder="Landmark" value={addrForm.landmark} onChange={(e) => setAddrForm({ ...addrForm, landmark: e.target.value })} className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-xs" />
                  <input required placeholder="City" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-xs" />
                  <input required placeholder="PIN Code" value={addrForm.pincode} onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })} className="rounded-xl border border-[#790d16]/15 bg-white px-3 py-2 text-xs" />
                  <button type="submit" className="sm:col-span-2 rounded-xl bg-[#790d16] py-2 text-xs font-medium text-white">
                    Save & Use This Address
                  </button>
                </form>
              )}
            </div>

            {/* Delivery Details */}
            <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#790d16]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Clock className="h-4 w-4" />
                  Est. Delivery: ~{routedOutlet?.etaMins || 28} mins
                </span>
                {routedOutlet && <span>Kitchen: {routedOutlet.area}</span>}
              </div>

              <input
                placeholder="Contact mobile number"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffdf8] px-3.5 py-2.5 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Delivery instructions (e.g., Ring the bell, leave at gate)..."
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffdf8] px-3.5 py-2.5 text-sm"
              />
            </div>

            {/* Payment Method */}
            <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 shadow-sm">
              <h2 className="mb-3 text-base font-semibold text-[#33221c]">Payment Method</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 ${paymentMethod === "COD" ? "border-[#790d16] bg-[#fff5f3]" : "border-[#790d16]/12"}`}>
                  <input type="radio" name="pay" checked={paymentMethod === "COD"} onChange={() => setPaymentMethod("COD")} className="accent-[#790d16]" />
                  <Banknote className="h-5 w-5 text-[#15803d]" />
                  <div className="text-xs">
                    <p className="font-semibold text-[#33221c]">Cash on Delivery</p>
                    <p className="text-[#33221c]/60">Pay at your doorstep</p>
                  </div>
                </label>
                <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 ${paymentMethod === "RAZORPAY" ? "border-[#790d16] bg-[#fff5f3]" : "border-[#790d16]/12"}`}>
                  <input type="radio" name="pay" checked={paymentMethod === "RAZORPAY"} onChange={() => setPaymentMethod("RAZORPAY")} className="accent-[#790d16]" />
                  <CreditCard className="h-5 w-5 text-[#790d16]" />
                  <div className="text-xs">
                    <p className="font-semibold text-[#33221c]">UPI / Cards / NetBanking</p>
                    <p className="text-[#33221c]/60">
                      {quote?.razorpayAvailable ? "Razorpay Test Mode" : "Requires Razorpay keys"}
                    </p>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-5">
            <div className="sticky top-28 rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 shadow-md">
              <h2 className="text-base font-semibold text-[#33221c]">
                Order Summary ({cart.items?.length || 0})
              </h2>

              <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1 text-xs">
                {(cart.items || []).map((i) => (
                  <div key={i._id} className="flex justify-between gap-2 border-b border-[#790d16]/8 pb-2">
                    <span className="truncate">
                      {i.quantity}× {i.name}
                    </span>
                    <span className="font-medium text-[#790d16]">₹{i.lineTotal ?? i.unitPrice * i.quantity}</span>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-2 text-sm text-[#33221c]/80">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>₹{pricing.subtotal || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span>Packaging</span>
                  <span className={Number(pricing.packagingFee || 0) === 0 ? "text-[#15803d] font-medium" : ""}>
                    {Number(pricing.packagingFee || 0) === 0 ? "FREE" : `₹${pricing.packagingFee}`}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>
                    Delivery
                    {pricing.deliveryDistanceKm != null
                      ? ` (${pricing.deliveryDistanceKm} km)`
                      : ""}
                  </span>
                  <span
                    className={
                      pricing.deliveryRequiresApproval
                        ? "text-amber-700 font-semibold text-xs"
                        : pricing.isFreeDelivery
                        ? "text-[#15803d] font-medium"
                        : ""
                    }
                  >
                    {pricing.deliveryRequiresApproval
                      ? "Approval Needed"
                      : pricing.isFreeDelivery
                      ? "FREE"
                      : `₹${pricing.deliveryFee || 0}`}
                  </span>
                </div>
                {pricing.deliveryRequiresApproval && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                    {pricing.deliveryUnavailableReason ||
                      `Delivery above ${pricing.maxAutoDeliveryKm || 10} km requires admin approval.`}
                  </p>
                )}
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span className={Number(pricing.taxAmount || 0) === 0 ? "text-[#15803d] font-medium" : ""}>
                    {Number(pricing.taxAmount || 0) === 0 ? "₹0" : `₹${pricing.taxAmount}`}
                  </span>
                </div>
                {pricing.discountAmount > 0 && (
                  <div className="flex justify-between text-[#15803d] font-medium">
                    <span>Discount</span>
                    <span>-₹{pricing.discountAmount}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#790d16]/12 pt-3 text-base font-semibold text-[#33221c]">
                  <span>Total Payable</span>
                  <span className="text-[#790d16]">₹{pricing.grandTotal || 0}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={placing || !cart.items?.length || Boolean(pricing.deliveryRequiresApproval)}
                onClick={handlePlaceOrder}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#790d16] to-[#5a0a11] py-3.5 text-sm font-medium text-white shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                {pricing.deliveryRequiresApproval
                  ? "Admin Approval Required (>10 KM)"
                  : placing
                  ? "Placing Order..."
                  : `Place Order • ₹${pricing.grandTotal || 0}`}
              </button>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Checkout;
