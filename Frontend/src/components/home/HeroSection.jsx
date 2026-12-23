import React from "react";
import { motion } from "framer-motion";
import { MapPin, ArrowRight, Sparkles, Clock, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";

import logo from "../../assets/logo.png";
import { useLocationContext } from "../../context/LocationContext";
import PureVegBadge from "./PureVegBadge";

const HeroSection = ({ stats, nearestOutlet }) => {
  const { place } = useLocationContext();

  return (
    <section className="relative overflow-hidden pt-36 pb-12 sm:pt-36 sm:pb-16 lg:pt-32">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#790d16]/12 blur-3xl" />
        <div className="absolute top-20 right-0 h-96 w-96 rounded-full bg-[#f8c28b]/30 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-[#15803d]/8 blur-3xl" />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-7"
          >
            <div className="mb-4 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#15803d]/25 bg-white/85 px-3.5 py-1 text-xs font-medium text-[#15803d] shadow-xs backdrop-blur-md">
                <PureVegBadge size="sm" />
                100% Pure Vegetarian Kitchen
              </span>

              {(place?.label || nearestOutlet?.area) && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#790d16]/15 bg-white/80 px-3 py-1 text-xs text-[#790d16] shadow-xs backdrop-blur-md">
                  <MapPin className="h-3.5 w-3.5" />
                  {nearestOutlet ? `Serving from ${nearestOutlet.area}` : place.label}
                </span>
              )}
            </div>

            <h1 className="text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-[#33221c] sm:text-5xl lg:text-[60px]">
              Royal <span className="text-[#790d16]">Pure Veg</span> Biryani,
              <span className="block mt-1 bg-gradient-to-r from-[#790d16] via-[#a31621] to-[#c27803] bg-clip-text text-transparent">
                Sealed in Tradition.
              </span>
            </h1>

            <p className="mt-4 max-w-xl text-sm font-normal leading-relaxed text-[#33221c]/75 sm:text-base">
              Slow-cooked saffron basmati, pure desi ghee, char-grilled paneer &
              five city kitchens delivering piping-hot handis straight to your
              doorstep.
            </p>

            {/* Clean Royal CTAs (Search moved to Header!) */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/menu"
                className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#790d16] to-[#5a0a11] px-7 py-3.5 text-sm font-medium text-[#fff8ee] shadow-[0_10px_28px_rgba(121,13,22,0.28)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(121,13,22,0.34)]"
              >
                Explore Royal Menu
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/offers"
                className="inline-flex items-center gap-2 rounded-full border border-[#790d16]/25 bg-white/85 px-6 py-3.5 text-sm font-medium text-[#790d16] backdrop-blur-md transition hover:bg-[#790d16]/5"
              >
                View Royal Deals
              </Link>
            </div>

            {/* Trust Stats */}
            <div className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-[#790d16]/12 pt-5">
              <div>
                <p className="text-xl font-semibold text-[#790d16] sm:text-2xl">
                  {stats?.pureVegPercent || 100}%
                </p>
                <p className="text-[11px] text-[#33221c]/65">Pure Vegetarian</p>
              </div>
              <div>
                <p className="text-xl font-semibold text-[#790d16] sm:text-2xl">
                  {stats?.outletCount || 5} Outlets
                </p>
                <p className="text-[11px] text-[#33221c]/65">Auto City Routing</p>
              </div>
              <div>
                <p className="text-xl font-semibold text-[#790d16] sm:text-2xl">
                  ~{stats?.avgDeliveryMins || 28}m
                </p>
                <p className="text-[11px] text-[#33221c]/65">Hot Handi Delivery</p>
              </div>
            </div>
          </motion.div>

          {/* Right column: Royal Hero Showcase Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <div className="relative mx-auto max-w-md lg:max-w-none">
              <div className="relative aspect-[4/4.3] overflow-hidden rounded-[2rem] border-2 border-[#f8c28b]/60 bg-gradient-to-br from-[#4a070d] via-[#790d16] to-[#9a3412] shadow-[0_24px_60px_rgba(121,13,22,0.28)]">
                <div className="pointer-events-none absolute -top-16 right-0 h-56 w-56 rounded-full bg-[#f8c28b]/30 blur-3xl" />
                <div className="pointer-events-none absolute bottom-0 left-0 h-48 w-48 rounded-full bg-black/35 blur-2xl" />

                <div className="relative flex h-full flex-col items-center justify-between p-6 text-center sm:p-8">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#f8c28b]/40 bg-black/25 px-3.5 py-1 text-[11px] tracking-widest uppercase text-[#f8c28b] backdrop-blur-md">
                    <Sparkles className="h-3.5 w-3.5" />
                    House Signature
                  </div>

                  <motion.div
                    animate={{ y: [0, -6, 0] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                    className="relative flex h-44 w-44 items-center justify-center rounded-full border border-[#f8c28b]/50 bg-[#fff8ee]/95 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.35)] sm:h-56 sm:w-56"
                  >
                    <img
                      src={logo}
                      alt="RG Biryani King Royal Crest"
                      className="h-full w-full object-contain drop-shadow-md"
                    />
                  </motion.div>

                  <div>
                    <p className="text-xl text-[#fff8ee] sm:text-2xl">
                      Royal Dum Handi Biryani
                    </p>
                    <p className="mt-1 text-xs text-[#f8c28b]/90">
                      Saffron Basmati • Malai Paneer • Desi Ghee • Fresh Mint
                    </p>
                  </div>
                </div>
              </div>

              <motion.div
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.35 }}
                className="hidden lg:flex absolute -left-8 -bottom-7 z-20 items-center gap-2.5 rounded-2xl border border-[#790d16]/12 bg-white/95 px-4 py-2.5 shadow-xl backdrop-blur-md"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#15803d]/10 text-[#15803d]">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs text-[#33221c]">Certified Pure Veg</p>
                  <p className="text-[10px] text-[#33221c]/60">Zero non-veg kitchens</p>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.45 }}
                className="hidden lg:flex absolute -right-6 -top-4 items-center gap-2.5 rounded-2xl border border-[#790d16]/12 bg-white/95 px-4 py-2.5 shadow-xl backdrop-blur-md"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#790d16]/10 text-[#790d16]">
                  <Clock className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs text-[#33221c]">Freshly Sealed</p>
                  <p className="text-[10px] text-[#33221c]/60">Cooked on every order</p>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
