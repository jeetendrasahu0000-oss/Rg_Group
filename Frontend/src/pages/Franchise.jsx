import React, { useEffect, useState } from "react";
import {
  Store,
  ShieldCheck,
  TrendingUp,
  CheckCircle2,
  MapPin,
  Clock,
  Users,
  Send,
  AlertCircle,
  Sparkles,
  ChevronDown,
} from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";

const INITIAL_FORM = {
  fullName: "",
  mobile: "",
  whatsapp: "",
  email: "",
  city: "",
  state: "Madhya Pradesh",
  preferredLocation: "",
  availableInvestment: "200000",
  availableSpaceSqFt: "",
  experience: "",
  preferredPackageSlug: "starter",
  additionalRequirements: "",
};

const FAQS = [
  {
    q: "What is the typical investment range?",
    a: "Our editable franchise packages range from ₹2,00,000 to ₹5,00,000 depending on format, equipment, branding, and initial inventory.",
  },
  {
    q: "Do you promise guaranteed monthly profits or ROI?",
    a: "No. Food business performance depends on location, rent, local demand, and operations. We provide transparent operational guidance, standardized recipes, and tech tools—never unrealistic income guarantees.",
  },
  {
    q: "What does the franchise partner need to arrange?",
    a: "Commercial kitchen/outlet space, local FSSAI/municipal licenses, electricity/water connection, and day-to-day outlet staffing.",
  },
  {
    q: "How long does setup take after approval?",
    a: "Typically 3–6 weeks from site finalization and agreement signing to kitchen setup, training, and soft launch.",
  },
];

