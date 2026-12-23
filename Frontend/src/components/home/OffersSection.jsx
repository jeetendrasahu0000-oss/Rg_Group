import React, { useState } from "react";
import { motion } from "framer-motion";
import { Tag, Copy, Check, Sparkles, CalendarClock } from "lucide-react";

const OffersSection = ({ offers = [], upcomingOffers = [] }) => {
  const [copiedCode, setCopiedCode] = useState(null);

  const handleCopy = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setCopiedCode(null);
    }
  };

  if (!offers.length && !upcomingOffers.length) return null;

  return (
    <section className="py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-[2rem] border border-[#f8c28b]/50 bg-gradient-to-br from-[#4a070d] via-[#790d16] to-[#5a0a11] p-5 text-[#fff8ee] shadow-[0_20px_50px_rgba(121,13,22,0.22)] sm:p-8 lg:p-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f8c28b]/40 bg-white/10 px-3 py-1 text-[11px] tracking-widest uppercase text-[#f8c28b]">
                <Sparkles className="h-3.5 w-3.5" />
                Royal Deals & Coupons
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl">
                Exclusive <span className="text-[#f8c28b]">Feast Offers</span>
              </h2>
            </div>
            <p className="text-[11px] text-[#fff8ee]/75 sm:text-xs">
              Swipe left/right on mobile • Tap Copy to apply in cart
            </p>
          </div>

          {/* Mobile: smooth horizontal snap scroll with partial next-card visibility! */}
          <div className="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-1 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0">
            {offers.map((offer, idx) => {
              const isCopied = copiedCode === offer.code;
              return (
                <motion.div
                  key={offer._id || offer.code}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: idx * 0.04 }}
                  className="flex w-[82%] shrink-0 snap-start flex-col justify-between rounded-2xl border border-[#f8c28b]/30 bg-white/10 p-5 backdrop-blur-md transition hover:bg-white/15 sm:w-[55%] md:w-auto md:shrink"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f8c28b]">
                        <Tag className="h-3.5 w-3.5" />
                        {offer.discountType === "PERCENTAGE"
                          ? `${offer.discountValue}% OFF`
                          : `₹${offer.discountValue} OFF`}
                      </span>
                      {offer.minCartValue > 0 && (
                        <span className="text-[11px] text-[#fff8ee]/75">
                          Min ₹{offer.minCartValue}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-lg text-white">{offer.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#fff8ee]/75">
                      {offer.description}
                    </p>
                    {offer.expiresAt && (
                      <p className="mt-2 text-[10px] text-[#f8c28b]/80">
                        Valid till {new Date(offer.expiresAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#f8c28b]/50 bg-black/20 px-3 py-2">
                    <span className="tracking-widest text-sm text-[#f8c28b]">{offer.code}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(offer.code)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#f8c28b] px-3 py-1 text-xs font-medium text-[#4a070d] transition hover:bg-white"
                    >
                      {isCopied ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy</>}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {upcomingOffers.length > 0 && (
            <div className="mt-6 border-t border-white/15 pt-5">
              <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#f8c28b]">
                <CalendarClock className="h-4 w-4" /> Coming Soon
              </p>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {upcomingOffers.map((u) => (
                  <div key={u._id} className="min-w-[240px] rounded-2xl border border-white/20 bg-black/20 p-3.5 text-xs">
                    <p className="font-semibold text-white">{u.title}</p>
                    <p className="text-[#f8c28b]/80">Starts {new Date(u.startsAt).toLocaleDateString()}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default OffersSection;
