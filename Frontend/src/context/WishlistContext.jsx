import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import api from "../services/api";
import { useAuth } from "./AuthContext";

const WishlistContext = createContext(null);
const GUEST_WISHLIST_KEY = "rg_wishlist_v1";

const loadGuest = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_WISHLIST_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const WishlistProvider = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [items, setItems] = useState(loadGuest);

  const refreshWishlist = useCallback(async () => {
    if (!isAuthenticated) {
      setItems(loadGuest());
      return;
    }
    try {
      const { data } = await api.get("/api/profile/wishlist");
      setItems(data.items || []);
    } catch {
      // keep existing
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshWishlist();
  }, [refreshWishlist]);

  const toggleWishlist = async (product) => {
    const id = String(product._id || product.productId || product);
    const exists = items.some((i) => String(i._id || i.productId || i) === id);

    if (!isAuthenticated) {
      const next = exists
        ? items.filter((i) => String(i._id || i) !== id)
        : [...items, { _id: id, name: product.name, slug: product.slug, price: product.price, discountPrice: product.discountPrice, images: product.images }];
      setItems(next);
      try {
        localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      window.dispatchEvent(new Event("rg-wishlist-change"));
      return !exists;
    }

    if (exists) {
      await api.delete(`/api/profile/wishlist/${id}`);
    } else {
      await api.post("/api/profile/wishlist", { productId: id });
    }
    await refreshWishlist();
    window.dispatchEvent(new Event("rg-wishlist-change"));
    return !exists;
  };

  const isWishlisted = (productId) =>
    items.some((i) => String(i._id || i.productId || i) === String(productId));

  return (
    <WishlistContext.Provider
      value={{
        items,
        wishlistCount: items.length,
        refreshWishlist,
        toggleWishlist,
        isWishlisted,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
};

export const useWishlist = () => {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be used inside WishlistProvider");
  return ctx;
};
