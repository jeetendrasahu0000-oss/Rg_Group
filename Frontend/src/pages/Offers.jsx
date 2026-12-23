import React, { useEffect, useState } from "react";
import { Tag, Copy, Check, Sparkles, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

import Header from "../components/Header";
import Footer from "../components/Footer";
import { fetchHomeCatalog } from "../services/catalogService";
import api from "../services/api";

const Offers = () => {
  const [offers, setOffers] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [copied, setCopied] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchHomeCatalog().catch(() => ({ offers: [] })),
      api.get("/api/cms/site").then((r) => r.data.site).catch(() => ({ campaigns: [] })),
    ])
      .then(([home, site]) => {
        setOffers(home?.offers || []);
        setCampaigns(site?.campaigns || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-6xl px-4 pt-32 pb-24 sm:px-6 lg:px-8">
        <div className="mb-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#790d16]/20 bg-white/85 px-3 py-1 text-[11px] font-medium text-[#790d16]">
            <Sparkles className="h-3.5 w-3.5" /> Live MongoDB Offers
          </span>
          <h1 className="mt-2.5 text-3xl font-semibold text-[#33221c] sm:text-4xl">
            Offers & <span className="text-[#790d16]">Royal Coupons</span>
          </h1>
          <p className="mt-1.5 text-sm text-[#33221c]/65">
            Copy any active coupon and apply it in your Cart or Checkout.
          </p>
        </div>

        {campaigns.length > 0 && (
          <div className="mb-8 grid gap-4 md:grid-cols-2">
            {campaigns.map((c) => (
              <div key={c._id} className="rounded-3xl bg-gradient-to-br from-[#4a070d] to-[#790d16] p-6 text-white shadow-md">
                <p className="text-xs uppercase tracking-widest text-[#f8c28b]">Featured Campaign</p>
                <h2 className="mt-1 text-xl font-semibold">{c.title}</h2>
                {c.subtitle && <p className="mt-1 text-xs text-white/80">{c.subtitle}</p>}
                {c.couponCode && (
                  <p className="mt-3 inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-[#f8c28b]">
                    Use Code: {c.couponCode}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-44 animate-pulse rounded-3xl bg-white/75" />
            ))}
          </div>
        ) : offers.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-[#790d16]/20 bg-white/90 p-10 text-center text-sm text-[#33221c]/65">
            No active coupons right now. Check back soon!
          </p>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {offers.map((offer) => (
              <div
                key={offer._id || offer.code}
                className="flex flex-col justify-between rounded-3xl border border-[#790d16]/12 bg-white/92 p-6 shadow-sm"
              >
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#fff5f3] px-3 py-1 text-xs font-semibold text-[#790d16]">
                    <Tag className="h-3.5 w-3.5" />
                    {offer.discountType === "PERCENTAGE"
                      ? `${offer.discountValue}% OFF`
                      : `₹${offer.discountValue} OFF`}
                  </span>
                  <h2 className="mt-3 text-lg font-semibold text-[#33221c]">{offer.title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#33221c]/65">{offer.description}</p>
                  <p className="mt-2 text-[11px] text-[#33221c]/55">
                    Min order: ₹{offer.minCartValue || 0}
                    {offer.expiresAt ? ` • Valid till ${new Date(offer.expiresAt).toLocaleDateString()}` : ""}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between rounded-xl border border-dashed border-[#790d16]/35 bg-[#fff5f3] px-3 py-2">
                  <span className="text-sm font-semibold tracking-widest text-[#790d16]">{offer.code}</span>
                  <button
                    type="button"
                    onClick={() => copyCode(offer.code)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#790d16] px-3 py-1 text-xs font-medium text-white"
                  >
                    {copied === offer.code ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy</>}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-10 text-center">
          <Link to="/menu" className="inline-flex items-center gap-2 rounded-full bg-[#790d16] px-6 py-3 text-sm font-medium text-white shadow-md hover:bg-[#5a0a11]">
            Browse Pure Veg Menu <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Offers;
