import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";

const HeroBannerCarousel = ({ banners = [] }) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (banners.length <= 1) return undefined;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % banners.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [banners.length]);

  if (!banners.length) return null;
  const active = banners[index % banners.length];
  const isExternal = /^https?:\/\//i.test(active.buttonLink || "");

  return (
    <section className="relative pt-28 pb-6 sm:pt-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[2rem] border border-[#f8c28b]/50 bg-gradient-to-br from-[#4a070d] via-[#790d16] to-[#5a0a11] shadow-[0_24px_60px_rgba(121,13,22,0.22)]">
          {/* Separate desktop & mobile responsive banner images */}
          {active.desktopImage && (
            <img
              src={active.desktopImage}
              alt={active.title}
              className="hidden h-[380px] w-full object-cover md:block lg:h-[440px]"
            />
          )}
          {(active.mobileImage || active.desktopImage) && (
            <img
              src={active.mobileImage || active.desktopImage}
              alt={active.title}
              className="block h-[300px] w-full object-cover md:hidden"
            />
          )}

          {/* Readability gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#2c0407]/90 via-[#4a070d]/60 to-transparent" />

          {/* Slide content */}
          <div className="absolute inset-0 flex items-center px-6 sm:px-10 lg:px-14">
            <div className="max-w-xl text-white">
              {active.badgeText && (
                <span className="inline-block rounded-full border border-[#f8c28b]/40 bg-black/25 px-3 py-1 text-[11px] font-medium tracking-widest uppercase text-[#f8c28b] backdrop-blur-sm">
                  {active.badgeText}
                </span>
              )}
              <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                {active.title}
              </h1>
              {active.subtitle && (
                <p className="mt-2.5 text-sm leading-relaxed text-white/85 sm:text-base">
                  {active.subtitle}
                </p>
              )}
              {active.buttonText &&
                (isExternal ? (
                  <a
                    href={active.buttonLink}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#f8c28b] px-6 py-2.5 text-sm font-medium text-[#4a070d] shadow-md transition hover:bg-white"
                  >
                    {active.buttonText} <ArrowRight className="h-4 w-4" />
                  </a>
                ) : (
                  <Link
                    to={active.buttonLink || "/menu"}
                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#f8c28b] px-6 py-2.5 text-sm font-medium text-[#4a070d] shadow-md transition hover:bg-white"
                  >
                    {active.buttonText} <ArrowRight className="h-4 w-4" />
                  </Link>
                ))}
            </div>
          </div>

          {/* Arrows & Dots when multiple slides active */}
          {banners.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIndex((i) => (i - 1 + banners.length) % banners.length)}
                aria-label="Previous slide"
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/35 p-2 text-white backdrop-blur-sm transition hover:bg-black/60"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setIndex((i) => (i + 1) % banners.length)}
                aria-label="Next slide"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/35 p-2 text-white backdrop-blur-sm transition hover:bg-black/60"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
              <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
                {banners.map((b, i) => (
                  <button
                    key={b._id || i}
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`Go to slide ${i + 1}`}
                    className={`h-2 rounded-full transition-all ${
                      i === index ? "w-6 bg-[#f8c28b]" : "w-2 bg-white/50"
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

export default HeroBannerCarousel;
