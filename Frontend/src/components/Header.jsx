import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Menu,
  X,
  Search,
  ShoppingCart,
  Heart,
  UserRound,
  House,
  LayoutGrid,
  Gift,
  UtensilsCrossed,
  Tag,
  Store,
  Info,
  PhoneCall,
  History,
  Sparkles,
} from "lucide-react";

import logo from "../assets/logo.png";
import LocationPicker from "./LocationPicker";
import PureVegBadge from "./home/PureVegBadge";
import FoodVisual from "./home/FoodVisual";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import { searchCatalogItems } from "../services/catalogService";

const navLinks = [
  { name: "Home", link: "/", icon: House },
  { name: "Menu", link: "/menu", icon: UtensilsCrossed },
  { name: "Offers", link: "/offers", icon: Tag, badge: "HOT" },
  { name: "Franchise", link: "/franchise", icon: Store },
  { name: "About", link: "/about", icon: Info },
  { name: "Contact", link: "/contact", icon: PhoneCall },
];

const HISTORY_KEY = "rg_search_history_v1";
const POPULAR_SEARCHES = ["Paneer Biryani", "Mushroom Biryani", "Ghee Biryani", "Masala Dosa", "Kesar Lassi", "Thali"];

const readHistory = () => {
  try {
    const arr = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(arr) ? arr.slice(0, 5) : [];
  } catch {
    return [];
  }
};

