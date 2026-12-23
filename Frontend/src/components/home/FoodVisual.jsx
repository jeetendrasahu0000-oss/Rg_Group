import React, { useState } from "react";
import { Flame, UtensilsCrossed, Coffee, Sparkles, Soup } from "lucide-react";
import logo from "../../assets/logo.png";

const getVisualTheme = (slug = "", label = "") => {
  const key = `${slug} ${label}`.toLowerCase();
  if (key.includes("dosa") || key.includes("idli")) {
    return {
      gradient: "from-[#9a3412] via-[#b45309] to-[#f59e0b]",
      ring: "bg-[#fef3c7]/20",
      Icon: UtensilsCrossed,
      tag: "South Indian Classic",
    };
  }
  if (key.includes("lassi") || key.includes("beverage") || key.includes("chaas")) {
    return {
      gradient: "from-[#790d16] via-[#a21caf] to-[#d97706]",
      ring: "bg-[#fde68a]/25",
      Icon: Coffee,
      tag: "Chilled Royal Drink",
    };
  }
  if (key.includes("thali") || key.includes("combo")) {
    return {
      gradient: "from-[#5a0a11] via-[#790d16] to-[#c2410c]",
      ring: "bg-[#f8c28b]/25",
      Icon: Sparkles,
      tag: "Grand Royal Feast",
    };
  }
  if (key.includes("ghee") || key.includes("butter") || key.includes("mushroom")) {
    return {
      gradient: "from-[#6b0d15] via-[#991b1b] to-[#b45309]",
      ring: "bg-[#fcd34d]/25",
      Icon: Soup,
      tag: "Rich Handi Aroma",
    };
  }
  return {
    gradient: "from-[#4a070d] via-[#790d16] to-[#b45309]",
    ring: "bg-[#f8c28b]/25",
    Icon: Flame,
    tag: "Dum Handi Special",
  };
};

const optimizeCloudinaryUrl = (url = "", width = 640) => {
  if (!url || typeof url !== "string") return url;
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) return url;
  if (url.includes("/upload/f_auto")) return url;
  return url.replace("/upload/", `/upload/f_auto,q_auto,w_${width},c_fill,g_auto/`);
};

const FoodVisual = ({
  src,
  alt = "Pure Veg Dish",
  slug = "",
  className = "",
  compact = false,
  eager = false,
}) => {
  const [failed, setFailed] = useState(false);
  const theme = getVisualTheme(slug, alt);
  const Icon = theme.Icon;
  const optimizedSrc = optimizeCloudinaryUrl(src, compact ? 240 : 640);

  if (src && !failed) {
    return (
      <img
        src={optimizedSrc}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br ${theme.gradient} text-[#fff8ee] ${className}`}
    >
      {/* Decorative radial glow */}
      <div className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full bg-[#f8c28b]/25 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-black/30 blur-2xl" />

      {/* Subtle crest watermark */}
      <img
        src={logo}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute right-2 bottom-2 h-14 w-14 opacity-15 object-contain"
      />

      <div
        className={`relative z-10 flex items-center justify-center rounded-full border border-[#f8c28b]/40 ${theme.ring} backdrop-blur-sm ${
          compact ? "h-12 w-12" : "h-14 w-14 mb-2"
        }`}
      >
        <Icon className={compact ? "h-5 w-5 text-[#f8c28b]" : "h-6 w-6 text-[#f8c28b]"} />
      </div>

      {!compact && (
        <div className="relative z-10 px-3 pt-1 text-center">
          <p className="text-[9px] tracking-[0.18em] uppercase text-[#f8c28b]/90 sm:text-[10px]">
            {theme.tag}
          </p>
          <p className="mt-0.5 line-clamp-1 text-xs text-white/95 sm:text-sm">{alt}</p>
        </div>
      )}
    </div>
  );
};

export default FoodVisual;
