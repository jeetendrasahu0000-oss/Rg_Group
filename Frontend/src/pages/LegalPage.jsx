import React, { useEffect, useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";

const DEFAULTS = {
  privacy: {
    title: "Privacy Policy",
    body: "RG Biryani King collects only the information needed to deliver your pure vegetarian orders (name, mobile number, email, and delivery addresses). We never sell personal data. Passwords and OTPs are cryptographically hashed, and payment secrets are never exposed on the client.",
  },
  terms: {
    title: "Terms & Conditions",
    body: "All orders placed on RG Biryani King are fulfilled by the nearest eligible pure vegetarian outlet. Final prices, taxes, packaging, delivery fees, and coupon discounts are calculated authoritatively on our backend servers.",
  },
  refund: {
    title: "Refund & Cancellation Policy",
    body: "Orders can be cancelled before food preparation begins. Approved refunds for verified online payments are initiated back to the original payment method. Reward points earned on cancelled/refunded orders are automatically adjusted.",
  },
};

const LegalPage = ({ type = "privacy" }) => {
  const [content, setContent] = useState(DEFAULTS[type]?.body || "");
  const title = DEFAULTS[type]?.title || "Policy";

  useEffect(() => {
    api
      .get("/api/cms/site")
      .then((r) => {
        const cmsText = r.data.site?.settings?.policies?.[type];
        if (cmsText) setContent(cmsText);
      })
      .catch(() => {});
  }, [type]);

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-3xl px-4 pt-32 pb-24 sm:px-6">
        <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-7 shadow-sm sm:p-10">
          <h1 className="text-3xl font-semibold text-[#790d16]">{title}</h1>
          <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-[#33221c]/80">
            {content}
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default LegalPage;
