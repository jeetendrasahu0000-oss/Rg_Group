import React, { useEffect, useState } from "react";
import { Phone, Mail, MapPin, Clock, Headset } from "lucide-react";
import { Link } from "react-router-dom";

import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";

const Contact = () => {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    api
      .get("/api/cms/site")
      .then((r) => setSettings(r.data.site?.settings || null))
      .catch(() => setSettings(null));
  }, []);

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-5xl px-4 pt-32 pb-24 sm:px-6">
        <h1 className="text-3xl font-semibold text-[#33221c] sm:text-4xl">
          Contact <span className="text-[#790d16]">RG Biryani King</span>
        </h1>
        <p className="mt-2 text-sm text-[#33221c]/65">
          Need help with an order, catering, or feedback? Reach out anytime.
        </p>

        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-6 shadow-sm space-y-4 text-sm">
            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 h-5 w-5 text-[#790d16]" />
              <div>
                <p className="font-semibold">Phone Support</p>
                <p className="text-xs text-[#33221c]/65">{settings?.contactPhone || "Configured in Admin → Website Settings"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-5 w-5 text-[#790d16]" />
              <div>
                <p className="font-semibold">Email</p>
                <p className="text-xs text-[#33221c]/65">{settings?.contactEmail || "rgbiryaniking@gmail.com"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 text-[#790d16]" />
              <div>
                <p className="font-semibold">Headquarters</p>
                <p className="text-xs text-[#33221c]/65">{settings?.contactAddress || "Raipur, Chhattisgarh"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 text-[#790d16]" />
              <div>
                <p className="font-semibold">Support Hours</p>
                <p className="text-xs text-[#33221c]/65">{settings?.supportHours || "10:00 AM - 11:00 PM"}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#4a070d] to-[#790d16] p-6 text-white shadow-md">
            <div>
              <Headset className="h-8 w-8 text-[#f8c28b]" />
              <h2 className="mt-3 text-xl font-semibold">Order-Related Support</h2>
              <p className="mt-2 text-xs leading-relaxed text-white/80">
                Raise a tracked support ticket linked directly to your order and get
                real-time updates from our support team.
              </p>
            </div>
            <Link
              to="/support"
              className="mt-6 inline-flex w-fit items-center rounded-full bg-[#f8c28b] px-6 py-2.5 text-sm font-medium text-[#4a070d] hover:bg-white transition"
            >
              Open Support Tickets
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Contact;
