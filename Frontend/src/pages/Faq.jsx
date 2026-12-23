import React, { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";

const DEFAULT_FAQS = [
  { question: "Is RG Biryani King 100% pure vegetarian?", answer: "Yes. Every kitchen, recipe, and dish is strictly 100% pure vegetarian with zero non-veg preparation." },
  { question: "Do I need to select an outlet manually?", answer: "No. Our platform automatically validates your delivery location and routes your order to the nearest open, verified outlet within the 10 KM road-distance delivery zone." },
  { question: "How are delivery charges calculated?", answer: "Delivery fees are calculated dynamically based on actual road distance and the slabs configured in our Central Admin Dashboard. All taxes, packaging, and delivery charges are shown transparently at checkout before payment." },
  { question: "What payment methods are accepted?", answer: "Cash on Delivery (COD) and Razorpay online payments (UPI, Cards, NetBanking) verified securely on our backend servers." },
  { question: "How do loyalty reward points work?", answer: "You earn reward points on eligible delivered orders and can redeem them according to the active rewards policy configured in your profile." },
];

const Faq = () => {
  const [openIdx, setOpenIdx] = useState(0);
  const [faqs, setFaqs] = useState(DEFAULT_FAQS);

  useEffect(() => {
    api
      .get("/api/cms/site")
      .then((res) => {
        const cmsFaqs = (res.data?.site?.settings?.faqs || [])
          .filter((f) => f && f.isActive !== false && f.question && f.answer)
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
        if (cmsFaqs.length > 0) setFaqs(cmsFaqs);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-3xl px-4 pt-28 pb-20 sm:px-6 sm:pt-32">
        <h1 className="text-3xl font-bold text-[#33221c]">
          Frequently Asked <span className="text-[#790d16]">Questions</span>
        </h1>
        <div className="mt-6 space-y-3">
          {faqs.map((item, idx) => (
            <div
              key={`${item.question}-${idx}`}
              className="overflow-hidden rounded-2xl border border-[#790d16]/12 bg-white/95 shadow-xs"
            >
              <button
                type="button"
                onClick={() => setOpenIdx(openIdx === idx ? -1 : idx)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#33221c]"
              >
                <span>{item.question}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#790d16] transition ${
                    openIdx === idx ? "rotate-180" : ""
                  }`}
                />
              </button>
              {openIdx === idx && (
                <div className="border-t border-[#790d16]/10 px-5 py-3 text-xs leading-relaxed text-[#33221c]/75">
                  {item.answer}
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
