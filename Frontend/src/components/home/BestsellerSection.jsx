import React from "react";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { Star, ShoppingBag, ChevronRight, Heart } from "lucide-react";
import PureVegBadge from "./PureVegBadge";
import FoodVisual from "./FoodVisual";
import { useCart } from "../../context/CartContext";
import { useWishlist } from "../../context/WishlistContext";

const BestsellerSection = ({ products = [], loading = false }) => {
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();

  return (
    <section className="py-10 sm:py-16">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.2em] uppercase text-[#790d16]/75">
              Most Loved Handis
            </p>
            <h2 className="mt-1 text-2xl text-[#33221c] sm:text-3xl">
              Best-Selling <span className="text-[#790d16]">Dishes</span>
            </h2>
          </div>
          <Link
            to="/menu"
            className="inline-flex items-center gap-1 text-xs text-[#790d16] hover:underline sm:text-sm"
          >
            See All <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="animate-pulse overflow-hidden rounded-2xl bg-white/80 p-2.5 shadow-sm sm:rounded-3xl sm:p-3">
                <div className="aspect-[4/3] w-full rounded-xl bg-[#790d16]/10" />
                <div className="mt-3 h-3.5 w-3/4 rounded bg-[#790d16]/10" />
                <div className="mt-2 h-3 w-1/2 rounded bg-[#790d16]/10" />
              </div>
            ))}
          </div>
        ) : (
          /* Mobile-first EXACTLY 2 columns per row! */
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {products.map((item, idx) => {
              const displayPrice = item.discountPrice ?? item.price;
              const hasDiscount = item.discountPrice && item.discountPrice < item.price;
              const discountPct = hasDiscount
                ? Math.round(((item.price - item.discountPrice) / item.price) * 100)
                : 0;
              const wish = isWishlisted(item._id);

              return (
                <motion.article
                  key={item._id || item.slug}
                  role="link"
                  tabIndex={0}
                  onClick={() => navigate(`/product/${item.slug}`)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      navigate(`/product/${item.slug}`);
                    }
                  }}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.12 }}
                  transition={{ duration: 0.35, delay: Math.min(idx * 0.03, 0.2) }}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#790d16]/10 bg-white/94 shadow-[0_6px_22px_rgba(51,34,28,0.06)] transition hover:-translate-y-1 hover:border-[#790d16]/25 hover:shadow-[0_16px_34px_rgba(121,13,22,0.14)] sm:rounded-3xl"
                >
                  {/* Visual */}
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <FoodVisual
                      src={item.images?.[0]}
                      alt={item.name}
                      slug={item.slug}
                      className="transition duration-500 group-hover:scale-105"
                    />

                    <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 shadow-sm sm:left-3 sm:top-3 sm:px-2.5 sm:py-1">
                      <PureVegBadge size="sm" />
                      <span className="hidden text-[10px] font-medium text-[#15803d] sm:inline">Pure Veg</span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWishlist(item);
                      }}
                      aria-label={wish ? "Remove from wishlist" : "Add to wishlist"}
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-[#790d16] shadow-xs transition hover:scale-110 sm:right-3 sm:top-3 sm:h-8 sm:w-8"
                    >
                      <Heart className={`h-3.5 w-3.5 ${wish ? "fill-[#790d16]" : ""}`} />
                    </button>

                    {discountPct > 0 && (
                      <div className="absolute bottom-2 right-2 rounded-full bg-[#790d16] px-2 py-0.5 text-[9px] font-medium text-[#f8c28b] shadow-sm sm:bottom-3 sm:right-3 sm:text-[10px]">
                        {discountPct}% OFF
                      </div>
                    )}

                    <div className="absolute bottom-2 left-2 inline-flex items-center gap-0.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white backdrop-blur-sm sm:bottom-3 sm:left-3">
                      <Star className="h-2.5 w-2.5 fill-[#f59e0b] text-[#f59e0b]" />
                      <span>{Number(item.rating || 4.7).toFixed(1)}</span>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="flex flex-1 flex-col p-2.5 sm:p-4">
                    <h3 className="line-clamp-1 text-xs font-semibold text-[#33221c] group-hover:text-[#790d16] sm:text-base">
                      {item.name}
                    </h3>
                    <p className="mt-0.5 hidden line-clamp-2 flex-1 text-xs text-[#33221c]/65 sm:mt-1.5 sm:block">
                      {item.description}
                    </p>

                    <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-[#790d16]/8 pt-2 sm:mt-4 sm:pt-3">
                      <div className="flex flex-col leading-tight sm:flex-row sm:items-baseline sm:gap-1.5">
                        <span className="text-sm font-semibold text-[#790d16] sm:text-lg">
                          ₹{displayPrice}
                        </span>
                        {hasDiscount && (
                          <span className="text-[10px] text-[#33221c]/40 line-through sm:text-xs">
                            ₹{item.price}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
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
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#790d16] px-2.5 py-1.5 text-[10px] font-medium text-white transition hover:bg-[#5a0a11] sm:px-3.5 sm:text-xs"
                      >
                        <ShoppingBag className="h-3 w-3" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default BestsellerSection;
