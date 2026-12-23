import React, { useEffect, useState } from "react";
import { useParams, useLocation, Link } from "react-router-dom";
import { CheckCircle2, MapPin, Package, ArrowRight } from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import InvoiceActions from "../components/InvoiceActions";
import api from "../services/api";

const OrderConfirmation = () => {
  const { orderNumber } = useParams();
  const routeState = useLocation().state || {};
  const [order, setOrder] = useState(routeState.order || null);
  const [loading, setLoading] = useState(!routeState.order);

  useEffect(() => {
    if (order) return;
    api
      .get(`/api/orders/${orderNumber}`)
      .then(({ data }) => setOrder(data.order))
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [orderNumber, order]);

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-2xl px-4 pt-36 pb-24">
        <div className="rounded-[2rem] border border-[#15803d]/20 bg-white/95 p-8 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#15803d]/12 text-[#15803d]">
            <CheckCircle2 className="h-9 w-9" />
          </div>

          <p className="text-xs font-medium tracking-widest uppercase text-[#15803d]">
            Order Confirmed
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-[#33221c]">
            Thank You for Ordering!
          </h1>
          <p className="mt-2 text-sm text-[#33221c]/65">
            Order Number: <strong className="text-[#790d16]">#{orderNumber}</strong>
          </p>

          {loading ? (
            <p className="mt-6 text-xs text-[#33221c]/55">Loading order details...</p>
          ) : order ? (
            <div className="mt-6 space-y-4 rounded-2xl border border-[#790d16]/10 bg-[#fffaf5] p-5 text-left text-sm">
              <div className="flex flex-wrap justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1 text-[#790d16]">
                  <MapPin className="h-3.5 w-3.5" />
                  Kitchen: {order.outletId?.area || routeState.outlet?.area || "RG Kitchen"}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-[#15803d]">
                  <Package className="h-3.5 w-3.5" /> {order.status}
                </span>
              </div>

              <div className="space-y-1.5 border-t border-[#790d16]/10 pt-3 text-xs">
                {(order.items || []).map((item, i) => (
                  <div key={i} className="flex justify-between">
                    <span>
                      {item.quantity}× {item.name}
                    </span>
                    <span className="font-medium">₹{item.lineTotal}</span>
                  </div>
                ))}
              </div>

              <div className="flex justify-between border-t border-[#790d16]/10 pt-3 text-base font-semibold">
                <span>Total ({order.paymentMethod})</span>
                <span className="text-[#790d16]">₹{order.pricing?.grandTotal}</span>
              </div>
            </div>
          ) : null}

          <div className="mt-5 flex justify-center">
            <InvoiceActions idOrOrderNumber={orderNumber} grandTotal={order?.pricing?.grandTotal} />
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              to={`/orders/${orderNumber}/track`}
              className="rounded-full bg-[#15803d] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#166534]"
            >
              Track Live Order
            </Link>
            <Link
              to="/profile"
              className="rounded-full bg-[#790d16] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#5a0a11]"
            >
              View My Orders
            </Link>
            <Link
              to="/menu"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#790d16]/25 bg-white px-6 py-2.5 text-sm font-medium text-[#790d16]"
            >
              Order More <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default OrderConfirmation;
