import React, { useEffect, useState } from "react";
import { MapPin, Phone, Mail, Clock, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

import logo from "../assets/logo.png";
import api from "../services/api";

/* ================= SOCIAL SVG ICONS ================= */

const InstagramIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-[18px] w-[18px]"
    aria-hidden="true"
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

const FacebookIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className="h-[18px] w-[18px]"
    aria-hidden="true"
  >
    <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
  </svg>
);

const YoutubeIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className="h-[18px] w-[18px]"
    aria-hidden="true"
  >
    <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.94C17.93 4.8 12 4.8 12 4.8s-5.93 0-7.64.45a2.75 2.75 0 0 0-1.94 1.94A28.7 28.7 0 0 0 2 12a28.7 28.7 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.94c1.71.45 7.64.45 7.64.45s5.93 0 7.64-.45a2.75 2.75 0 0 0 1.94-1.94A28.7 28.7 0 0 0 22 12a28.7 28.7 0 0 0-.42-4.81zM10 15.2V8.8l5.5 3.2-5.5 3.2z" />
  </svg>
);

/* ================= FOOTER COMPONENT ================= */

const Footer = () => {
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState("");
  const [site, setSite] = useState(null);

  useEffect(() => {
    api
      .get("/api/cms/site")
      .then((res) => setSite(res.data?.site?.settings || null))
      .catch(() => {});
  }, []);

  const quickLinks =
    site?.footerLinks?.quickLinks?.length > 0
      ? site.footerLinks.quickLinks.map((l) => ({ name: l.label, link: l.url }))
      : [
          { name: "Home", link: "/" },
          { name: "Our Menu", link: "/menu" },
          { name: "Offers", link: "/offers" },
          { name: "About Us", link: "/about" },
          { name: "Contact Us", link: "/contact" },
          { name: "Franchise", link: "/franchise" },
          { name: "FAQ", link: "/faq" },
        ];

  const supportLinks =
    site?.footerLinks?.supportLinks?.length > 0
      ? site.footerLinks.supportLinks.map((l) => ({ name: l.label, link: l.url }))
      : [
          { name: "My Profile", link: "/profile" },
          { name: "My Orders", link: "/orders" },
          { name: "Customer Support", link: "/support" },
          { name: "Shipping & Delivery Policy", link: "/shipping-policy" },
          { name: "Food Issue & Return Policy", link: "/return-policy" },
          { name: "Payment Policy", link: "/payment-policy" },
        ];

  const legalLinks =
    site?.footerLinks?.legalLinks?.length > 0
      ? site.footerLinks.legalLinks.map((l) => ({ name: l.label, link: l.url }))
      : [
          { name: "Terms & Conditions", link: "/terms" },
          { name: "Privacy Policy", link: "/privacy-policy" },
          { name: "Refund & Cancellation Policy", link: "/refund-policy" },
          { name: "Cookie Policy", link: "/cookie-policy" },
          { name: "Disclaimer", link: "/disclaimer" },
          { name: "Loyalty & Rewards Terms", link: "/loyalty-terms" },
          { name: "Offers & Coupon Terms", link: "/coupon-terms" },
          { name: "Accessibility Statement", link: "/accessibility" },
        ];

  const contactItems = [
    {
      icon: MapPin,
      label: "Our Location",
      value: site?.contactAddress || "Visit your nearest RG Biryani King outlet.",
    },
    {
      icon: Phone,
      label: "Phone Support",
      value: site?.contactPhone || "Contact details available in Support.",
    },
    {
      icon: Mail,
      label: "Email Support",
      value: site?.contactEmail || "rgbiryaniking@gmail.com",
    },
    {
      icon: Clock,
      label: "Opening Hours",
      value: site?.supportHours || "Check outlet availability while ordering.",
    },
  ];

  const handleSubscribe = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    try {
      const { data } = await api.post("/api/cms/newsletter", { email: email.trim() });
      setSubscribed(data?.message || "Subscribed to RG Biryani King updates!");
      setEmail("");
    } catch (err) {
      setSubscribed(err?.userMessage || "Could not subscribe. Please try again.");
    }
  };

  return (
    <footer className="relative mt-16 border-t border-[#790d16]/10 bg-gradient-to-b from-[#fffaf3] to-[#fdf1e2]">
      {/* Subtle Top Accent Line */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#790d16] via-[#e6b75c] to-[#790d16]" />

      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* ================= MAIN FOOTER GRID ================= */}

        <div className="grid gap-10 py-11 md:grid-cols-2 lg:grid-cols-12">
          {/* BRAND */}

          <div className="lg:col-span-4">
            <a href="/" className="inline-flex items-center gap-3">
              <img
                src={logo}
                alt="RG Biryani King"
                className="h-12 w-12 object-contain"
              />

              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-[#790d16]">
                  RG BIRYANI KING
                </h2>
                <p className="text-[9.5px] font-bold tracking-[0.12em] text-emerald-700">
                  PURE VEG • MULTI-CUISINE
                </p>
              </div>
            </a>

            <p className="mt-4 max-w-sm text-[13.5px] leading-relaxed text-[#33221c]/70">
              {site?.footerAbout ||
                "Welcome to RG Biryani King, where every meal is prepared with love, fresh ingredients, and authentic flavours. Enjoy the royal taste of 100% pure vegetarian food at your doorstep."}
            </p>

            {/* SOCIAL LINKS */}

            <div className="mt-5 flex items-center gap-2.5">
              {site?.socialLinks?.instagram && (
                <a
                  href={site.socialLinks.instagram}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#790d16]/12 bg-white text-[#790d16] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#790d16] hover:bg-[#790d16] hover:text-white"
                >
                  <InstagramIcon />
                </a>
              )}

              {site?.socialLinks?.facebook && (
                <a
                  href={site.socialLinks.facebook}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#790d16]/12 bg-white text-[#790d16] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#790d16] hover:bg-[#790d16] hover:text-white"
                >
                  <FacebookIcon />
                </a>
              )}

              {site?.socialLinks?.youtube && (
                <a
                  href={site.socialLinks.youtube}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="YouTube"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#790d16]/12 bg-white text-[#790d16] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#790d16] hover:bg-[#790d16] hover:text-white"
                >
                  <YoutubeIcon />
                </a>
              )}
            </div>
          </div>

          {/* QUICK LINKS */}

          <div className="lg:col-span-2">
            <h3 className="mb-4 text-sm font-extrabold uppercase tracking-wider text-[#790d16]">
              Quick Links
            </h3>

            <ul className="space-y-2.5">
              {quickLinks.map((item) => (
                <li key={item.name}>
                  <a
                    href={item.link}
                    className="group inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#33221c]/75 transition hover:text-[#790d16]"
                  >
                    <ArrowRight
                      size={13}
                      className="-ml-1 text-[#b77920] opacity-0 transition-all group-hover:ml-0 group-hover:opacity-100"
                    />
                    <span>{item.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* CUSTOMER SUPPORT */}

          <div className="lg:col-span-3">
            <h3 className="mb-4 text-sm font-extrabold uppercase tracking-wider text-[#790d16]">
              Customer Support
            </h3>

            <ul className="space-y-2.5">
              {supportLinks.map((item) => (
                <li key={item.name}>
                  <a
                    href={item.link}
                    className="group inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#33221c]/75 transition hover:text-[#790d16]"
                  >
                    <ArrowRight
                      size={13}
                      className="-ml-1 text-[#b77920] opacity-0 transition-all group-hover:ml-0 group-hover:opacity-100"
                    />
                    <span>{item.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* CONTACT */}

          <div className="lg:col-span-3">
            <h3 className="mb-4 text-sm font-extrabold uppercase tracking-wider text-[#790d16]">
              Contact Us
            </h3>

            <div className="space-y-3.5">
              {contactItems.map((item) => {
                const Icon = item.icon;

                return (
                  <div key={item.label} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#790d16]/[0.08] text-[#790d16]">
                      <Icon size={15} strokeWidth={2} />
                    </span>

                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-[#33221c]">
                        {item.label}
                      </p>
                      <p className="text-[12px] leading-relaxed text-[#33221c]/65">
                        {item.value}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ================= NEWSLETTER ================= */}

        <div className="relative mb-9 overflow-hidden rounded-3xl bg-gradient-to-r from-[#5a0a11] via-[#790d16] to-[#4b080e] p-6 text-white shadow-[0_12px_32px_rgba(121,13,22,0.18)] sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#f8c28b]/15 blur-2xl"
          />

          <div className="relative flex flex-col items-start justify-between gap-5 md:flex-row md:items-center">
            <div>
              <h3 className="text-lg font-extrabold tracking-tight sm:text-xl">
                Stay Connected With Us
              </h3>

              <p className="mt-1 text-[13px] text-white/75">
                Get updates about new dishes, royal combos, and exclusive deals.
              </p>
            </div>

            <div className="w-full max-w-md">
              <form
                onSubmit={handleSubscribe}
                className="flex w-full items-center gap-1.5 rounded-full bg-white/95 p-1.5 shadow-sm focus-within:ring-2 focus-within:ring-[#f8c28b]"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (subscribed) setSubscribed(false);
                  }}
                  placeholder="Enter your email address"
                  className="min-w-0 flex-1 rounded-full bg-transparent px-4 text-[13px] text-[#33221c] outline-none placeholder:text-[#33221c]/45"
                />

                <button
                  type="submit"
                  className="shrink-0 rounded-full bg-[#f8c28b] px-5 py-2.5 text-[13px] font-extrabold text-[#5a0a11] transition hover:bg-[#ffd5ab] active:scale-95"
                >
                  Subscribe
                </button>
              </form>

              {subscribed && (
                <p className="mt-2 pl-3 text-[11.5px] font-medium text-[#f8c28b]">
                  {subscribed}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* ================= LEGAL / POLICY LINKS ================= */}
        <div className="mb-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[#790d16]/10 pt-5 text-[11.5px] text-[#33221c]/65">
          {legalLinks.map((item) => (
            <Link key={item.name} to={item.link} className="hover:text-[#790d16] hover:underline">
              {item.name}
            </Link>
          ))}
        </div>

        {/* ================= COPYRIGHT ================= */}

        <div className="flex flex-col items-center justify-between gap-2 border-t border-[#790d16]/10 pb-24 pt-5 text-center md:flex-row md:text-left lg:pb-6">
          <p className="text-[12px] text-[#33221c]/65">
            © {new Date().getFullYear()} {site?.copyrightText || "RG Biryani King. All Rights Reserved."}
          </p>

          <p className="text-[12px] font-semibold text-[#790d16]">
            100% Pure Vegetarian • Made with ❤️ for Veg Food Lovers
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;