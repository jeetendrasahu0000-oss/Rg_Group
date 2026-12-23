import React, { useEffect, useState } from "react";
import { ShieldCheck, Calendar, FileText } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";

const POLICY_DEFAULTS = {
  terms: {
    title: "Terms & Conditions",
    slug: "terms",
    body: `1. Introduction\nWelcome to RG Biryani King ("we", "our", "us"), a 100% pure vegetarian restaurant and online food delivery platform. By using this website or placing an order, you agree to these Terms & Conditions.\n\n2. User Eligibility & Account Registration\nUsers must provide accurate contact details (name, mobile number, email, and delivery address) to register and place orders. You are responsible for maintaining the security of your account.\n\n3. Ordering Process, Menu & Pricing\nMenu availability, pricing, taxes, packaging fees, and distance-based delivery charges are fetched from our live database and calculated authoritatively on our backend servers.\n\n4. Order Acceptance & Cancellation\nOrders are fulfilled only by verified, operational outlets within our configured 10 KM road-distance delivery zone. Orders may be rejected or cancelled if an outlet is closed, an item is unavailable, or the delivery address cannot be validated.\n\n5. Payment Terms\nWe support Cash on Delivery (COD) and online payments via Razorpay (verified server-side using HMAC signature verification).\n\n6. Delivery Terms\nDeliveries are fulfilled through our authorized delivery partner integration (Shadowfax) and depend on real-time outlet readiness and road conditions.\n\n7. Offers & Coupons\nCoupons are validated on our backend before payment. Minimum cart value, expiry date, per-customer usage limits, and outlet applicability apply.\n\n8. Changes to Terms\nWe may update these terms from time to time. The latest published version and last-updated date are displayed on this page.`,
  },
  privacy: {
    title: "Privacy Policy",
    slug: "privacy",
    body: `1. Information We Collect\nWhen you use RG Biryani King, we collect account and order details such as your name, mobile number, email address, delivery address, GPS coordinates (only when you grant permission), order history, and support messages.\n\n2. How We Use Information\nWe use your information to authenticate your account (Google Sign-In / Mobile OTP), calculate delivery eligibility and road distance, process orders and invoices, send order updates/push notifications, and respond to support requests.\n\n3. Third-Party Services & Payment Processing\nOnline payments are processed securely through Razorpay. Images are hosted on Cloudinary. Delivery fulfilment uses Shadowfax. Location geocoding/routing uses configured maps services. We do not expose secret API keys to your browser and we do not sell your personal information.\n\n4. Cookies & Local Storage\nWe use browser storage and cookies where needed for authentication sessions, cart persistence, PWA installation state, and notification preferences.\n\n5. Data Security & Retention\nPasswords and OTPs are cryptographically hashed, and API routes enforce role-based access control. We retain order and invoice records as required for business and accounting compliance.\n\n6. Your Rights & Contact\nYou can view and manage your profile, saved addresses, and notification preferences anytime. For privacy requests, contact us through the Contact Us or Support page.`,
  },
  refund: {
    title: "Refund & Cancellation Policy",
    slug: "refund",
    body: `1. Customer Cancellation\nCancellation eligibility depends on the current order status. Once kitchen preparation begins, cancellation may not be available.\n\n2. Restaurant-Side Cancellation\nIf an order cannot be fulfilled due to item unavailability, outlet closure, or delivery zone restrictions, the order may be cancelled by the restaurant.\n\n3. Failed or Duplicate Payments\nIf an online payment fails or appears duplicated, our team verifies the transaction status directly with the payment gateway (Razorpay) before taking action.\n\n4. Refund Approval & Processing\nApproved refunds are processed according to RG Biryani King's business policy and the payment gateway's actual settlement timelines. We do not guarantee instant or automatic refunds unless explicitly confirmed.\n\n5. Incorrect, Missing or Quality Issues\nPlease report any missing, incorrect, damaged, or quality-related issue promptly via Central Support with your Order Number and details so our team can review and assist.`,
  },
  shipping: {
    title: "Shipping & Delivery Policy",
    slug: "shipping",
    body: `1. Service Areas & Distance Limit\nRG Biryani King delivers only within the configured road-distance radius (currently up to 10 KM) from verified, operational outlets.\n\n2. Automatic Outlet Allocation\nThe system validates your PIN code and delivery location and automatically selects the nearest eligible open outlet.\n\n3. Delivery Charges\nDelivery charges are calculated based on actual road distance and admin-configured pricing slabs. Packaging and tax rates reflect the live configuration shown at checkout.\n\n4. Delivery Partner & Tracking\nConfirmed orders are dispatched through Shadowfax once marked ready by the kitchen. Live status updates are shown on your Order Tracking page.\n\n5. Unserviceable Locations & Delays\nOrders outside the delivery zone or with unverified PIN codes are blocked before checkout. Estimated delivery times may vary due to traffic, weather, or peak kitchen volume.\n\n6. Customer Availability\nPlease ensure your phone number and delivery address are accurate so the delivery partner can reach you without delay.`,
  },
  disclaimer: {
    title: "Disclaimer",
    slug: "disclaimer",
    body: `Product images are for illustrative presentation of our pure vegetarian dishes. Minor variations in garnishing, packaging, and serving presentation may occur. Menu availability, delivery fees, and operating hours are updated dynamically through our Admin CMS.`,
  },
  cookie: {
    title: "Cookie Policy",
    slug: "cookie",
    body: `RG Biryani King uses essential cookies and browser localStorage to keep you signed in, remember your cart items, store delivery address preferences, and manage PWA/notification settings. Disabling storage may affect ordering and login functionality.`,
  },
  "return-policy": {
    title: "Food Order Issue & Return Policy",
    slug: "return-policy",
    body: `Because prepared food is perishable, traditional physical-product returns do not apply to food orders.\n\nIf you receive an incorrect item, missing item, spilled/damaged packaging, or quality concern, please raise a ticket on our Support page with your Order Number, description, and photos (if available). Our support team will inspect and resolve genuine issues appropriately.`,
  },
  "payment-policy": {
    title: "Payment Policy",
    slug: "payment-policy",
    body: `Accepted payment methods include Cash on Delivery (COD) and online payments powered by Razorpay (UPI, Debit/Credit Cards, NetBanking). Every online payment is verified server-side via HMAC signature validation. Orders are confirmed only after successful backend verification.`,
  },
  "loyalty-terms": {
    title: "Loyalty & Rewards Terms",
    slug: "loyalty-terms",
    body: `Loyalty points, tiers, and redemption rules are governed by RG Biryani King's live rewards configuration. Points earned on cancelled or refunded orders are adjusted automatically. Rewards cannot be exchanged for cash outside the platform.`,
  },
  "coupon-terms": {
    title: "Offers & Coupon Terms",
    slug: "coupon-terms",
    body: `Coupons and promotional offers are valid only during their configured start and expiry dates/times, subject to minimum order value, maximum discount cap, usage limits, and outlet/product eligibility. Only one coupon may apply per order unless stated otherwise.`,
  },
  accessibility: {
    title: "Accessibility Statement",
    slug: "accessibility",
    body: `RG Biryani King strives to maintain a clean, readable, mobile-friendly, and keyboard-accessible web ordering experience across desktop, tablet, and mobile devices. If you encounter any accessibility barrier, please contact our support team.`,
  },
  "support-policy": {
    title: "Customer Support Policy",
    slug: "support-policy",
    body: `Our support team assists customers with order status, delivery tracking, billing/invoices, payment inquiries, and food quality feedback through tracked support tickets and the Contact Us form.`,
  },
};

