import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, ShoppingCart, X } from "lucide-react";
import api from "../services/api";
import { useAuth } from "./AuthContext";
import { useLocationContext } from "./LocationContext";
import FoodVisual from "../components/home/FoodVisual";

const CartContext = createContext(null);
const GUEST_CART_KEY = "rg_cart_v1";

const loadGuestItems = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_CART_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveGuestItems = (items) => {
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event("rg-cart-change"));
  } catch {
    // ignore storage errors
  }
};

const computeGuestPricing = (items, estimate = null) => {
  const subtotal = items.reduce(
    (sum, i) => sum + (Number(i.unitPrice) || 0) * (Number(i.quantity) || 1),
    0
  );
  const packagingFee = 0; // Packaging Fee: ₹0
  const taxAmount = 0; // Tax: ₹0
  const freeThreshold = estimate?.delivery?.freeDeliveryThreshold ?? 499;
  const isFreeDelivery = subtotal >= freeThreshold;
  const deliveryFee =
    subtotal <= 0
      ? 0
      : estimate?.delivery
      ? estimate.delivery.deliveryFee
      : isFreeDelivery
      ? 0
      : 19;
  const grandTotal = Math.round((subtotal + packagingFee + deliveryFee + taxAmount) * 100) / 100;
  return {
    subtotal,
    packagingFee,
    deliveryFee,
    deliveryDistanceKm: estimate?.outlet?.distanceKm ?? null,
    deliveryDistanceSource: estimate?.outlet?.distanceSource ?? "LOCATION_REQUIRED",
    deliverySlabLabel: estimate?.delivery?.slabLabel ?? "Select location for exact road fee",
    deliveryRequiresApproval: Boolean(estimate?.delivery?.requiresAdminApproval),
    deliveryUnavailableReason: estimate?.delivery?.unavailableReason || null,
    maxAutoDeliveryKm: estimate?.delivery?.maxAutoDeliveryKm ?? 10,
    taxAmount,
    discountAmount: 0,
    grandTotal,
    freeDeliveryThreshold: freeThreshold,
    amountForFreeDelivery: Math.max(0, freeThreshold - subtotal),
    isFreeDelivery,
    isEstimate: Boolean(!estimate || estimate?.outlet?.isEstimate),
    usingCustomOutletPricing: Boolean(estimate?.outlet?.usingCustomOutletPricing),
  };
};

const itemSignature = (i) =>
  `${i.productId}__${i.variantLabel || ""}__${(i.specialInstructions || "").trim()}__${(
    i.addOns || []
  )
    .map((a) => a.name)
    .sort()
    .join(",")}`;

