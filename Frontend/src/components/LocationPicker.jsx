import React, { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  MapPin,
  LocateFixed,
  ChevronDown,
  X,
  Search,
  Loader2,
} from "lucide-react";

import { useLocationContext } from "../context/LocationContext";
import {
  searchPlaces,
  CAN_AUTOCOMPLETE,
  PROVIDER,
} from "../services/locationService";

const MAROON = "#790d16";

const quality = (m) =>
  m <= 50
    ? { text: "Exact", cls: "bg-green-100 text-green-800" }
    : m <= 300
    ? { text: "Approx.", cls: "bg-amber-100 text-amber-800" }
    : { text: "Rough", cls: "bg-red-100 text-red-700" };

/* ================= TRIGGER (header me dikhne wala) ================= */

const Trigger = ({ variant, onClick }) => {
  const { place, status } = useLocationContext();
  const busy = status === "locating" || status === "resolving";
  const label = place?.label || (busy ? "Finding location…" : "Set location");

  if (variant === "strip") {
    return (
      <button
        onClick={onClick}
        className="flex w-full items-center gap-2.5 text-left"
        aria-label="Change delivery location"
      >
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
          style={{ background: MAROON }}
        >
          {busy ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <MapPin size={16} />
          )}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-[10px] font-semibold text-[#33221c]/60">
            Deliver to
          </span>
          <span className="block truncate text-sm font-bold text-[#33221c]">
            {label}
          </span>
        </span>
        <ChevronDown size={18} className="shrink-0 text-[#790d16]" />
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      aria-label="Change delivery location"
      className="flex max-w-[150px] items-center gap-2 rounded-full border border-white/70 bg-white/50 px-3 py-2 text-sm font-semibold text-[#33221c] transition hover:bg-white/90 2xl:max-w-[230px]"
    >
      {busy ? (
        <Loader2 size={16} className="shrink-0 animate-spin text-[#790d16]" />
      ) : (
        <MapPin size={16} className="shrink-0 text-[#790d16]" />
      )}
      <span className="truncate">{label}</span>
      <ChevronDown size={14} className="shrink-0 text-[#790d16]" />
    </button>
  );
};

/* ================= SHEET (location chunne wali window) ================= */

const Sheet = ({ onClose }) => {
  const { place, status, accuracy, error, detectLocation, selectPlace, location } =
    useLocationContext();

  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);

  const near = place || location;
  const nearLat = near?.latitude;
  const nearLon = near?.longitude;
  const locating = status === "locating";
  const resolving = status === "resolving";

  // scroll lock + Esc se band
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const doSearch = useCallback(
    async (text, signal) => {
      setSearching(true);
      setSearchError(null);
      try {
        const list = await searchPlaces(text, {
          near: { latitude: nearLat, longitude: nearLon },
          signal,
        });
        if (signal.aborted) return;
        setResults(list);
        if (!list.length) setSearchError("Is naam se koi jagah nahi mili.");
      } catch (e) {
        if (!signal.aborted) setSearchError(e.message);
      } finally {
        if (!signal.aborted) setSearching(false);
      }
    },
    [nearLat, nearLon]
  );

  // key ho to type karte hi suggestions (debounced)
  useEffect(() => {
    if (!CAN_AUTOCOMPLETE) return;
    if (q.trim().length < 3) {
      setResults([]);
      setSearchError(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => doSearch(q.trim(), ctrl.signal), 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, doSearch]);

  const onSubmit = (e) => {
    e.preventDefault();
    if (q.trim().length >= 3) doSearch(q.trim(), new AbortController().signal);
  };

  const choose = (p) => {
    selectPlace(p);
    onClose();
  };

  const isGps = place?.source === "gps";
  const qual = isGps && place.accuracy != null ? quality(place.accuracy) : null;

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4">
      <button
        className="absolute inset-0 h-full w-full bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-label="Close"
      />

      <div className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] border border-white/60 bg-[#fff5f3]/90 shadow-2xl backdrop-blur-2xl sm:max-w-md sm:rounded-[28px]">
        {/* header */}
        <div className="flex items-center justify-between px-5 pb-2 pt-5">
          <h2 className="text-lg font-extrabold text-[#790d16]">
            Delivery location
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[#790d16]"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4 px-5 pb-6">
          {/* current location card */}
          <div className="rounded-2xl border border-white/70 bg-white/70 p-4">
            <div className="flex items-start gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                style={{ background: MAROON }}
              >
                {locating || resolving ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <MapPin size={20} />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-[#33221c]/60">
                  Current location
                </p>
                <p className="truncate text-base font-bold text-[#790d16]">
                  {place?.label ||
                    (locating
                      ? "Finding exact spot…"
                      : resolving
                      ? "Finding colony name…"
                      : "Not set")}
                </p>
                {place?.fullAddress && (
                  <p className="mt-0.5 line-clamp-2 text-xs text-[#33221c]/70">
                    {place.fullAddress}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold">
              {locating && (
                <span className="rounded-full bg-blue-100 px-2.5 py-1 text-blue-800">
                  Improving accuracy… {accuracy != null ? `±${accuracy} m` : ""}
                </span>
              )}
              {!locating && qual && (
                <span className={`rounded-full px-2.5 py-1 ${qual.cls}`}>
                  GPS ±{place.accuracy} m · {qual.text}
                </span>
              )}
              {place?.source === "manual" && (
                <span className="rounded-full bg-green-100 px-2.5 py-1 text-green-800">
                  Selected by you
                </span>
              )}
            </div>

            {isGps && place.accuracy > 300 && !locating && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                Laptop / desktop me GPS nahi hota, isliye location door ki aa
                sakti hai. Neeche apni colony search karke sahi wali chuno.
              </p>
            )}
          </div>

          {error && !locating && (
            <p className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          {/* detect button */}
          <button
            onClick={detectLocation}
            disabled={locating}
            className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white shadow-lg transition active:scale-[0.98] disabled:opacity-70"
            style={{
              background: `linear-gradient(135deg, ${MAROON}, #5a0a11)`,
            }}
          >
            {locating ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <LocateFixed size={18} />
            )}
            {locating ? "Detecting…" : "Use my current location"}
          </button>

          {/* divider */}
          <div className="flex items-center gap-3 text-xs font-semibold text-[#33221c]/50">
            <span className="h-px flex-1 bg-[#33221c]/10" />
            or search your colony
            <span className="h-px flex-1 bg-[#33221c]/10" />
          </div>

          {/* search */}
          <form onSubmit={onSubmit}>
            <div className="flex items-center gap-3 rounded-2xl border border-white/70 bg-white/80 px-4 py-3">
              <Search size={19} className="shrink-0 text-[#790d16]" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="e.g. Nanak Nagar, Sagar"
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#33221c]/40"
              />
              {searching ? (
                <Loader2 size={18} className="animate-spin text-[#790d16]" />
              ) : (
                q && (
                  <button
                    type="button"
                    onClick={() => setQ("")}
                    aria-label="Clear"
                    className="text-[#33221c]/60"
                  >
                    <X size={18} />
                  </button>
                )
              )}
            </div>
            {!CAN_AUTOCOMPLETE && (
              <p className="mt-1.5 px-1 text-[11px] text-[#33221c]/50">
                Naam likhkar Enter dabao.
              </p>
            )}
          </form>

          {searchError && (
            <p className="px-1 text-xs font-semibold text-[#790d16]">
              {searchError}
            </p>
          )}

          {results.length > 0 && (
            <ul className="overflow-hidden rounded-2xl border border-white/70 bg-white/70">
              {results.map((r, i) => (
                <li key={i}>
                  <button
                    onClick={() => choose(r)}
                    className="flex w-full items-start gap-3 border-b border-[#33221c]/5 px-4 py-3 text-left transition last:border-0 hover:bg-white"
                  >
                    <MapPin size={18} className="mt-0.5 shrink-0 text-[#790d16]" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-[#33221c]">
                        {r.label}
                      </span>
                      <span className="line-clamp-1 block text-xs text-[#33221c]/60">
                        {r.fullAddress}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* attribution (provider ke terms ke liye zaroori) */}
          <p className="pt-1 text-center text-[10px] text-[#33221c]/50">
            {PROVIDER === "locationiq" && (
              <>
                <a
                  href="https://locationiq.com"
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  Search by LocationIQ.com
                </a>
                {" · "}
              </>
            )}
            ©{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              OpenStreetMap contributors
            </a>
          </p>
        </div>
      </div>
    </div>
  );
};

/* ================= EXPORT ================= */

const LocationPicker = ({ variant = "pill" }) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <Trigger variant={variant} onClick={() => setOpen(true)} />
      {/* portal: header ke blur ke andar fixed element galat jagah aata hai */}
      {open && createPortal(<Sheet onClose={close} />, document.body)}
    </>
  );
};

export default LocationPicker;