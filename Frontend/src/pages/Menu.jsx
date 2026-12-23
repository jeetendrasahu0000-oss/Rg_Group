import React, { useState, useEffect, useCallback } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Search,
  X,
  Star,
  Clock,
  Flame,
  SlidersHorizontal,
  MapPin,
  History,
  Sparkles,
  Heart,
  Plus,
} from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import PureVegBadge from "../components/home/PureVegBadge";
import FoodVisual from "../components/home/FoodVisual";
import { useLocationContext } from "../context/LocationContext";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import { fetchCategories, fetchProducts } from "../services/catalogService";

const HISTORY_KEY = "rg_search_history_v1";

const loadHistory = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY));
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
};

const saveHistory = (term) => {
  const clean = String(term || "").trim();
  if (!clean) return loadHistory();
  const next = [clean, ...loadHistory().filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
};

const Menu = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { place, location } = useLocationContext();
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [popularSearches, setPopularSearches] = useState([]);
  const [routedOutlet, setRoutedOutlet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchHistory, setSearchHistory] = useState(loadHistory);

  // Filter state synced with URL params
  const [query, setQuery] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "all");
  const [sort, setSort] = useState(searchParams.get("sort") || "popularity");
  const [spiceLevel, setSpiceLevel] = useState("all");
  const [maxPrice, setMaxPrice] = useState("");
  const [onlyBestseller, setOnlyBestseller] = useState(false);
  const [onlyNew, setOnlyNew] = useState(false);
  const [onlyDiscount, setOnlyDiscount] = useState(false);

  const userLat = place?.latitude ?? location?.latitude;
  const userLng = place?.longitude ?? location?.longitude;

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = { sort };
      if (query.trim()) params.q = query.trim();
      if (category && category !== "all") params.category = category;
      if (spiceLevel !== "all") params.spiceLevel = spiceLevel;
      if (maxPrice) params.maxPrice = maxPrice;
      if (onlyBestseller) params.bestseller = "true";
      if (onlyNew) params.newArrival = "true";
      if (onlyDiscount) params.discounted = "true";
      if (Number.isFinite(userLat) && Number.isFinite(userLng)) {
        params.lat = userLat;
        params.lng = userLng;
      }

      const data = await fetchProducts(params);
      setProducts(data?.products || []);
      setRoutedOutlet(data?.routedOutlet || null);
      if (data?.popularSearches?.length) {
        setPopularSearches(data.popularSearches);
      }
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [query, category, sort, spiceLevel, maxPrice, onlyBestseller, onlyNew, onlyDiscount, userLat, userLng]);

  useEffect(() => {
    const t = setTimeout(loadProducts, 180);
    return () => clearTimeout(t);
  }, [loadProducts]);

  const applySearchTerm = (term) => {
    setQuery(term);
    setSearchHistory(saveHistory(term));
    const next = new URLSearchParams(searchParams);
    if (term.trim()) next.set("search", term.trim());
    else next.delete("search");
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setQuery("");
    setCategory("all");
    setSort("popularity");
    setSpiceLevel("all");
    setMaxPrice("");
    setOnlyBestseller(false);
    setOnlyNew(false);
    setOnlyDiscount(false);
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-7xl px-4 pt-32 pb-24 sm:px-6 lg:px-8">
        {/* Heading */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#15803d]/25 bg-white/85 px-3 py-1 text-[11px] font-medium text-[#15803d]">
              <PureVegBadge size="sm" /> 100% Pure Vegetarian Menu
            </span>
            <h1 className="mt-2.5 text-3xl font-semibold tracking-tight text-[#33221c] sm:text-4xl">
              Discover Our <span className="text-[#790d16]">Royal Kitchen</span>
            </h1>
          </div>

          {routedOutlet && (
            <div className="inline-flex items-center gap-2 rounded-full border border-[#790d16]/15 bg-white/90 px-3.5 py-1.5 text-xs text-[#790d16] shadow-xs">
              <MapPin className="h-3.5 w-3.5" />
              <span>
                Auto-routed to <strong>{routedOutlet.area}</strong>
                {typeof routedOutlet.distanceKm === "number"
                  ? ` (${routedOutlet.distanceKm} km)`
                  : ""}
              </span>
            </div>
          )}
        </div>

        {/* Search & Sort Bar */}
        <div className="mb-5 grid gap-3 lg:grid-cols-12">
          <div className="flex items-center gap-2 rounded-2xl border border-[#790d16]/15 bg-white/95 px-4 py-2.5 shadow-sm lg:col-span-8">
            <Search className="h-5 w-5 shrink-0 text-[#790d16]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applySearchTerm(query);
              }}
              placeholder="Search by dish, category or ingredient (e.g., saffron, paneer, ghee)..."
              className="w-full bg-transparent text-sm text-[#33221c] placeholder:text-[#33221c]/45 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => applySearchTerm("")}
                className="rounded-full p-1 text-[#33221c]/45 hover:bg-[#790d16]/10 hover:text-[#790d16]"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-2xl border border-[#790d16]/15 bg-white/95 px-4 py-2.5 shadow-sm lg:col-span-4">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#790d16]" />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort dishes"
              className="w-full bg-transparent text-sm text-[#33221c] focus:outline-none"
            >
              <option value="popularity">Sort: Popularity</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Best Rated</option>
              <option value="newest">New Arrivals</option>
              <option value="bestseller">Bestsellers First</option>
              <option value="discount">Highest Discount</option>
            </select>
          </div>
        </div>

        {/* Popular Searches & History */}
        {(popularSearches.length > 0 || searchHistory.length > 0) && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            {searchHistory.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#33221c]/55">
                <History className="h-3 w-3" /> Recent:
              </span>
            )}
            {searchHistory.map((term) => (
              <button
                key={`hist-${term}`}
                type="button"
                onClick={() => applySearchTerm(term)}
                className="rounded-full border border-[#790d16]/15 bg-white/80 px-3 py-1 text-[11px] text-[#33221c]/75 hover:border-[#790d16] hover:text-[#790d16]"
              >
                {term}
              </button>
            ))}

            <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#790d16]/75">
              <Sparkles className="h-3 w-3" /> Popular:
            </span>
            {popularSearches.slice(0, 6).map((term) => (
              <button
                key={`pop-${term}`}
                type="button"
                onClick={() => applySearchTerm(term)}
                className="rounded-full bg-[#790d16]/8 px-3 py-1 text-[11px] text-[#790d16] hover:bg-[#790d16] hover:text-white transition"
              >
                {term}
              </button>
            ))}
          </div>
        )}

        {/* Category Chips */}
        <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-medium transition ${
              category === "all"
                ? "bg-[#790d16] text-white shadow-sm"
                : "border border-[#790d16]/15 bg-white/85 text-[#33221c] hover:border-[#790d16]/40"
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat._id}
              type="button"
              onClick={() => setCategory(cat.slug)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-medium transition ${
                category === cat.slug
                  ? "bg-[#790d16] text-white shadow-sm"
                  : "border border-[#790d16]/15 bg-white/85 text-[#33221c] hover:border-[#790d16]/40"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Quick Filter Chips */}
        <div className="mb-7 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyBestseller((v) => !v)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              onlyBestseller
                ? "bg-[#b45309] text-white"
                : "border border-[#790d16]/15 bg-white/80 text-[#33221c]/80"
            }`}
          >
            Bestseller
          </button>
          <button
            type="button"
            onClick={() => setOnlyNew((v) => !v)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              onlyNew
                ? "bg-[#15803d] text-white"
                : "border border-[#790d16]/15 bg-white/80 text-[#33221c]/80"
            }`}
          >
            New Arrivals
          </button>
          <button
            type="button"
            onClick={() => setOnlyDiscount((v) => !v)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              onlyDiscount
                ? "bg-[#790d16] text-white"
                : "border border-[#790d16]/15 bg-white/80 text-[#33221c]/80"
            }`}
          >
            Special Discounts
          </button>

          <select
            value={spiceLevel}
            onChange={(e) => setSpiceLevel(e.target.value)}
            className="rounded-full border border-[#790d16]/15 bg-white/85 px-3.5 py-1.5 text-xs text-[#33221c] focus:outline-none"
          >
            <option value="all">Any Spice</option>
            <option value="Mild">Mild</option>
            <option value="Medium">Medium</option>
            <option value="Spicy">Spicy</option>
            <option value="Royal Hot">Royal Hot</option>
          </select>

          <select
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="rounded-full border border-[#790d16]/15 bg-white/85 px-3.5 py-1.5 text-xs text-[#33221c] focus:outline-none"
          >
            <option value="">Any Price</option>
            <option value="150">Under ₹150</option>
            <option value="250">Under ₹250</option>
            <option value="400">Under ₹400</option>
          </select>

          {(query || category !== "all" || onlyBestseller || onlyNew || onlyDiscount || spiceLevel !== "all" || maxPrice) && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto text-xs font-medium text-[#790d16] hover:underline"
            >
              Reset all filters
            </button>
          )}
        </div>

        {/* Results Grid */}
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="animate-pulse rounded-2xl bg-white/80 p-2.5 shadow-sm sm:rounded-3xl sm:p-3">
                <div className="aspect-[4/3] w-full rounded-xl bg-[#790d16]/10 sm:rounded-2xl" />
                <div className="mt-3 h-4 w-3/4 rounded bg-[#790d16]/10" />
                <div className="mt-2 h-3 w-1/2 rounded bg-[#790d16]/10" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#790d16]/25 bg-white/90 p-10 text-center">
            <h2 className="text-xl font-semibold text-[#33221c]">
              No matching pure veg dishes found
            </h2>
            <p className="mt-1.5 text-sm text-[#33221c]/65">
              Try one of these popular royal searches or reset your filters.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {popularSearches.slice(0, 5).map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => applySearchTerm(term)}
                  className="rounded-full bg-[#fff5f3] px-4 py-1.5 text-xs font-medium text-[#790d16] hover:bg-[#790d16] hover:text-white transition"
                >
                  {term}
                </button>
              ))}
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-full bg-[#790d16] px-4 py-1.5 text-xs font-medium text-white"
              >
                Show All Dishes
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((item, idx) => {
              const displayPrice = item.effectivePrice ?? item.discountPrice ?? item.price;
              const hasDiscount = displayPrice < item.price;
              const discountPct = hasDiscount
                ? Math.round(((item.price - displayPrice) / item.price) * 100)
                : 0;
              const outOfStock = item.stockStatus === "OUT_OF_STOCK";
              const wished = isWishlisted(item._id);

              return (
                <motion.article
                  key={item._id}
                  role="link"
                  tabIndex={0}
                  onClick={() => navigate(`/product/${item.slug}`)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      navigate(`/product/${item.slug}`);
                    }
                  }}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(idx * 0.025, 0.2) }}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#790d16]/10 bg-white/92 shadow-sm transition hover:-translate-y-1 hover:shadow-lg sm:rounded-3xl"
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <FoodVisual
                      src={item.images?.[0]}
                      alt={item.name}
                      slug={item.slug}
                      className="transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 shadow-xs sm:left-3 sm:top-3 sm:px-2.5 sm:py-1">
                      <PureVegBadge size="sm" />
                      <span className="hidden text-[10px] font-medium text-[#15803d] sm:inline">Pure Veg</span>
                    </div>
                    <div className="absolute right-2 top-2 flex flex-col items-end gap-1 sm:right-3 sm:top-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleWishlist(item);
                        }}
                        aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#790d16] shadow-xs transition hover:scale-105 sm:h-8 sm:w-8"
                      >
                        <Heart
                          className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                            wished ? "fill-[#790d16] text-[#790d16]" : ""
                          }`}
                        />
                      </button>
                      {discountPct > 0 && (
                        <span className="rounded-full bg-[#790d16] px-2 py-0.5 text-[9px] font-medium text-[#f8c28b] sm:px-2.5 sm:text-[10px]">
                          {discountPct}% OFF
                        </span>
                      )}
                      {item.isNewArrival && (
                        <span className="rounded-full bg-[#15803d] px-2 py-0.5 text-[9px] font-medium text-white sm:px-2.5 sm:text-[10px]">
                          NEW
                        </span>
                      )}
                    </div>
                    <div className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white backdrop-blur-sm sm:bottom-3 sm:left-3 sm:px-2.5 sm:py-1 sm:text-[11px]">
                      <Star className="h-2.5 w-2.5 fill-[#f59e0b] text-[#f59e0b] sm:h-3 sm:w-3" />
                      {Number(item.rating || 4.7).toFixed(1)}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-2.5 sm:p-4">
                    <p className="text-[9px] font-medium tracking-widest uppercase text-[#790d16]/65 sm:text-[10px]">
                      {item.categoryId?.name || "Pure Veg"}
                    </p>
                    <h2 className="mt-0.5 line-clamp-1 text-xs font-semibold text-[#33221c] group-hover:text-[#790d16] sm:mt-1 sm:text-base">
                      {item.name}
                    </h2>
                    <p className="mt-1 hidden line-clamp-2 flex-1 text-xs text-[#33221c]/65 sm:block">
                      {item.description}
                    </p>

                    <div className="mt-1.5 flex items-center gap-2 text-[10px] text-[#33221c]/60 sm:mt-3 sm:gap-3 sm:text-[11px]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-[#790d16] sm:h-3.5 sm:w-3.5" /> {item.prepTimeMins || 20}m
                      </span>
                      <span className="hidden items-center gap-1 sm:inline-flex">
                        <Flame className="h-3.5 w-3.5 text-[#c2410c]" /> {item.spiceLevel}
                      </span>
                      {outOfStock && (
                        <span className="ml-auto rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-medium text-red-700 sm:px-2 sm:text-[10px]">
                          Sold Out
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-[#790d16]/10 pt-2.5 sm:mt-4 sm:pt-3">
                      <div className="flex flex-wrap items-baseline gap-1">
                        <span className="text-sm font-semibold text-[#790d16] sm:text-lg">₹{displayPrice}</span>
                        {hasDiscount && (
                          <span className="text-[10px] text-[#33221c]/40 line-through sm:text-xs">₹{item.price}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={(e) => {
                          e.stopPropagation();
                          addItem({
                            productId: item._id,
                            slug: item.slug,
                            name: item.name,
                            image: item.images?.[0] || "",
                            unitPrice: displayPrice,
                            quantity: 1,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#790d16] px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-[#5a0a11] disabled:cursor-not-allowed disabled:opacity-50 sm:px-4 sm:text-xs"
                      >
                        <Plus className="h-3 w-3" /> Add
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default Menu;
