# RG Biryani King — Production HTTPS & PWA Readiness Guide

> **Note:** Replace `<YOUR_DOMAIN>` with your real verified production domain. Do **not** deploy publicly without owner authorization.

## 1. HTTPS Requirements for Web Push & PWA
- Web Push (`PushManager`) and `beforeinstallprompt` require a **Secure Context**:
  - Production: `https://<YOUR_DOMAIN>` with a valid TLS certificate (Let's Encrypt / Cloudflare / managed TLS).
  - Local development: `http://localhost:5173` or `http://127.0.0.1:5173` works without HTTPS on desktop browsers.
- Android Chrome **requires HTTPS** for Web Push permission outside `localhost`.

## 2. Service Worker Scope & Headers
- Unified Service Worker: `/sw.js` served at root with `scope: "/"`.
- Recommended response headers for `/sw.js` and `/manifest.webmanifest`:
  - `/sw.js`:
    - `Cache-Control: no-cache, no-store, must-revalidate`
    - `Service-Worker-Allowed: /`
    - `Content-Type: application/javascript; charset=utf-8`
  - `/manifest.webmanifest`:
    - `Content-Type: application/manifest+json; charset=utf-8`
    - `Cache-Control: public, max-age=3600`

## 3. Environment & Security Checklist
- Keep `VAPID_PRIVATE_KEY`, `SHADOWFAX_API_TOKEN`, `RAZORPAY_KEY_SECRET`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `MONGODB_URI` **exclusively in `Backend/.env`**.
- Only `VAPID_PUBLIC_KEY` is served via `/api/push/public-key` (admin) and `/api/customer-push/public-key` (customer).
- Ensure backend CORS `ALLOWED_ORIGINS` includes `https://<YOUR_DOMAIN>`.
- Ensure Google Cloud OAuth authorized JavaScript origins include `https://<YOUR_DOMAIN>`.

## 4. Platform Limitations to Expect
- **Android Chrome / Edge:** Full Web Push + `beforeinstallprompt` install banner supported over HTTPS (works when tab is closed).
- **Desktop Chrome / Edge / Firefox:** Full Web Push + install supported over HTTPS and `localhost`.
- **iOS Safari (16.4+):** Web Push **only works after the user installs the app** via *Share → Add to Home Screen*. `beforeinstallprompt` is not fired on iOS; the app shows an inline Safari guide instead.
- **Subscription Expiration:** `404` / `410` responses from push gateways automatically delete stale subscriptions in MongoDB (`AdminPushSubscription` & `CustomerPushSubscription`).

## 5. Offline & Reconnection Behavior
- Socket.IO automatically reconnects when connectivity returns.
- Admin order alerts remain strictly in MongoDB and re-sync on reconnect; customer notifications are persisted in `Notification` history even when push is muted or offline.
- Do not cache authenticated `/api/*` responses in Service Worker to prevent stale or cross-account data leaks.
