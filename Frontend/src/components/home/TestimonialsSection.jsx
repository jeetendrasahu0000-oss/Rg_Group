import React from "react";
import { Star, Quote, MessageSquareHeart } from "lucide-react";

const TestimonialsSection = ({ testimonials = [] }) => {
  return (
    <section className="py-10 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-7 text-center">
          <p className="text-[11px] tracking-[0.2em] uppercase text-[#790d16]/75">
            Guest Love
          </p>
          <h2 className="mt-1 text-2xl text-[#33221c] sm:text-3xl">
            Verified <span className="text-[#790d16]">Reviews & Stories</span>
          </h2>
        </div>

        {testimonials.length === 0 ? (
          <div className="mx-auto max-w-2xl rounded-3xl border border-[#790d16]/12 bg-white/85 p-8 text-center shadow-sm backdrop-blur-md">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#790d16]/10 text-[#790d16]">
              <MessageSquareHeart className="h-6 w-6" />
            </div>
            <h3 className="text-lg text-[#33221c]">
              Real guest reviews appear here automatically
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#33221c]/65 sm:text-sm">
              We only display genuine, verified reviews submitted by RG Biryani
              King customers through MongoDB — no fake testimonials.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {testimonials.map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-3xl border border-[#790d16]/10 bg-white/90 p-6 shadow-sm backdrop-blur-md"
              >
                <div>
                  <Quote className="h-6 w-6 text-[#f8c28b]" />
                  <p className="mt-3 text-sm leading-relaxed text-[#33221c]/80">
                    {t.comment}
                  </p>
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-[#790d16]/10 pt-3">
                  <span className="text-sm text-[#33221c]">{t.name}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#fff5f3] px-2.5 py-0.5 text-xs text-[#790d16]">
                    <Star className="h-3 w-3 fill-[#f59e0b] text-[#f59e0b]" />
                    {t.rating}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default TestimonialsSection;
