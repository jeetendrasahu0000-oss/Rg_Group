# RG Biryani King

**100% Pure Vegetarian Food Ordering, Multi-Outlet Restaurant Management & Live Delivery Platform**

Built on the **MERN stack** (`React 19`, `Vite`, `Tailwind CSS v4`, `Node.js`, `Express 5`, `Local MongoDB / Mongoose`, `Socket.IO`) with automatic location-based 5-outlet routing, real-time GPS rider tracking, Razorpay payments, APITxT SMS OTP + Google OAuth, admin order alerts with sound, and the **RG AI Food Assistant**.

---

## Project Structure

```
Rg_Group/
├── Frontend/                  # React + Vite + Tailwind CSS v4 (Pure Veg royal UI)
│   ├── public/                # favicon.png (preserved)
│   └── src/
│       ├── assets/            # logo.png & fonts/Dafora.ttf (preserved)
│       ├── components/        # Header, Footer, LocationPicker, reusable UI
│       ├── context/           # LocationContext (Auth, Cart, Socket planned)
│       ├── features/          # Feature modules (menu, cart, tracking, admin, rider, ai)
│       ├── hooks/             # Custom React hooks
│       ├── layouts/           # Customer, Admin, Delivery Partner layouts
│       ├── pages/             # Route pages
│       ├── services/          # API client, socket client, locationService
│       ├── store/             # State management
│       └── utils/             # Helpers, formatters, constants
│
├── Backend/                   # Node.js + Express 5 + Socket.IO + Mongoose + SQLite (legacy)
│   ├── config/                # db.js (legacy SQLite), mongo.js, env.js, cloudinary.js
│   ├── controllers/           # Route controllers
│   ├── database/              # Local SQLite database (gitignored)
│   ├── middleware/            # Auth, RBAC, upload, security, error handling
│   ├── models/                # Legacy SQLite models + models/mongo/ (19 Mongoose schemas)
│   ├── routes/                # Express REST API routes
│   ├── services/              # External integrations (APITxT, Razorpay, AI, Maps, Email)
│   ├── sockets/               # Socket.IO server, auth & room handlers
│   ├── utils/                 # jwt, otp, apiResponse, logger
│   └── validators/            # Input validation schemas
│
├── .env.example               # Documented environment variable template
├── .gitignore                 # Excludes secrets, DBs, node_modules, builds
└── README.md
```

---

## Branding & Preserved Assets

- **Colors**: Royal Maroon `#790d16`, Dark Maroon `#5a0a11`, Golden/Peach `#f8c28b`, Fresh Green (Pure Veg badge), Cream `#fff5f3` → `#fdeee6` → `#fffdf8`
- **Typography**: `Dafora` (`Frontend/src/assets/fonts/Dafora.ttf`)
- **Logo**: `Frontend/src/assets/logo.png` and `Frontend/public/favicon.png`
- **Existing working code preserved**: SQLite legacy auth (`authController.js`, `userModel.js`, `otpModel.js`, `database/rg_biryani.db`), Cloudinary upload (`uploadController.js`), `Header.jsx`, `Footer.jsx`, `LocationPicker.jsx`, `Login.jsx`, `Profile.jsx`.

---

## Free vs Paid Services

| Service | Tier | Notes |
| --- | --- | --- |
| MongoDB Community Server | Free (Local) | Primary database (`mongodb://127.0.0.1:27017/rg_biryani_king`) |
| Cloudinary | Free tier | Product & profile image hosting |
| Google OAuth | Free | Customer sign-in |
| LocationIQ | Free tier (5,000 req/day) | Geocoding & autocomplete (Nominatim fallback for local dev only) |
| Gemini API | Free tier available | Backend-only RG AI Food Assistant |
| Web Push (VAPID) | Free | Browser push notifications |
| APITxT SMS OTP | Paid per SMS | OTP delivery |
| Google Maps API | Paid (monthly free credit) | Optional upgrade over LocationIQ/Leaflet |
| Razorpay | Free in Test Mode | Live payments incur gateway transaction fees |

---

## Quick Start

### 1. Backend
```powershell
cd Backend
npm install
# Ensure Backend/.env is configured (see .env.example)
npm run dev
```

### 2. Frontend
```powershell
cd Frontend
npm install
# Ensure Frontend/.env is configured (see .env.example)
npm run dev
```

### 3. Verify Health
- Backend root: `http://localhost:5000/`
- Detailed health: `http://localhost:5000/api/health`
- Frontend: `http://localhost:5173/`

---

## Development Phases

1. **Phase 1**: Project inspection, architecture & foundation setup *(completed)*
2. **Phase 2**: Premium homepage, header, footer & navigation
3. **Phase 3**: Authentication (refresh tokens, RBAC) & customer profile
4. **Phase 4**: Menu, categories, products & debounced search
5. **Phase 5**: Cart & checkout
6. **Phase 6**: Five-outlet management & auto location-based routing
7. **Phase 7**: Order management & status lifecycle
8. **Phase 8**: Razorpay & COD payment integration with backend signature verification
9. **Phase 9**: Delivery partner dashboard
10. **Phase 10**: Socket.IO real-time notifications & admin sound alerts
11. **Phase 11**: Maps & live GPS order tracking
12. **Phase 12**: Admin dashboard & analytics
13. **Phase 13**: Offers, coupons, loyalty & rewards
14. **Phase 14**: RG AI Food Assistant (Customer & Admin AI)
15. **Phase 15**: Testing, security hardening & production deployment
