import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";

const FAQS = [
  { q: "Is RG Biryani King 100% pure vegetarian?", a: "Yes. Every kitchen, recipe, and dish is strictly 100% pure vegetarian with zero non-veg preparation." },
  { q: "Do I need to select an outlet manually?", a: "No. Our platform automatically routes your order to the nearest open, accepting outlet within delivery range based on your address." },
  { q: "How are delivery charges calculated?", a: "Delivery is FREE on orders of ₹499 or more. Below ₹499, delivery starts at ₹29 plus ₹10/km beyond 3 km (capped at ₹69), plus ₹15 packaging and 5% GST." },
  { q: "What payment methods are accepted?", a: "Cash on Delivery (COD) and Razorpay online payments (UPI, Cards, NetBanking) verified securely on the backend." },
  { q: "How do loyalty reward points work?", a: "You earn 1 reward point per ₹10 spent on delivered orders. Redeem 50–500 points directly into wallet credit (1 pt = ₹1)." },
];

const Faq = () => {
  const [openIdx, setOpenIdx] = useState(0);
  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-3xl px-4 pt-32 pb-24 sm:px-6">
        <h1 className="text-3xl font-semibold text-[#33221c]">
          Frequently Asked <span className="text-[#790d16]">Questions</span>
        </h1>
        <div className="mt-6 space-y-3">
          {FAQS.map((item, idx) => (
            <div key={item.q} className="overflow-hidden rounded-2xl border border-[#790d16]/12 bg-white/92 shadow-xs">
              <button
                type="button"
                onClick={() => setOpenIdx(openIdx === idx ? -1 : idx)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#33221c]"
              >
                <span>{item.q}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-[#790d16] transition ${openIdx === idx ? "rotate-180" : ""}`} />
              </button>
              {openIdx === idx && (
                <div className="border-t border-[#790d16]/10 px-5 py-3 text-xs leading-relaxed text-[#33221c]/75">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Faq;