const LegalPage = ({ type = "privacy" }) => {
  const def = POLICY_DEFAULTS[type] || POLICY_DEFAULTS.privacy;
  const [title, setTitle] = useState(def.title);
  const [content, setContent] = useState(def.body);
  const [meta, setMeta] = useState({ version: null, updatedAt: null });

  useEffect(() => {
    setTitle(def.title);
    setContent(def.body);
    setMeta({ version: null, updatedAt: null });

    let active = true;
    // Try versioned published PolicyDocument first, fallback to WebsiteSettings.policies
    api
      .get(`/api/cms/policies/${encodeURIComponent(def.slug)}`)
      .then((r) => {
        if (!active) return;
        const p = r.data?.policy;
        if (p?.content) {
          setTitle(p.title || def.title);
          setContent(p.content);
          setMeta({ version: p.version, updatedAt: p.publishedAt || p.updatedAt });
          return;
        }
        return api.get("/api/cms/site").then((sr) => {
          if (!active) return;
          const legacyKey = type === "return-policy" ? "returnPolicy" : type === "payment-policy" ? "paymentPolicy" : type === "loyalty-terms" ? "loyaltyTerms" : type === "coupon-terms" ? "couponTerms" : type === "support-policy" ? "supportPolicy" : type;
          const cmsText = sr.data?.site?.settings?.policies?.[legacyKey];
          if (cmsText) {
            setContent(cmsText);
            setMeta({ version: 1, updatedAt: sr.data?.site?.settings?.updatedAt || null });
          }
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [type, def.slug, def.title, def.body]);

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-3xl px-4 pt-28 pb-20 sm:px-6 sm:pt-32">
        <article className="rounded-3xl border border-[#790d16]/12 bg-white/95 p-6 shadow-sm sm:p-10">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#15803d]">
            <ShieldCheck className="h-4 w-4" />
            <span>RG Biryani King Official Policy</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-[#790d16] sm:text-3xl">{title}</h1>

          <div className="mt-3 flex flex-wrap items-center gap-3 border-b border-[#790d16]/10 pb-4 text-xs text-[#6b5a54]">
            {meta.version && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#790d16]/8 px-2.5 py-0.5 font-semibold text-[#790d16]">
                <FileText className="h-3 w-3" /> Version {meta.version}.0
              </span>
            )}
            {meta.updatedAt && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" /> Last updated:{" "}
                {new Date(meta.updatedAt).toLocaleDateString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            )}
          </div>

          <div className="mt-5 whitespace-pre-line text-sm leading-relaxed text-[#33221c]/85">
            {content}
          </div>
        </article>
      </main>
      <Footer />
    </div>
  );
};

export default LegalPage;