export const CartProvider = ({ children }) => {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const { place, location } = useLocationContext();

  const [cart, setCart] = useState({
    items: loadGuestItems(),
    unavailableItems: [],
    pricing: computeGuestPricing(loadGuestItems()),
    couponCode: null,
    coupon: null,
    availableCoupons: [],
    routedOutlet: null,
  });
  const [loading, setLoading] = useState(false);
  const [addedPopup, setAddedPopup] = useState(null);

  const lat = place?.latitude ?? location?.latitude;
  const lng = place?.longitude ?? location?.longitude;

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) {
      const items = loadGuestItems();
      const subtotal = items.reduce(
        (sum, i) => sum + (Number(i.unitPrice) || 0) * (Number(i.quantity) || 1),
        0
      );
      let estimate = null;
      if (subtotal > 0 && Number.isFinite(lat) && Number.isFinite(lng)) {
        try {
          const { data } = await api.get("/api/delivery-pricing/estimate", {
            params: { lat, lng, subtotal },
          });
          estimate = data;
        } catch {
          estimate = null;
        }
      }
      setCart((prev) => ({
        ...prev,
        items,
        pricing: computeGuestPricing(items, estimate),
        routedOutlet: estimate?.outlet || prev.routedOutlet,
      }));
      return;
    }

    setLoading(true);
    try {
      const params =
        Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined;
      const { data } = await api.get("/api/cart", { params });
      if (data?.cart) {
        setCart(data.cart);
        window.dispatchEvent(new Event("rg-cart-change"));
      }
    } catch {
      // keep previous cart state
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, lat, lng]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      refreshCart();
      return;
    }

    const guestItems = loadGuestItems();
    if (guestItems.length > 0) {
      api
        .post("/api/cart/merge", { items: guestItems, lat, lng })
        .then(({ data }) => {
          localStorage.removeItem(GUEST_CART_KEY);
          if (data?.cart) setCart(data.cart);
          window.dispatchEvent(new Event("rg-cart-change"));
        })
        .catch(() => refreshCart());
    } else {
      refreshCart();
    }
  }, [isAuthenticated, user?.id, refreshCart, lat, lng]);

  const addItem = async (entry, { showPopup = true } = {}) => {
    const qtyToAdd = Math.max(1, Number(entry.quantity) || 1);

    if (!isAuthenticated) {
      const items = loadGuestItems();
      const sig = itemSignature(entry);
      const idx = items.findIndex((i) => itemSignature(i) === sig);
      if (idx >= 0) {
        items[idx] = { ...items[idx], quantity: Math.min(20, items[idx].quantity + qtyToAdd) };
      } else {
        items.push({
          ...entry,
          quantity: qtyToAdd,
          _id: `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        });
      }
      saveGuestItems(items);
      setCart((prev) => ({ ...prev, items, pricing: computeGuestPricing(items) }));
    } else {
      const { data } = await api.post("/api/cart/items", entry, {
        params: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined,
      });
      if (data?.cart) {
        setCart(data.cart);
        window.dispatchEvent(new Event("rg-cart-change"));
      }
    }

    if (showPopup) {
      setAddedPopup({
        name: entry.name,
        slug: entry.slug,
        image: entry.image,
        quantity: qtyToAdd,
        unitPrice: entry.unitPrice,
      });
    }
  };

  const updateQty = async (itemId, quantity) => {
    if (!isAuthenticated) {
      let items = loadGuestItems();
      if (quantity <= 0) {
        items = items.filter((i) => i._id !== itemId);
      } else {
        items = items.map((i) => (i._id === itemId ? { ...i, quantity } : i));
      }
      saveGuestItems(items);
      setCart((prev) => ({ ...prev, items, pricing: computeGuestPricing(items) }));
      return;
    }

    const { data } = await api.patch(`/api/cart/items/${itemId}`, { quantity });
    if (data?.cart) setCart(data.cart);
  };

  const removeItem = async (itemId) => {
    if (!isAuthenticated) {
      const items = loadGuestItems().filter((i) => i._id !== itemId);
      saveGuestItems(items);
      setCart((prev) => ({ ...prev, items, pricing: computeGuestPricing(items) }));
      return;
    }

    const { data } = await api.delete(`/api/cart/items/${itemId}`);
    if (data?.cart) setCart(data.cart);
  };

  const applyCoupon = async (code) => {
    const { data } = await api.post("/api/cart/coupon", { code, lat, lng });
    if (data?.cart) setCart(data.cart);
    return data?.message;
  };

  const removeCoupon = async () => {
    const { data } = await api.delete("/api/cart/coupon");
    if (data?.cart) setCart(data.cart);
  };

  const clearCartLocal = () => {
    localStorage.removeItem(GUEST_CART_KEY);
    setCart({
      items: [],
      unavailableItems: [],
      pricing: computeGuestPricing([]),
      couponCode: null,
      coupon: null,
      availableCoupons: cart.availableCoupons || [],
      routedOutlet: cart.routedOutlet || null,
    });
    window.dispatchEvent(new Event("rg-cart-change"));
  };

  const itemCount = (cart.items || []).reduce((sum, i) => sum + (Number(i.quantity) || 1), 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        itemCount,
        refreshCart,
        addItem,
        updateQty,
        removeItem,
        applyCoupon,
        removeCoupon,
        clearCartLocal,
      }}
    >
      {children}

      {/* Beautiful Add-to-Cart Confirmation Popup */}
      {addedPopup && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setAddedPopup(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-[#f8c28b]/60 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803d]">
                <CheckCircle2 className="h-4 w-4" /> Added to Your Cart
              </span>
              <button
                type="button"
                onClick={() => setAddedPopup(null)}
                className="rounded-full p-1 text-[#33221c]/50 hover:bg-[#fff5f3]"
                aria-label="Close popup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-3.5 rounded-2xl bg-[#fffaf5] p-3">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                <FoodVisual
                  src={addedPopup.image}
                  alt={addedPopup.name}
                  slug={addedPopup.slug}
                  compact
                />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#33221c]">
                  {addedPopup.name}
                </p>
                <p className="text-xs text-[#790d16]">
                  Qty: {addedPopup.quantity} • ₹{addedPopup.unitPrice}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAddedPopup(null)}
                className="rounded-full border border-[#790d16]/25 bg-white py-2.5 text-xs font-medium text-[#790d16] transition hover:bg-[#fff5f3]"
              >
                Continue Shopping
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddedPopup(null);
                  navigate("/cart");
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#790d16] to-[#5a0a11] py-2.5 text-xs font-medium text-white shadow-md transition hover:brightness-110"
              >
                <ShoppingCart className="h-3.5 w-3.5" /> View Cart
              </button>
            </div>
          </div>
        </div>
      )}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used inside CartProvider");
  }
  return ctx;
};
