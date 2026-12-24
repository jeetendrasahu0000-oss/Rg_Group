import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";

import { LocationProvider } from "./context/LocationContext";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { WishlistProvider } from "./context/WishlistContext";
import ProtectedRoute from "./components/ProtectedRoute";
import ErrorBoundary from "./components/ErrorBoundary";

// Keep Home eager for fast initial landing render
import Home from "./pages/Home";

// Route-based code splitting (React.lazy) for all secondary & dashboard routes
const Login = lazy(() => import("./pages/auth/Login"));
const Profile = lazy(() => import("./pages/Profile"));
const Menu = lazy(() => import("./pages/Menu"));
const ProductDetails = lazy(() => import("./pages/ProductDetails"));
const Cart = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const OrderConfirmation = lazy(() => import("./pages/OrderConfirmation"));
const OrderTracking = lazy(() => import("./pages/OrderTracking"));
const DeliveryDashboard = lazy(() => import("./pages/DeliveryDashboard"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AdminCatalog = lazy(() => import("./pages/AdminCatalog"));
const AdminCms = lazy(() => import("./pages/AdminCms"));
const Support = lazy(() => import("./pages/Support"));
const Offers = lazy(() => import("./pages/Offers"));
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const Franchise = lazy(() => import("./pages/Franchise"));
const Faq = lazy(() => import("./pages/Faq"));
const LegalPage = lazy(() => import("./pages/LegalPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const InvoiceView = lazy(() => import("./pages/InvoiceView"));
const DonateParcel = lazy(() => import("./pages/DonateParcel"));
const AiAssistantWidget = lazy(() => import("./components/AiAssistantWidget"));
const PwaInstallPrompt = lazy(() => import("./components/PwaInstallPrompt"));

const RouteFallback = () => (
  <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#fff5f3] via-[#fdeee6] to-[#fffdf8]">
    <div className="flex flex-col items-center gap-3">
      <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#790d16]/20 border-t-[#790d16]" />
      <p className="text-xs font-medium text-[#790d16]">Loading RG Biryani King...</p>
    </div>
  </div>
);

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <LocationProvider>
            <WishlistProvider>
              <CartProvider>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  {/* Public Routes */}
                  <Route path="/" element={<Home />} />
                  <Route path="/menu" element={<Menu />} />
                  <Route path="/product/:slug" element={<ProductDetails />} />
                  <Route path="/cart" element={<Cart />} />
                  <Route path="/offers" element={<Offers />} />
                  <Route path="/about" element={<About />} />
                  <Route path="/contact" element={<Contact />} />
                  <Route path="/franchise" element={<Franchise />} />
                  <Route path="/donate" element={<DonateParcel />} />
                  <Route path="/faq" element={<Faq />} />
                  <Route path="/privacy-policy" element={<LegalPage type="privacy" />} />
                  <Route path="/terms" element={<LegalPage type="terms" />} />
                  <Route path="/refund-policy" element={<LegalPage type="refund" />} />
                  <Route path="/shipping-policy" element={<LegalPage type="shipping" />} />
                  <Route path="/disclaimer" element={<LegalPage type="disclaimer" />} />
                  <Route path="/cookie-policy" element={<LegalPage type="cookie" />} />
                  <Route path="/return-policy" element={<LegalPage type="return-policy" />} />
                  <Route path="/payment-policy" element={<LegalPage type="payment-policy" />} />
                  <Route path="/loyalty-terms" element={<LegalPage type="loyalty-terms" />} />
                  <Route path="/coupon-terms" element={<LegalPage type="coupon-terms" />} />
                  <Route path="/accessibility" element={<LegalPage type="accessibility" />} />
                  <Route path="/support-policy" element={<LegalPage type="support-policy" />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/admin/login" element={<Login adminMode />} />

                  {/* Protected Customer Routes */}
                  <Route
                    path="/orders"
                    element={
                      <ProtectedRoute>
                        <Profile />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/checkout"
                    element={
                      <ProtectedRoute>
                        <Checkout />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/order-confirmation/:orderNumber"
                    element={
                      <ProtectedRoute>
                        <OrderConfirmation />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/orders/:id/track"
                    element={
                      <ProtectedRoute>
                        <OrderTracking />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute>
                        <Profile />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/support"
                    element={
                      <ProtectedRoute>
                        <Support />
                      </ProtectedRoute>
                    }
                  />

                  {/* Shadowfax-only delivery: legacy /delivery redirects into Central Admin Shadowfax 360 */}
                  <Route
                    path="/delivery"
                    element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin", "outlet_manager"]}>
                        <AdminDashboard initialSection="shipments" />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected Admin & Super Admin Routes (no /admin/* URL ever hits customer 404) */}
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin", "outlet_manager"]}>
                        <AdminDashboard initialSection="dashboard" />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/dashboard"
                    element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin", "outlet_manager"]}>
                        <AdminDashboard initialSection="dashboard" />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/orders"
                    element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin", "outlet_manager"]}>
                        <AdminDashboard initialSection="orders" />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/outlets"
                    element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin", "outlet_manager"]}>
                        <AdminDashboard initialSection="outlets" />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/cms"
                    element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                        <AdminDashboard initialSection="cms" />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/menu"
                    element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin", "outlet_manager"]}>
                        <AdminDashboard initialSection="menu" />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/invoice/:id"
                    element={
                      <ProtectedRoute>
                        <InvoiceView />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/invoice/:id"
                    element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin", "outlet_manager"]}>
                        <InvoiceView />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/*"
                    element={
                      <ProtectedRoute allowedRoles={["admin", "super_admin", "outlet_manager"]}>
                        <AdminDashboard initialSection="dashboard" />
                      </ProtectedRoute>
                    }
                  />

                  {/* Fallback 404 */}
                  <Route path="*" element={<NotFound />} />
                </Routes>
                <AiAssistantWidget />
                <PwaInstallPrompt />
              </Suspense>
            </CartProvider>
            </WishlistProvider>
          </LocationProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
