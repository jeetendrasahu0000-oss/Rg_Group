import React, { useEffect, useState } from "react";
import { ShieldCheck, Flame, MapPin, Award, Target, Eye } from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";
import { fetchOutlets } from "../services/catalogService";

const About = () => {
  const [outlets, setOutlets] = useState([]);
  const [about, setAbout] = useState({});

  useEffect(() => {
    fetchOutlets()
      .then((res) => setOutlets(res?.outlets || []))
      .catch(() => setOutlets([]));
    api
      .get("/api/cms/site")
      .then((res) => setAbout(res.data?.site?.settings?.aboutContent || {}))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-6xl px-4 pt-28 pb-20 sm:px-6 sm:pt-32 lg:px-8">
        <div className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#4a070d] via-[#790d16] to-[#5a0a11] p-7 text-white shadow-xl sm:p-12">
          <p className="text-xs font-medium tracking-widest text-[#f8c28b] uppercase">
            100% Pure Vegetarian Kitchen
          </p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
            About RG Biryani King
          </h1>
          <p className="mt-4 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-white/85 sm:text-base">
            {about.aboutText ||
              "Born from a passion for royal Indian flavours crafted strictly without compromise, RG Biryani King operates dedicated 100% pure vegetarian kitchens serving saffron-infused dum biryanis, crisp South Indian classics, royal lassis, and maharaja thalis."}
          </p>
          {about.bannerImage && (
            <img
              src={about.bannerImage}
              alt="RG Biryani King Kitchen"
              className="mt-6 max-h-72 w-full rounded-2xl object-cover shadow-lg"
            />
          )}
        </div>

        {(about.story || about.mission || about.vision) && (
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {about.story && (
              <div className="rounded-2xl border border-[#790d16]/12 bg-white/95 p-6 shadow-xs">
                <Flame className="h-6 w-6 text-[#790d16]" />
                <h2 className="mt-3 text-lg font-bold text-[#790d16]">Our Story</h2>
                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#33221c]/75">
                  {about.story}
                </p>
              </div>
            )}
            {about.mission && (
              <div className="rounded-2xl border border-[#790d16]/12 bg-white/95 p-6 shadow-xs">
                <Target className="h-6 w-6 text-[#790d16]" />
                <h2 className="mt-3 text-lg font-bold text-[#790d16]">Our Mission</h2>
                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#33221c]/75">
                  {about.mission}
                </p>
              </div>
            )}
            {about.vision && (
              <div className="rounded-2xl border border-[#790d16]/12 bg-white/95 p-6 shadow-xs">
                <Eye className="h-6 w-6 text-[#790d16]" />
                <h2 className="mt-3 text-lg font-bold text-[#790d16]">Our Vision</h2>
                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#33221c]/75">
                  {about.vision}
                </p>
              </div>
            )}
          </div>
        )}

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: ShieldCheck,
              title: "100% Pure Veg",
              desc:
                about.pureVegCommitment ||
                "Strictly vegetarian kitchens — zero cross-contamination.",
            },
            {
              icon: Flame,
              title: "Quality & Freshness",
              desc:
                about.qualityFreshness ||
                "Aged basmati rice, pure desi ghee & hand-ground spices.",
            },
            {
              icon: MapPin,
              title: "5 City Outlets",
              desc: "Smart auto-routing picks the nearest open verified kitchen.",
            },
            {
              icon: Award,
              title: "Preparation Standards",
              desc:
                about.foodPreparation ||
                "Hygienic kitchens and sealed tamper-proof packaging on every order.",
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="rounded-2xl border border-[#790d16]/12 bg-white/95 p-5 shadow-xs">
                <Icon className="h-6 w-6 text-[#790d16]" />
                <h2 className="mt-3 text-base font-semibold text-[#33221c]">{f.title}</h2>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#33221c]/65">
                  {f.desc}
                </p>
              </div>
            );
          })}
        </div>

        {outlets.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-4 text-2xl font-bold text-[#33221c]">
              Our <span className="text-[#790d16]">City Outlets</span>
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {outlets.map((o) => (
                <div key={o._id} className="rounded-2xl border border-[#790d16]/12 bg-white/95 p-4 text-xs shadow-xs">
                  <p className="font-semibold text-[#790d16]">
                    {o.code} — {o.area}
                  </p>
                  <p className="mt-1 text-[#33221c]/70">{o.addressLine}</p>
                  <p className="mt-1 text-[#33221c]/55">
                    Hours: {o.openingTime} – {o.closingTime}
                  </p>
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