const pushHistory = (term) => {
  const clean = String(term || "").trim();
  if (!clean) return readHistory();
  const next = [clean, ...readHistory().filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
};

const Header = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { itemCount } = useCart();
  const { wishlistCount } = useWishlist();

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState({ products: [], categories: [] });
  const [searching, setSearching] = useState(false);
  const [history, setHistory] = useState(readHistory);
  const [currentUser, setCurrentUser] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const syncUser = () => {
      try {
        const token = localStorage.getItem("rg_token");
        const raw = localStorage.getItem("rg_user");
        setCurrentUser(token && raw ? JSON.parse(raw) : null);
      } catch {
        setCurrentUser(null);
      }
    };
    syncUser();
    window.addEventListener("rg-auth-change", syncUser);
    window.addEventListener("storage", syncUser);
    return () => {
      window.removeEventListener("rg-auth-change", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults({ products: [], categories: [] });
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const data = await searchCatalogItems(trimmed, controller.signal);
        setResults({ products: data?.products || [], categories: data?.categories || [] });
      } catch {
        setResults({ products: [], categories: [] });
      } finally {
        setSearching(false);
      }
    }, 240);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchOpen]);

  const submitSearch = (term) => {
    const clean = String(term ?? query).trim();
    if (!clean) return;
    setHistory(pushHistory(clean));
    setSearchOpen(false);
    setQuery("");
    navigate(`/menu?search=${encodeURIComponent(clean)}`);
  };

  const renderAvatar = (size = "h-8 w-8") =>
    currentUser?.profile_photo || currentUser?.profilePhoto ? (
      <img
        src={currentUser.profile_photo || currentUser.profilePhoto}
        alt={currentUser.name || "Profile"}
        className={`${size} rounded-full object-cover border border-[#f8c28b]`}
      />
    ) : currentUser ? (
      <span className={`${size} flex items-center justify-center rounded-full bg-[#790d16] text-xs font-semibold text-[#f8c28b]`}>
        {(currentUser.name || currentUser.mobile || "U").charAt(0).toUpperCase()}
      </span>
    ) : (
      <UserRound className="h-5 w-5 text-[#790d16]" />
    );

  const isAdminUser = ["admin", "super_admin", "outlet_manager"].includes(currentUser?.role);

  const bottomTabs = [
    { name: "Home", link: "/", icon: House },
    { name: "Menu", link: "/menu", icon: LayoutGrid },
    { name: "Cart", link: "/cart", icon: ShoppingCart, center: true, badge: itemCount },
    { name: "Offers", link: "/offers", icon: Gift },
    { name: currentUser ? "Profile" : "Login", link: currentUser ? "/profile" : "/login", icon: UserRound, isProfile: true },
  ];

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 px-2 pt-2 sm:px-4">
        <div className="mx-auto max-w-7xl rounded-2xl border border-[#790d16]/12 bg-white/88 px-3 py-2 shadow-[0_6px_26px_rgba(51,34,28,0.08)] backdrop-blur-xl sm:px-4">
          <div className="flex items-center justify-between gap-2">
            {/* Brand Logo */}
            <Link to="/" className="flex min-w-0 shrink items-center gap-2">
              <img src={logo} alt="RG Biryani King" className="h-9 w-9 shrink-0 rounded-full object-contain sm:h-11 sm:w-11" />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[13px] font-semibold tracking-tight text-[#790d16] sm:text-base">
                  RG Biryani King
                </p>
                <p className="hidden text-[9px] font-medium tracking-widest uppercase text-[#15803d] sm:block">
                  Pure Veg • Multi-Cuisine
                </p>
              </div>
            </Link>

            {/* Desktop Location Picker */}
            <div className="hidden xl:block">
              <LocationPicker />
            </div>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex items-center gap-1">
              {navLinks.map((item) => {
                const active = pathname === item.link;
                return (
                  <Link
                    key={item.name}
                    to={item.link}
                    className={`relative rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "bg-[#790d16] text-white"
                        : "text-[#33221c] hover:bg-[#fff5f3] hover:text-[#790d16]"
                    }`}
                  >
                    {item.name}
                    {item.badge && !active && (
                      <span className="ml-1 rounded-full bg-[#790d16] px-1.5 py-0.5 text-[9px] text-[#f8c28b]">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Action Icons (NO blue Ask AI button!) */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search menu"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#790d16]/12 bg-[#fffaf5] text-[#790d16] transition hover:bg-[#790d16] hover:text-white sm:h-9 sm:w-9"
              >
                <Search className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
              </button>

              <Link
                to="/profile?tab=wishlist"
                aria-label="Wishlist"
                className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#790d16]/12 bg-[#fffaf5] text-[#790d16] transition hover:bg-[#790d16] hover:text-white sm:h-9 sm:w-9"
              >
                <Heart className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                {wishlistCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#790d16] px-1 text-[10px] font-semibold text-white">
                    {wishlistCount}
                  </span>
                )}
              </Link>

              <Link
                to="/cart"
                aria-label="Cart"
                className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#790d16]/15 bg-[#fff5f3] text-[#790d16] transition hover:bg-[#790d16] hover:text-white sm:h-9 sm:w-9"
              >
                <ShoppingCart className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                {itemCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#15803d] px-1 text-[10px] font-semibold text-white">
                    {itemCount}
                  </span>
                )}
              </Link>

              {isAdminUser && (
                <Link
                  to="/admin"
                  className="hidden items-center gap-1.5 rounded-full bg-[#4b080e] px-3 py-1.5 text-[11px] font-semibold text-[#f8c28b] shadow-sm transition hover:bg-[#790d16] lg:inline-flex"
                >
                  Go to Admin Dashboard
                </Link>
              )}

              <Link
                to={currentUser ? "/profile" : "/login"}
                aria-label={currentUser ? "My Profile" : "Login"}
                className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full border border-[#790d16]/12 bg-[#fffaf5] transition hover:border-[#790d16]/40"
              >
                {renderAvatar("h-8 w-8")}
              </Link>

              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open menu"
                className="flex lg:hidden h-8 w-8 items-center justify-center rounded-full border border-[#790d16]/12 bg-[#fffaf5] text-[#790d16] sm:h-9 sm:w-9"
              >
                <Menu className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
              </button>
            </div>
          </div>

          {/* Mobile Location Picker Row */}
          <div className="mt-2 border-t border-[#790d16]/8 pt-1.5 xl:hidden">
            <LocationPicker />
          </div>
        </div>
      </header>

      {/* Search Overlay (Desktop + Mobile) */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/45 p-3 pt-16 backdrop-blur-xs sm:pt-24"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-[#f8c28b]/50 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitSearch(query);
              }}
              className="flex items-center gap-2 border-b border-[#790d16]/10 px-4 py-3"
            >
              <Search className="h-5 w-5 text-[#790d16]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Paneer Biryani, Dosa, saffron, ghee, lassi..."
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search" className="rounded-full p-1 text-[#33221c]/50 hover:bg-[#fff5f3]">
                <X className="h-5 w-5" />
              </button>
            </form>

            <div className="max-h-[65vh] overflow-y-auto p-4">
              {!query.trim() ? (
                <div className="space-y-4">
                  {history.length > 0 && (
                    <div>
                      <p className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-widest text-[#33221c]/50">
                        <History className="h-3.5 w-3.5" /> Recent Searches
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {history.map((term) => (
                          <button key={term} type="button" onClick={() => submitSearch(term)} className="rounded-full border border-[#790d16]/15 px-3 py-1 text-xs text-[#33221c] hover:border-[#790d16]">
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div>
                    <p className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-widest text-[#790d16]/75">
                      <Sparkles className="h-3.5 w-3.5" /> Popular Searches
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {POPULAR_SEARCHES.map((term) => (
                        <button key={term} type="button" onClick={() => submitSearch(term)} className="rounded-full bg-[#fff5f3] px-3 py-1.5 text-xs font-medium text-[#790d16] hover:bg-[#790d16] hover:text-white transition">
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : searching ? (
                <p className="py-6 text-center text-xs text-[#33221c]/60">Searching the royal kitchen...</p>
              ) : results.products.length === 0 && results.categories.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#33221c]/60">
                  No Pure Veg matches for &ldquo;{query.trim()}&rdquo;.
                </p>
              ) : (
                <div className="space-y-3">
                  {results.categories.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {results.categories.map((cat) => (
                        <Link
                          key={cat._id}
                          to={`/menu?category=${cat.slug}`}
                          onClick={() => setSearchOpen(false)}
                          className="rounded-full bg-[#fff5f3] px-3 py-1 text-xs font-medium text-[#790d16]"
                        >
                          {cat.name}
                        </Link>
                      ))}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {results.products.map((item) => (
                      <Link
                        key={item._id}
                        to={`/product/${item.slug}`}
                        onClick={() => {
                          setHistory(pushHistory(item.name));
                          setSearchOpen(false);
                        }}
                        className="flex items-center justify-between gap-3 rounded-xl p-2 hover:bg-[#fff5f3]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg">
                            <FoodVisual src={item.images?.[0]} alt={item.name} slug={item.slug} compact />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <PureVegBadge size="sm" />
                              <p className="truncate text-sm font-medium">{item.name}</p>
                            </div>
                            <p className="text-[11px] text-[#33221c]/55">{item.categoryId?.name}</p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold text-[#790d16]">₹{item.discountPrice ?? item.price}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-[75] bg-black/45 lg:hidden" onClick={() => setMenuOpen(false)}>
          <div className="h-full w-72 bg-[#fffdf8] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-6 flex items-center justify-between">
              <span className="text-base font-semibold text-[#790d16]">RG Biryani King</span>
              <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu">
                <X className="h-5 w-5 text-[#790d16]" />
              </button>
            </div>
            <div className="space-y-1.5">
              {navLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.name}
                    to={item.link}
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm text-[#33221c] hover:bg-[#fff5f3] hover:text-[#790d16]"
                  >
                    <Icon className="h-4 w-4 text-[#790d16]" />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
              <Link to="/support" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm text-[#33221c] hover:bg-[#fff5f3]">
                <PhoneCall className="h-4 w-4 text-[#790d16]" /> Support Tickets
              </Link>
              <Link to="/faq" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm text-[#33221c] hover:bg-[#fff5f3]">
                <Info className="h-4 w-4 text-[#790d16]" /> FAQ
              </Link>
              {isAdminUser && (
                <Link
                  to="/admin"
                  onClick={() => setMenuOpen(false)}
                  className="mt-2 flex w-full items-center gap-3 rounded-xl bg-[#4b080e] px-3.5 py-2.5 text-sm font-semibold text-[#f8c28b] hover:bg-[#790d16]"
                >
                  <LayoutGrid className="h-4 w-4" />
                  <span>Go to Admin Dashboard</span>
                </Link>
              )}
              {!(
                typeof window !== "undefined" &&
                (window.matchMedia?.("(display-mode: standalone)").matches ||
                  window.navigator.standalone === true)
              ) && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    window.dispatchEvent(new Event("rg-trigger-customer-install"));
                  }}
                  className="mt-2 flex w-full items-center gap-3 rounded-xl border border-[#790d16]/20 bg-[#fff5f3] px-3.5 py-2.5 text-left text-sm font-semibold text-[#790d16] hover:bg-[#fde8e3]"
                >
                  <img src="/pwa-192x192.png" alt="RG Biryani King" className="h-5 w-5 rounded-md object-cover" />
                  <span>Install RG Biryani King App</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[#790d16]/10 bg-white/95 px-2 py-2 backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5 items-center">
          {bottomTabs.map((tab) => {
            const Icon = tab.icon;
            const active = pathname === tab.link;
            if (tab.center) {
              return (
                <Link key={tab.name} to={tab.link} className="relative mx-auto -mt-6 flex h-13 w-13 items-center justify-center rounded-full bg-gradient-to-br from-[#790d16] to-[#5a0a11] text-white shadow-lg ring-4 ring-[#fffdf8]">
                  <Icon className="h-5 w-5" />
                  {tab.badge > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#15803d] px-1 text-[10px] font-semibold text-white">
                      {tab.badge}
                    </span>
                  )}
                </Link>
              );
            }
            return (
              <Link
                key={tab.name}
                to={tab.link}
                className={`flex flex-col items-center gap-0.5 text-[10px] font-medium ${active ? "text-[#790d16]" : "text-[#33221c]/60"}`}
              >
                {tab.isProfile ? renderAvatar("h-5 w-5") : <Icon className="h-5 w-5" />}
                <span>{tab.name}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
};

export default Header;
