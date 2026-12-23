import React, { useEffect, useState, useRef } from "react";
import { useLocation } from "react-router-dom";
import { Download, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const REMIND_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function isStandaloneMode() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

function isIosSafari() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIOS && isSafari;
}

function isSuppressed(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return false;
    const { until = 0 } = JSON.parse(raw);
    return Date.now() < Number(until);
  } catch {
    return false;
  }
}

export default function PwaInstallPrompt() {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();

  const isAdminRoute = location.pathname.startsWith("/admin");
  const isAdminUser = ["admin", "super_admin"].includes(user?.role);

  // Role & route separation:
  // - Admin prompt ONLY on /admin (not /admin/login) after admin/super_admin login
  // - Customer prompt on public/customer routes for visitors AND logged-in customers (never admins)
  const isAdminLoginPage = location.pathname === "/admin/login";
  const mode =
    isAdminRoute && !isAdminLoginPage && isAuthenticated && isAdminUser
      ? "admin"
      : !isAdminRoute && !isAdminUser
      ? "customer"
      : null;

  const storageKey = mode === "admin" ? "rg_pwa_admin_dismiss" : "rg_pwa_customer_dismiss";

  const deferredRef = useRef(null);
  const [hasNativePrompt, setHasNativePrompt] = useState(false);
  const [showIosHint, setShowIosHint] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [hidden, setHidden] = useState(false);

  // Dynamically swap manifest link & register matching SW scope (root /sw.js preserved untouched)
  useEffect(() => {
    const manifestLink = document.querySelector('link[rel="manifest"]');
    if (manifestLink) {
      manifestLink.setAttribute(
        "href",
        isAdminRoute ? "/admin-manifest.webmanifest" : "/manifest.webmanifest"
      );
    }
    if (
      isAdminRoute &&
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      (window.isSecureContext ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1")
    ) {
      navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin/" }).catch(() => {});
    }
  }, [isAdminRoute]);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      deferredRef.current = e;
      setHasNativePrompt(true);
    };

    const onInstalled = () => {
      deferredRef.current = null;
      setHasNativePrompt(false);
      setShowIosHint(false);
      setManualOpen(false);
      setHidden(true);
    };

    const onManualCustomerTrigger = async () => {
      if (isAdminRoute || isStandaloneMode()) return;
      if (deferredRef.current) {
        try {
          deferredRef.current.prompt();
          await deferredRef.current.userChoice;
        } finally {
          deferredRef.current = null;
          setHasNativePrompt(false);
        }
      } else {
        setShowInstructions(true);
        setHidden(false);
        setManualOpen(true);
      }
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("rg-trigger-customer-install", onManualCustomerTrigger);

    if (isIosSafari()) {
      setShowIosHint(true);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("rg-trigger-customer-install", onManualCustomerTrigger);
    };
  }, [isAdminRoute]);

  useEffect(() => {
    if (!mode || isStandaloneMode()) {
      setHidden(true);
      return;
    }
    if (manualOpen) return;
    setHidden(isSuppressed(storageKey));
  }, [mode, storageKey, manualOpen]);

  const snooze = (ttlMs) => {
    setHidden(true);
    setManualOpen(false);
    setShowInstructions(false);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ until: Date.now() + ttlMs }));
    } catch {
      // ignore storage errors
    }
  };

  const handleInstall = async () => {
    if (deferredRef.current) {
      try {
        deferredRef.current.prompt();
        await deferredRef.current.userChoice;
      } finally {
        deferredRef.current = null;
        setHasNativePrompt(false);
      }
    } else {
      setShowInstructions(true);
    }
  };

  // Avoid covering checkout submit buttons unless manually triggered
  if (location.pathname === "/checkout" && !manualOpen) return null;
  if (!mode || isStandaloneMode() || hidden) return null;

  const isAdminCard = mode === "admin";
  const title = isAdminCard ? "Install RG Biryani King Admin" : "Install RG Biryani King App";
  const btnLabel = isAdminCard ? "Install Admin Dashboard" : "Install Customer App";
  const desc = isAdminCard
    ? "Open Central Admin Dashboard directly as a standalone app."
    : "Install our app for a faster and better food ordering experience.";

  return (
    <div
      role="dialog"
      aria-label={title}
      className={`fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md rounded-2xl border p-3.5 text-[#fff5f3] shadow-2xl sm:bottom-5 sm:left-auto sm:right-5 ${
        isAdminCard
          ? "border-[#e5c17d]/70 bg-[#4b080e]"
          : "border-[#e5c17d]/60 bg-[#790d16]"
      }`}
    >
      <div className="flex items-start gap-3">
        <img
          src="/pwa-192x192.png"
          alt={title}
          className="h-10 w-10 shrink-0 rounded-xl border border-[#e5c17d]/50 bg-[#fff5f3] object-cover"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold leading-tight">{title}</p>
          <p className="mt-0.5 text-[11px] leading-snug text-[#ffe8e2]">{desc}</p>

          {(showInstructions || showIosHint) && (
            <p className="mt-1.5 rounded-lg bg-black/20 px-2.5 py-1.5 text-[11px] leading-snug text-[#ffe8e2]">
              {showIosHint
                ? "On iPhone/iPad: tap the Share button, then choose 'Add to Home Screen'."
                : "Open your browser menu (⋮) and tap 'Install app' or 'Add to Home screen'."}
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleInstall}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-xl bg-[#e5c17d] px-3 py-1.5 text-xs font-extrabold text-[#4b080e] transition hover:bg-[#f0d295]"
            >
              <Download className="h-3.5 w-3.5" />
              {hasNativePrompt ? btnLabel : "How to Install"}
            </button>
            <button
              type="button"
              onClick={() => snooze(REMIND_TTL_MS)}
              className="min-h-[32px] rounded-lg border border-white/25 px-2.5 py-1 text-[11px] font-medium text-[#ffe8e2] hover:bg-white/10"
            >
              Remind Me Later
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => snooze(DISMISS_TTL_MS)}
          aria-label="Dismiss install prompt"
          className="shrink-0 rounded-lg p-1 text-[#ffe8e2]/80 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
