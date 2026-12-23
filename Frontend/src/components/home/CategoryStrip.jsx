import React from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import FoodVisual from "./FoodVisual";

const CategoryStrip = ({ categories = [], loading = false }) => {
  return (
    <section className="py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.2em] uppercase text-[#790d16]/75">
              100% Pure Vegetarian Menu
            </p>
            <h2 className="mt-1 text-2xl text-[#33221c] sm:text-3xl">
              Explore by <span className="text-[#790d16]">Category</span>
            </h2>
          </div>
          <Link
            to="/menu"
            className="inline-flex items-center gap-1 text-xs text-[#790d16] hover:underline sm:text-sm"
          >
            Full Menu <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:gap-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="animate-pulse rounded-2xl bg-white/70 p-3">
                <div className="mx-auto aspect-square w-full rounded-xl bg-[#790d16]/10" />
                <div className="mt-2.5 h-3 rounded bg-[#790d16]/10" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:gap-4">
            {categories.map((cat, idx) => (
              <motion.div
                key={cat._id || cat.slug}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: Math.min(idx * 0.03, 0.25) }}
              >
                <Link
                  to={`/menu?category=${cat.slug}`}
                  className="group block rounded-2xl border border-[#790d16]/10 bg-white/85 p-2.5 text-center shadow-[0_6px_20px_rgba(51,34,28,0.05)] backdrop-blur-md transition hover:-translate-y-1 hover:border-[#790d16]/30 hover:shadow-[0_14px_28px_rgba(121,13,22,0.12)] sm:p-3"
                >
                  <div className="mx-auto aspect-square w-full overflow-hidden rounded-xl">
                    <FoodVisual
                      src={cat.image}
                      alt={cat.name}
                      slug={cat.slug}
                      compact
                      className="transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2.5 line-clamp-1 text-xs text-[#33221c] group-hover:text-[#790d16] sm:text-[13px]">
                    {cat.name}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default CategoryStrip;
