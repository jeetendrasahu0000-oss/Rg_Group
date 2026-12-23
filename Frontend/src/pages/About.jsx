import React, { useEffect, useState } from "react";
import { ShieldCheck, Flame, MapPin, Award } from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import { fetchOutlets } from "../services/catalogService";

const About = () => {
  const [outlets, setOutlets] = useState([]);

  useEffect(() => {
    fetchOutlets()
      .then((res) => setOutlets(res?.outlets || []))
      .catch(() => setOutlets([]));
  }, []);

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-6xl px-4 pt-32 pb-24 sm:px-6 lg:px-8">
        <div className="rounded-[2rem] bg-gradient-to-br from-[#4a070d] via-[#790d16] to-[#5a0a11] p-8 text-white shadow-xl sm:p-12">
          <p className="text-xs font-medium tracking-widest uppercase text-[#f8c28b]">
            100% Pure Vegetarian Kitchen
          </p>
          <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">
            About RG Biryani King
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
            Born from a passion for royal Indian flavours crafted strictly without
            compromise, RG Biryani King operates five dedicated 100% pure
            vegetarian kitchens serving saffron-infused dum biryanis, crisp South
            Indian classics, royal lassis, and maharaja thalis.
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: ShieldCheck, title: "100% Pure Veg", desc: "Strictly vegetarian kitchens — zero cross-contamination." },
            { icon: Flame, title: "Fresh Dum Handis", desc: "Aged basmati rice, pure desi ghee & hand-ground spices." },
            { icon: MapPin, title: "5 City Outlets", desc: "Smart auto-routing picks the nearest open kitchen." },
            { icon: Award, title: "Royal Hygiene", desc: "Sealed tamper-proof packaging on every order." },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="rounded-2xl border border-[#790d16]/12 bg-white/92 p-5 shadow-xs">
                <Icon className="h-6 w-6 text-[#790d16]" />
                <h2 className="mt-3 text-base font-semibold text-[#33221c]">{f.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#33221c]/65">{f.desc}</p>
              </div>
            );
          })}
        </div>

        {outlets.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-4 text-2xl font-semibold text-[#33221c]">
              Our <span className="text-[#790d16]">Five City Outlets</span>
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {outlets.map((o) => (
                <div key={o._id} className="rounded-2xl border border-[#790d16]/12 bg-white/92 p-4 text-xs">
                  <p className="font-semibold text-[#790d16]">{o.code} — {o.area}</p>
                  <p className="mt-1 text-[#33221c]/70">{o.addressLine}</p>
                  <p className="mt-1 text-[#33221c]/55">Hours: {o.openingTime} – {o.closingTime}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default About;
