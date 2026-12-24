import React, { useEffect, useState } from "react";
import { Phone, Mail, MapPin, Clock, Headset, MessageCircle, Send, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";

import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";

const Contact = () => {
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState({ type: "", text: "" });

  useEffect(() => {
    api
      .get("/api/cms/site")
      .then((r) => setSettings(r.data.site?.settings || null))
      .catch(() => setSettings(null));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus({ type: "", text: "" });
    const web3formsKey = String(import.meta.env.VITE_WEB3FORMS_ACCESS_KEY || "").trim();

    try {
      // 1. Validate & save inquiry in MongoDB (Central Admin Support)
      const { data } = await api.post("/api/cms/contact", {
        ...form,
        skipEmail: Boolean(web3formsKey),
      });

      let emailSent = Boolean(data?.emailSent);
      let emailError = "";

      // 2. Submit directly from browser to Web3Forms (required on Web3Forms Free Plan)
      if (web3formsKey) {
        try {
          const emailRes = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
              access_key: web3formsKey,
              subject: `[Contact] ${form.subject?.trim() || "New Inquiry"} — ${form.name?.trim() || "Customer"}`,
              from_name: form.name?.trim() || "RG Biryani King Website",
              ...(form.email?.trim() ? { email: form.email.trim() } : {}),
              name: form.name?.trim() || "",
              phone: form.phone?.trim() || "",
              message: [
                "New Contact Inquiry — RG Biryani King",
                `Name: ${form.name?.trim() || "-"}`,
                `Mobile: ${form.phone?.trim() || "-"}`,
                `Email: ${form.email?.trim() || "Not provided"}`,
                `Subject: ${form.subject?.trim() || "General Enquiry"}`,
                "",
                "Message:",
                form.message?.trim() || "-",
              ].join("\n"),
            }),
          });
          const emailData = await emailRes.json().catch(() => ({}));
          if (emailRes.ok && emailData?.success === true) {
            emailSent = true;
          } else {
            emailError = emailData?.message || "Email delivery failed.";
          }
        } catch (emailErr) {
          emailError = emailErr?.message || "Could not reach Web3Forms.";
        }
      }

      if (emailSent) {
        setStatus({
          type: "ok",
          text: "Thank you! Your message has been saved and emailed to RG Biryani King Support.",
        });
      } else if (emailError) {
        setStatus({
          type: "ok",
          text: `Your message has been saved in Support, but email alert could not be sent (${emailError}).`,
        });
      } else {
        setStatus({
          type: "ok",
          text: data?.message || "Message received! Our team will contact you soon.",
        });
      }
      setForm({ name: "", email: "", phone: "", subject: "", message: "" });
    } catch (err) {
      setStatus({ type: "err", text: err?.userMessage || "Could not send message. Please try again." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-5xl px-4 pt-28 pb-20 sm:px-6 sm:pt-32">
        <h1 className="text-3xl font-bold text-[#33221c] sm:text-4xl">
          Contact <span className="text-[#790d16]">RG Biryani King</span>
        </h1>
        <p className="mt-2 text-sm text-[#33221c]/65">
          Need help with an order, catering, or feedback? Reach out anytime.
        </p>

        <div className="mt-8 grid gap-6 lg:grid-cols-5">
          {/* Contact Details */}
          <div className="space-y-4 lg:col-span-2">
            <div className="space-y-4 rounded-3xl border border-[#790d16]/12 bg-white/95 p-6 text-sm shadow-sm">
              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#790d16]" />
                <div>
                  <p className="font-semibold">Customer Support Phone</p>
                  <p className="text-xs text-[#33221c]/70">
                    {settings?.contactPhone || "Configured in Admin → Website CMS"}
                  </p>
                </div>
              </div>

              {settings?.whatsappNumber && (
                <div className="flex items-start gap-3">
                  <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#15803d]" />
                  <div>
                    <p className="font-semibold">WhatsApp</p>
                    <a
                      href={`https://wa.me/${settings.whatsappNumber.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-[#15803d] underline"
                    >
                      {settings.whatsappNumber}
                    </a>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#790d16]" />
                <div>
                  <p className="font-semibold">Support Email</p>
                  <p className="text-xs text-[#33221c]/70">
                    {settings?.contactEmail || "rgbiryaniking@gmail.com"}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#790d16]" />
                <div>
                  <p className="font-semibold">Business Address</p>
                  <p className="text-xs text-[#33221c]/70">
                    {settings?.contactAddress || "Indore, Madhya Pradesh"}
                  </p>
                  {settings?.googleMapsUrl && (
                    <a
                      href={settings.googleMapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block text-xs font-semibold text-[#790d16] underline"
                    >
                      View on Google Maps
                    </a>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#790d16]" />
                <div>
                  <p className="font-semibold">Business Hours</p>
                  <p className="text-xs text-[#33221c]/70">
                    {settings?.supportHours || "10:00 AM - 11:00 PM"}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl bg-gradient-to-br from-[#4a070d] to-[#790d16] p-6 text-white shadow-md">
              <Headset className="h-7 w-7 text-[#f8c28b]" />
              <h2 className="mt-2.5 text-lg font-semibold">Order-Related Support</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-white/80">
                Raise a tracked support ticket linked directly to your order for faster resolution.
              </p>
              <Link
                to="/support"
                className="mt-4 inline-flex items-center rounded-full bg-[#f8c28b] px-5 py-2 text-xs font-bold text-[#4a070d] transition hover:bg-white"
              >
                Open Support Tickets
              </Link>
            </div>
          </div>

          {/* Public Contact Us Form -> Central Admin Support */}
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl border border-[#790d16]/12 bg-white/95 p-6 shadow-sm sm:p-8 lg:col-span-3"
          >
            <h2 className="text-xl font-bold text-[#790d16]">Send us a Message</h2>
            <p className="mt-1 text-xs text-[#6b5a54]">
              Your message goes directly to RG Biryani King Central Support.
            </p>

            {status.text && (
              <div
                className={`mt-4 flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium ${
                  status.type === "ok"
                    ? "bg-[#15803d]/10 text-[#15803d]"
                    : "bg-red-50 text-red-700"
                }`}
              >
                {status.type === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                <span>{status.text}</span>
              </div>
            )}

            <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
              <input
                required
                placeholder="Full Name *"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-4 py-2.5 text-sm outline-none focus:border-[#790d16]"
              />
              <input
                placeholder="Mobile Number"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-4 py-2.5 text-sm outline-none focus:border-[#790d16]"
              />
            </div>

            <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
              <input
                type="email"
                placeholder="Email Address"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-4 py-2.5 text-sm outline-none focus:border-[#790d16]"
              />
              <input
                placeholder="Subject (e.g. Order, Catering, Feedback)"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-4 py-2.5 text-sm outline-none focus:border-[#790d16]"
              />
            </div>

            <textarea
              required
              rows={5}
              placeholder="Write your message here... *"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="mt-3.5 w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-4 py-3 text-sm outline-none focus:border-[#790d16]"
            />

            <button
              type="submit"
              disabled={submitting}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#790d16] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5a0a11] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {submitting ? "Sending..." : "Send Message"}
            </button>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Contact;
