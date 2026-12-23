import React, { useEffect, useState, useCallback } from "react";
import { RefreshCw, AlertCircle } from "lucide-react";
import { Link } from "react-router-dom";

import Header from "../components/Header";
import Footer from "../components/Footer";
import HeroSection from "../components/home/HeroSection";
import HeroBannerCarousel from "../components/home/HeroBannerCarousel";
import CategoryStrip from "../components/home/CategoryStrip";
import BestsellerSection from "../components/home/BestsellerSection";
import OffersSection from "../components/home/OffersSection";
import BiryaniCollections from "../components/home/BiryaniCollections";
import OutletsSection from "../components/home/OutletsSection";
import TestimonialsSection from "../components/home/TestimonialsSection";

import { useLocationContext } from "../context/LocationContext";
import { fetchHomeCatalog, fetchOutlets } from "../services/catalogService";
import api from "../services/api";

const Home = () => {
  const { place, location } = useLocationContext();

  const [catalog, setCatalog] = useState({
    categories: [],
    bestsellers: [],
    offers: [],
    upcomingOffers: [],
    outlets: [],
    testimonials: [],
    stats: {
      pureVegPercent: 100,
      outletCount: 5,
      categoryCount: 12,
      avgDeliveryMins: 28,
    },
  });
  const [cms, setCms] = useState({ heroBanners: [], sections: [], settings: null });
  const [nearestOutlet, setNearestOutlet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadHome = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [data, cmsRes] = await Promise.all([
        fetchHomeCatalog(),
        api.get("/api/cms/site").then((r) => r.data.site).catch(() => null),
      ]);

      setCatalog({
        categories: data?.categories || [],
        bestsellers: data?.bestsellers || [],
        offers: data?.offers || [],
        upcomingOffers: data?.upcomingOffers || [],
        outlets: data?.outlets || [],
        testimonials: data?.testimonials || [],
        stats: data?.stats || {
          pureVegPercent: 100,
          outletCount: 5,
          categoryCount: 12,
          avgDeliveryMins: 28,
        },
      });
      if (cmsRes) setCms(cmsRes);
    } catch (err) {
      setError(
        err.userMessage ||
          "Unable to load live menu from the backend right now."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  useEffect(() => {
    const lat = place?.latitude ?? location?.latitude;
    const lng = place?.longitude ?? location?.longitude;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setNearestOutlet(null);
      return;
    }

    let cancelled = false;
    fetchOutlets({ lat, lng })
      .then((res) => {
        if (cancelled) return;
        if (res?.outlets?.length) {
          setCatalog((prev) => ({ ...prev, outlets: res.outlets }));
        }
        setNearestOutlet(res?.nearestOutlet || null);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [place?.latitude, place?.longitude, location?.latitude, location?.longitude]);

  const hasUserLocation =
    Number.isFinite(place?.latitude ?? location?.latitude) &&
    Number.isFinite(place?.longitude ?? location?.longitude);

  const isVisible = (key) => {
    if (!cms.sections?.length) return true;
    const found = cms.sections.find((s) => s.key === key);
    return found ? found.isVisible !== false : true;
  };

  const announcement = cms.settings?.announcementBar;

  return (
    <div className="min-h-screen">
      <Header />

      <main>
        {isVisible("announcement") && announcement?.enabled && announcement?.text && (
          <div className="bg-[#790d16] pt-24 pb-2 text-center text-xs text-[#f8c28b] lg:pt-20">
            <Link to={announcement.link || "/menu"} className="hover:underline">
              {announcement.text}
            </Link>
          </div>
        )}

        {isVisible("hero") &&
          (cms.heroBanners?.length > 0 ? (
            <HeroBannerCarousel banners={cms.heroBanners} />
          ) : (
            <HeroSection stats={catalog.stats} nearestOutlet={nearestOutlet} />
          ))}

        {error && (
          <div className="mx-auto mb-4 max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#790d16]/20 bg-white/90 px-4 py-3 text-sm text-[#790d16] shadow-sm">
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </span>
              <button
                type="button"
                onClick={loadHome}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#790d16] px-4 py-1.5 text-xs text-white transition hover:bg-[#5a0a11]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          </div>
        )}

        {isVisible("categories") && (
          <CategoryStrip categories={catalog.categories} loading={loading} />
        )}
        {isVisible("offers") && (
          <OffersSection
            offers={catalog.offers}
            upcomingOffers={catalog.upcomingOffers}
          />
        )}
        {isVisible("bestsellers") && (
          <BestsellerSection products={catalog.bestsellers} loading={loading} />
        )}
        {isVisible("collections") && <BiryaniCollections />}
        {isVisible("outlets") && (
          <OutletsSection
            outlets={catalog.outlets}
            nearestOutlet={nearestOutlet}
            hasUserLocation={hasUserLocation}
          />
        )}
        {isVisible("testimonials") && (
          <TestimonialsSection testimonials={catalog.testimonials} />
        )}
      </main>

      <Footer />
    </div>
  );
};

export default Home;
