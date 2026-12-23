import React from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowUpRight, Flame, Sparkles, Coffee } from "lucide-react";

const COLLECTIONS = [
  {
    title: "Handi Dum Classics",
    subtitle: "Paneer, Mushroom & Soya Chaap sealed slow with aged basmati.",
    to: "/menu?category=paneer-biryani",
    badge: "Most Ordered",
    gradient: "from-[#4a070d]/92 via-[#790d16]/78 to-[#991b1b]/65",
    image:
      "https://res.cloudinary.com/dewhtrvvu/image/upload/v1797926826/rg-biryani-king/products/royal-paneer-dum-biryani.jpg",
    Icon: Flame,
  },
  {
    title: "Rich Ghee & Butter",
    subtitle: "Pure A2 desi cow ghee & velvety makhani comfort biryanis.",
    to: "/menu?category=ghee-biryani",
    badge: "Chef Reserve",
    gradient: "from-[#7c2d12]/92 via-[#b45309]/76 to-[#d97706]/62",
    image:
      "https://res.cloudinary.com/dewhtrvvu/image/upload/v1797926828/rg-biryani-king/products/desi-ghee-nawabi-biryani.jpg",
    Icon: Sparkles,
  },
  {
    title: "Dosa, Idli & Royal Lassi",
    subtitle: "Crispy ghee dosas, fluffy podi idlis & chilled kesar lassis.",
    to: "/menu?category=dosa",
    badge: "All-Day Veg",
    gradient: "from-[#14532d]/92 via-[#15803d]/76 to-[#0f766e]/62",
    image:
      "https://res.cloudinary.com/dewhtrvvu/image/upload/v1797926900/rg-biryani-king/products/crisp-mysore-masala-dosa.jpg",
    Icon: Coffee,
  },
];

const BiryaniCollections = () => {
  return (
    <section className="py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <p className="text-[11px] tracking-[0.2em] uppercase text-[#790d16]/75">
            Curated For Cravings
          </p>
          <h2 className="mt-1 text-2xl text-[#33221c] sm:text-3xl">
            Popular <span className="text-[#790d16]">Collections</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {COLLECTIONS.map((col, idx) => {
            const Icon = col.Icon;
            return (
              <motion.div
                key={col.title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.06 }}
              >
                <Link
                  to={col.to}
                  className="group relative flex h-56 flex-col justify-between overflow-hidden rounded-3xl p-6 text-white shadow-[0_14px_34px_rgba(51,34,28,0.16)] transition hover:-translate-y-1"
                >
                  {/* Transparent food background image */}
                  <img
                    src={col.image}
                    alt={col.title}
                    loading="lazy"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 transition duration-500 group-hover:scale-105"
                  />
                  {/* Translucent brand gradient overlay for crisp text readability */}
                  <div
                    className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${col.gradient}`}
                  />
                  <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-white/15 blur-2xl transition group-hover:scale-125" />

                  <div className="relative z-10 flex items-center justify-between">
                    <span className="rounded-full bg-white/20 px-3 py-1 text-[10px] tracking-widest uppercase backdrop-blur-sm">
                      {col.badge}
                    </span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition group-hover:bg-white/25">
                      <ArrowUpRight className="h-5 w-5" />
                    </span>
                  </div>

                  <div className="relative z-10">
                    <Icon className="mb-2 h-6 w-6 text-[#fde68a]" />
                    <h3 className="text-xl">{col.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-white/80">
                      {col.subtitle}
                    </p>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default BiryaniCollections;
