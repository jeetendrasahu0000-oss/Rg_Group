import React from "react";
import { motion } from "framer-motion";
import { MapPin, Clock, Phone, Navigation, Star } from "lucide-react";

const OutletsSection = ({ outlets = [], nearestOutlet = null, hasUserLocation = false }) => {
  return (
    <section id="outlets" className="py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.2em] uppercase text-[#790d16]/75">
              Smart Auto-Routing Network
            </p>
            <h2 className="mt-1 text-2xl text-[#33221c] sm:text-3xl">
              Our <span className="text-[#790d16]">Five City Outlets</span>
            </h2>
          </div>
          <p className="max-w-md text-xs text-[#33221c]/65 sm:text-sm">
            {hasUserLocation && nearestOutlet
              ? `Automatically matched to ${nearestOutlet.area} based on your delivery location — no manual outlet selection needed.`
              : "You never need to pick an outlet manually. Our system automatically routes orders to the nearest open kitchen."}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {outlets.map((outlet, idx) => {
            const isNearest = nearestOutlet && outlet._id === nearestOutlet._id;
            return (
              <motion.div
                key={outlet._id || outlet.code}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
                className={`relative flex flex-col justify-between rounded-2xl border p-4 shadow-sm backdrop-blur-md transition hover:-translate-y-0.5 hover:shadow-md ${
                  isNearest
                    ? "border-[#790d16] bg-[#fff5f3] ring-2 ring-[#790d16]/15"
                    : "border-[#790d16]/12 bg-white/88"
                }`}
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[10px] tracking-widest uppercase text-[#790d16]/70">
                      {outlet.code}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        outlet.isOpen
                          ? "bg-[#15803d]/12 text-[#15803d]"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {outlet.isOpen ? "Open" : "Closed"}
                    </span>
                  </div>

                  {isNearest && (
                    <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-[#790d16] px-2.5 py-0.5 text-[10px] text-[#f8c28b]">
                      <Navigation className="h-2.5 w-2.5" /> Closest Kitchen
                    </span>
                  )}

                  <h3 className="text-sm text-[#33221c]">{outlet.area}</h3>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#33221c]/65">
                    {outlet.addressLine}
                  </p>
                </div>

                <div className="mt-4 space-y-1.5 border-t border-[#790d16]/10 pt-3 text-[11px] text-[#33221c]/70">
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#790d16]" />
                    <span>
                      {outlet.openingTime} – {outlet.closingTime}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3 w-3 fill-[#f59e0b] text-[#f59e0b]" />
                      {Number(outlet.rating || 4.7).toFixed(1)}
                    </span>
                    {typeof outlet.distanceKm === "number" ? (
                      <span className="inline-flex items-center gap-1 text-[#790d16]">
                        <MapPin className="h-3 w-3" />
                        {outlet.distanceKm} km
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3 text-[#790d16]" />
                        ~{outlet.avgPrepTimeMins}m
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default OutletsSection;