const Franchise = () => {
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    api
      .get("/api/franchise/packages")
      .then((res) => {
        const list = res.data?.packages || [];
        setPackages(list);
        if (list.length > 0) {
          setForm((prev) => ({
            ...prev,
            preferredPackageSlug: list[0].slug,
            availableInvestment: String(list[0].priceInr || 200000),
          }));
        }
      })
      .catch(() => setPackages([]))
      .finally(() => setLoading(false));
  }, []);

  const selectPackage = (pkg) => {
    setForm((prev) => ({
      ...prev,
      preferredPackageSlug: pkg.slug,
      availableInvestment: String(pkg.priceInr || 200000),
    }));
    const el = document.getElementById("franchise-enquiry");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        availableInvestment: Number(form.availableInvestment) || 0,
      };
      const res = await api.post("/api/franchise/enquiries", payload);
      setSuccessMsg(
        res.data?.message ||
          "Your franchise enquiry has been submitted. Our partnership team will contact you soon."
      );
      setForm({
        ...INITIAL_FORM,
        preferredPackageSlug: packages[0]?.slug || "custom",
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.userMessage ||
          "Unable to submit enquiry. Please verify your details and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const fmtInr = (n) =>
    `₹${Number(n || 0).toLocaleString("en-IN")}`;

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-7xl px-4 pt-32 pb-24 sm:px-6 lg:px-8">
        {/* Hero Banner */}
        <section className="rounded-[2rem] bg-gradient-to-br from-[#4a070d] via-[#790d16] to-[#5a0a11] p-7 text-white shadow-xl sm:p-12">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium tracking-widest uppercase text-[#f8c28b]">
            <Sparkles className="h-3.5 w-3.5" /> Franchise Opportunity • ₹2L – ₹5L
          </p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl lg:text-5xl">
            Own an RG Biryani King <span className="text-[#f8c28b]">Pure Veg</span> Outlet
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
            Build with India&apos;s royal 100% pure vegetarian biryani brand—standardized
            handi recipes, cloud-kitchen tech, automatic outlet routing, live rider
            tracking, and complete operational guidance.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="#franchise-packages"
              className="rounded-full bg-[#f8c28b] px-6 py-3 text-sm font-medium text-[#4a070d] transition hover:bg-white"
            >
              View Packages (₹2L–₹5L)
            </a>
            <a
              href="#franchise-enquiry"
              className="rounded-full border border-white/35 bg-white/10 px-6 py-3 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              Apply for Franchise
            </a>
          </div>
        </section>

        {/* Why Choose Us */}
        <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Store, title: "Flexible Formats", desc: "Cloud kitchen to dine-in options across ₹2L to ₹5L investment tiers." },
            { icon: ShieldCheck, title: "100% Pure Veg Trust", desc: "High family repeat trust with zero cross-contamination kitchens." },
            { icon: TrendingUp, title: "Smart MERN Platform", desc: "Auto outlet routing, live GPS tracking, loyalty & admin dashboard." },
            { icon: Users, title: "Training & Support", desc: "Recipe SOPs, staff training, branding creatives & launch assistance." },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-[#790d16]/12 bg-white/92 p-5 shadow-xs"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fff5f3] text-[#790d16]">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-3 text-sm font-semibold text-[#33221c]">{item.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#33221c]/65">{item.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Packages Grid */}
        <section id="franchise-packages" className="mt-12 scroll-mt-28">
          <div className="mb-6">
            <p className="text-[11px] font-medium tracking-widest uppercase text-[#790d16]">
              Investment Packages
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-[#33221c] sm:text-3xl">
              Customizable Franchise Plans (₹2 Lakh – ₹5 Lakh)
            </h2>
            <p className="mt-1 text-xs text-[#33221c]/65 sm:text-sm">
              Final inclusions are customized during discussion based on your city, space, and format. No guaranteed ROI claims.
            </p>
          </div>

          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-80 animate-pulse rounded-3xl bg-white/80 p-5" />
              ))}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {packages.map((pkg) => (
                <article
                  key={pkg._id || pkg.slug}
                  className="flex flex-col overflow-hidden rounded-3xl border border-[#790d16]/15 bg-white/95 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                >
                  <div className="relative h-36 overflow-hidden bg-gradient-to-br from-[#790d16] to-[#4a070d]">
                    {pkg.image ? (
                      <img
                        src={pkg.image}
                        alt={pkg.name}
                        className="h-full w-full object-cover opacity-90"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full flex-col justify-between p-4 pr-24 text-white">
                        <span className="w-fit rounded-full bg-[#f8c28b]/20 px-2.5 py-0.5 text-[10px] font-medium text-[#f8c28b]">
                          {pkg.tagline || "Pure Veg Format"}
                        </span>
                        <div>
                          <p className="text-base font-semibold leading-snug">{pkg.name}</p>
                          <p className="text-[11px] text-white/75">{pkg.requiredSpace}</p>
                        </div>
                      </div>
                    )}
                    <div className="absolute right-3 top-3 rounded-full bg-[#f8c28b] px-3 py-1 text-xs font-semibold text-[#4a070d]">
                      {fmtInr(pkg.priceInr)}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="text-base font-semibold text-[#33221c]">{pkg.name}</h3>
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#33221c]/65">
                      {pkg.requiredSpace && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[#790d16]" /> {pkg.requiredSpace}
                        </span>
                      )}
                      {pkg.setupTimeline && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-[#790d16]" /> {pkg.setupTimeline}
                        </span>
                      )}
                    </div>

                    <ul className="mt-3 flex-1 space-y-1.5 text-xs text-[#33221c]/80">
                      {(pkg.benefits || pkg.includedEquipment || [])
                        .slice(0, 5)
                        .map((b) => (
                          <li key={b} className="flex items-start gap-1.5">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803d]" />
                            <span>{b}</span>
                          </li>
                        ))}
                    </ul>

                    <button
                      type="button"
                      onClick={() => selectPackage(pkg)}
                      className="mt-4 w-full rounded-full bg-[#790d16] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#5a0a11]"
                    >
                      Enquire for {pkg.name}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Enquiry Form */}
        <section
          id="franchise-enquiry"
          className="mt-14 scroll-mt-28 rounded-[2rem] border border-[#790d16]/15 bg-white/95 p-6 shadow-md sm:p-10"
        >
          <div className="max-w-2xl">
            <p className="text-[11px] font-medium tracking-widest uppercase text-[#790d16]">
              Start Your Application
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-[#33221c]">
              Franchise Enquiry Form
            </h2>
            <p className="mt-1 text-xs text-[#33221c]/65 sm:text-sm">
              All enquiries are saved securely in our system and reviewed by the RG Biryani King partnership team.
            </p>
          </div>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {successMsg && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#33221c]">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#33221c]">Mobile Number *</label>
              <input
                type="tel"
                required
                pattern="[0-9]{10,13}"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                placeholder="10-digit mobile"
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#33221c]">WhatsApp Number</label>
              <input
                type="tel"
                value={form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                placeholder="Same as mobile if blank"
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#33221c]">Email Address *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#33221c]">City *</label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#33221c]">State *</label>
              <input
                type="text"
                required
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#33221c]">Preferred Location / Area</label>
              <input
                type="text"
                value={form.preferredLocation}
                onChange={(e) => setForm({ ...form, preferredLocation: e.target.value })}
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#33221c]">Preferred Package</label>
              <select
                value={form.preferredPackageSlug}
                onChange={(e) => setForm({ ...form, preferredPackageSlug: e.target.value })}
                className="w-full rounded-xl border border-[#790d16]/15 bg-white px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              >
                {packages.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.name} ({fmtInr(p.priceInr)})
                  </option>
                ))}
                <option value="custom">Custom Package (₹2L–₹5L)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#33221c]">Available Investment (₹)</label>
              <input
                type="number"
                min="100000"
                step="25000"
                value={form.availableInvestment}
                onChange={(e) => setForm({ ...form, availableInvestment: e.target.value })}
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#33221c]">Commercial Space (sq ft)</label>
              <input
                type="text"
                value={form.availableSpaceSqFt}
                onChange={(e) => setForm({ ...form, availableSpaceSqFt: e.target.value })}
                placeholder="e.g. 250 sq ft"
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#33221c]">Prior Business / Food Experience</label>
              <input
                type="text"
                value={form.experience}
                onChange={(e) => setForm({ ...form, experience: e.target.value })}
                placeholder="e.g. Retail / Cloud Kitchen / First-time entrepreneur"
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-medium text-[#33221c]">Additional Requirements</label>
              <textarea
                rows={3}
                value={form.additionalRequirements}
                onChange={(e) => setForm({ ...form, additionalRequirements: e.target.value })}
                placeholder="Tell us about your preferred launch timeline, custom requirements, or questions..."
                className="w-full rounded-xl border border-[#790d16]/15 px-3.5 py-2.5 text-sm focus:border-[#790d16] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-full bg-[#790d16] px-7 py-3 text-sm font-medium text-white transition hover:bg-[#5a0a11] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {submitting ? "Submitting..." : "Submit Franchise Enquiry"}
              </button>
            </div>
          </form>
        </section>

        {/* FAQs */}
        <section className="mt-12">
          <h2 className="mb-4 text-xl font-semibold text-[#33221c] sm:text-2xl">
            Franchise FAQs
          </h2>
          <div className="space-y-2.5">
            {FAQS.map((f, i) => (
              <div
                key={f.q}
                className="rounded-2xl border border-[#790d16]/12 bg-white/92"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === i ? -1 : i)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-[#33221c]"
                >
                  {f.q}
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#790d16] transition ${
                      openFaq === i ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {openFaq === i && (
                  <p className="border-t border-[#790d16]/10 px-5 py-3.5 text-xs leading-relaxed text-[#33221c]/70">
                    {f.a}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default Franchise;
