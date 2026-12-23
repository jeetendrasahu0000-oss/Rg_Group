import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Tag,
  ArrowRight,
  Truck,
  AlertCircle,
  CheckCircle2,
  MapPin,
} from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import PureVegBadge from "../components/home/PureVegBadge";
import FoodVisual from "../components/home/FoodVisual";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";

const Cart = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { cart, updateQty, removeItem, applyCoupon, removeCoupon } = useCart();

  const [couponInput, setCouponInput] = useState("");
  const [notice, setNotice] = useState({ type: "", text: "" });

  const { items = [], pricing = {}, availableCoupons = [], routedOutlet, coupon } = cart;
  const freeThreshold = pricing.freeDeliveryThreshold || 499;
  const freePct = Math.min(100, Math.round(((pricing.subtotal || 0) / freeThreshold) * 100));

  const handleApplyCoupon = async (codeToUse) => {
    const code = (codeToUse || couponInput).trim().toUpperCase();
    if (!code) return;
    if (!isAuthenticated) {
      setNotice({ type: "error", text: "Please log in to apply coupons." });
      return;
    }
    setNotice({ type: "", text: "" });
    try {
      const msg = await applyCoupon(code);
      setCouponInput("");
      setNotice({ type: "success", text: msg || `Coupon ${code} applied!` });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Coupon could not be applied." });
    }
  };

  const handleCheckout = () => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    navigate("/checkout");
  };

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-6xl px-4 pt-32 pb-24 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold text-[#33221c]">
              Your Royal <span className="text-[#790d16]">Cart</span>
            </h1>
            {routedOutlet && (
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#790d16]">
                <MapPin className="h-3.5 w-3.5" />
                Auto-routed to <strong>{routedOutlet.area}</strong>
              </p>
            )}
          </div>
          <Link to="/menu" className="text-sm font-medium text-[#790d16] hover:underline">
            + Add more dishes
          </Link>
        </div>

        {items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#790d16]/25 bg-white/90 p-12 text-center shadow-sm">
            <ShoppingBag className="mx-auto mb-3 h-12 w-12 text-[#790d16]/35" />
            <h2 className="text-xl font-semibold text-[#33221c]">Your cart is empty</h2>
            <p className="mt-1 text-sm text-[#33221c]/65">
              Explore our 100% Pure Vegetarian royal biryanis, dosas & thalis.
            </p>
            <Link
              to="/menu"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#790d16] px-6 py-3 text-sm font-medium text-white shadow-md hover:bg-[#5a0a11]"
            >
              Browse Royal Menu <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Items */}
            <div className="min-w-0 space-y-4 lg:col-span-7">
              {/* Free delivery progress */}
              <div className="rounded-2xl border border-[#15803d]/20 bg-[#f0fdf4] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[#15803d]">
                  <Truck className="h-4 w-4" />
                  {pricing.isFreeDelivery
                    ? "Yay! You unlocked FREE delivery on this order."
                    : `Add ₹${pricing.amountForFreeDelivery} more for FREE delivery!`}
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#15803d]/15">
                  <div
                    className="h-full rounded-full bg-[#15803d] transition-all duration-300"
                    style={{ width: `${freePct}%` }}
                  />
                </div>
              </div>

              {items.map((item) => (
                <div
                  key={item._id}
                  className="flex gap-4 rounded-2xl border border-[#790d16]/10 bg-white/92 p-4 shadow-xs"
                >
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl">
                    <FoodVisual src={item.image} alt={item.name} slug={item.slug} compact />
                  </div>

                  <div className="flex flex-1 flex-col justify-between min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <PureVegBadge size="sm" />
                          <h3 className="truncate text-sm font-semibold text-[#33221c]">
                            {item.name}
                          </h3>
                        </div>
                        {item.variantLabel && (
                          <p className="text-[11px] text-[#33221c]/60">Portion: {item.variantLabel}</p>
                        )}
                        {item.addOns?.length > 0 && (
                          <p className="text-[11px] text-[#33221c]/60">
                            Add-ons: {item.addOns.map((a) => a.name).join(", ")}
                          </p>
                        )}
                        {item.specialInstructions && (
                          <p className="text-[11px] italic text-[#790d16]/75">
                            &ldquo;{item.specialInstructions}&rdquo;
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item._id)}
                        className="rounded-lg p-1.5 text-[#33221c]/40 hover:bg-red-50 hover:text-red-600"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center gap-2 rounded-full border border-[#790d16]/20 bg-[#fff5f3] px-2 py-1">
                        <button
                          type="button"
                          onClick={() => updateQty(item._id, item.quantity - 1)}
                          className="rounded-full p-1 text-[#790d16] hover:bg-white"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-5 text-center text-xs font-semibold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(item._id, item.quantity + 1)}
                          className="rounded-full p-1 text-[#790d16] hover:bg-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="text-base font-semibold text-[#790d16]">
                        ₹{item.lineTotal ?? item.unitPrice * item.quantity}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Summary & Coupons */}
            <div className="min-w-0 space-y-4 lg:col-span-5">
              {/* Coupon Box */}
              <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 shadow-sm">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#33221c]">
                  <Tag className="h-4 w-4 text-[#790d16]" /> Apply Coupon
                </h2>

                {notice.text && (
                  <p
                    className={`mt-2 flex items-center gap-1.5 text-xs ${
                      notice.type === "success" ? "text-[#15803d]" : "text-red-600"
                    }`}
                  >
                    {notice.type === "success" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5" />
                    )}
                    {notice.text}
                  </p>
                )}

                {coupon ? (
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-[#15803d]/30 bg-[#f0fdf4] px-3 py-2 text-xs">
                    <span className="font-semibold text-[#15803d]">
                      {coupon.code} applied (-₹{pricing.discountAmount})
                    </span>
                    <button
                      type="button"
                      onClick={removeCoupon}
                      className="font-medium text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Enter coupon code"
                      className="min-w-0 flex-1 rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs uppercase focus:border-[#790d16] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleApplyCoupon()}
                      className="rounded-xl bg-[#790d16] px-4 py-2 text-xs font-medium text-white hover:bg-[#5a0a11]"
                    >
                      Apply
                    </button>
                  </div>
                )}

                {availableCoupons.length > 0 && !coupon && (
                  <div className="mt-3 space-y-1.5">
                    {availableCoupons.slice(0, 3).map((c) => (
                      <button
                        key={c._id}
                        type="button"
                        onClick={() => handleApplyCoupon(c.code)}
                        className="flex w-full items-center justify-between rounded-xl border border-dashed border-[#790d16]/25 bg-[#fff5f3]/60 px-3 py-2 text-left text-[11px] hover:border-[#790d16]"
                      >
                        <span>
                          <strong className="text-[#790d16]">{c.code}</strong> — {c.title}
                        </span>
                        <span className="text-[#790d16]">Tap to apply</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Bill Breakdown */}
              <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 shadow-sm">
                <h2 className="text-base font-semibold text-[#33221c]">Bill Details</h2>
                <div className="mt-4 space-y-2.5 text-sm text-[#33221c]/80">
                  <div className="flex justify-between">
                    <span>Item Subtotal</span>
                    <span>₹{pricing.subtotal}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Packaging Charges</span>
                    <span className={Number(pricing.packagingFee || 0) === 0 ? "text-[#15803d] font-medium" : ""}>
                      {Number(pricing.packagingFee || 0) === 0 ? "FREE" : `₹${pricing.packagingFee}`}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>
                      Delivery Fee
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
                        : `₹${pricing.deliveryFee}`}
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
                      <span>Coupon Discount</span>
                      <span>-₹{pricing.discountAmount}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#790d16]/12 pt-3 text-base font-semibold text-[#33221c]">
                    <span>To Pay</span>
                    <span className="text-[#790d16]">₹{pricing.grandTotal}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCheckout}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#790d16] to-[#5a0a11] py-3.5 text-sm font-medium text-white shadow-lg transition hover:brightness-110"
                >
                  {isAuthenticated ? "Proceed to Checkout" : "Login to Checkout"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default Cart;
