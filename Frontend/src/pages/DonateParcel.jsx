import React, { useEffect, useState } from "react";
import { Heart, ShieldCheck, CheckCircle2, AlertCircle } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

const DonateParcel = () => {
  const { user } = useAuth();
  const [packages, setPackages] = useState([]);
  const [selectedPkgId, setSelectedPkgId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [donorMessage, setDonorMessage] = useState("");
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  useEffect(() => {
    api
      .get("/api/donations/packages")
      .then((res) => {
        const list = res.data?.packages || [];
        setPackages(list);
        if (list.length > 0) setSelectedPkgId(list[0]._id);
      })
      .catch(() => {});

    if (user) {
      api
        .get("/api/donations/my")
        .then((res) => setHistory(res.data?.donations || []))
        .catch(() => {});
    }
  }, [user]);

  const selected = packages.find((p) => p._id === selectedPkgId) || null;
  const total = selected ? Math.round(selected.priceInr * quantity * 100) / 100 : 0;

  const handleDonate = async () => {
    if (!user) {
      setMsg({ type: "err", text: "Please login first to donate a food parcel." });
      return;
    }
    if (!selected) return;
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const { data } = await api.post("/api/donations", {
        packageId: selected._id,
        quantity,
        isAnonymous,
        donorMessage,
      });
      if (data?.razorpay && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: data.razorpay.keyId,
          amount: data.razorpay.amount,
          currency: data.razorpay.currency,
          name: "RG Biryani King — Donate a Parcel",
          description: `${quantity}x ${selected.name}`,
          order_id: data.razorpay.orderId,
          handler: async (resp) => {
            try {
              const vRes = await api.post("/api/donations/verify-payment", {
                donationId: data.donation._id,
                ...resp,
              });
              setMsg({ type: "ok", text: vRes.data?.message || "Thank you for your donation!" });
              const hRes = await api.get("/api/donations/my");
              setHistory(hRes.data?.donations || []);
            } catch (vErr) {
              setMsg({ type: "err", text: vErr.userMessage || "Payment verification failed." });
            }
          },
          modal: { ondismiss: () => setMsg({ type: "err", text: "Payment cancelled." }) },
        });
        rzp.open();
      } else {
        setMsg({ type: "err", text: "Razorpay checkout is unavailable right now." });
      }
    } catch (err) {
      setMsg({ type: "err", text: err?.userMessage || "Could not create donation." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-5xl px-4 pt-28 pb-24 sm:px-6 sm:pt-32">
        <div className="rounded-3xl bg-gradient-to-br from-[#4a070d] via-[#790d16] to-[#5a0a11] p-7 text-white shadow-xl sm:p-10">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest text-[#f8c28b] uppercase">
            <Heart className="h-4 w-4 fill-current" /> Share a Pure Veg Meal
          </p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Donate a Parcel</h1>
          <p className="mt-2 max-w-xl text-sm text-white/85">
            Sponsor fresh, hygienic, 100% pure vegetarian meals prepared in our kitchens. Receive a separate donation receipt and approved privacy-safe delivery proof video when delivered.
          </p>
        </div>

        {msg.text && (
          <div
            className={`mt-5 flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium ${
              msg.type === "ok"
                ? "border-[#15803d]/25 bg-[#f0fdf4] text-[#15803d]"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {msg.type === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            {msg.text}
          </div>
        )}

        <section className="mt-7 rounded-3xl border border-[#790d16]/12 bg-white/95 p-6 shadow-sm">
          <h2 className="text-lg font-bold text-[#790d16]">Choose a Donation Parcel</h2>
          {packages.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-[#790d16]/20 py-10 text-center text-sm text-[#6b5a54]">
              Donation parcel options are being configured by Central Admin. Please check back shortly.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {packages.map((p) => (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => setSelectedPkgId(p._id)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      selectedPkgId === p._id
                        ? "border-[#790d16] bg-[#fff5f3] ring-2 ring-[#790d16]/15"
                        : "border-[#790d16]/12 bg-white hover:border-[#790d16]/35"
                    }`}
                  >
                    <p className="font-bold text-[#790d16]">{p.name}</p>
                    <p className="mt-1 text-xs text-[#6b5a54]">{p.contents}</p>
                    <p className="mt-2 text-lg font-bold text-[#15803d]">₹{p.priceInr} / parcel</p>
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-medium">
                  <span>Number of Parcels</span>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2 text-sm"
                  />
                </label>
                <label className="flex items-center gap-2 pt-5 text-xs font-medium text-[#241916]">
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => setIsAnonymous(e.target.checked)}
                    className="accent-[#790d16]"
                  />
                  Donate anonymously (hide my name on receipt)
                </label>
              </div>

              <textarea
                rows={2}
                placeholder="Optional personal message..."
                value={donorMessage}
                onChange={(e) => setDonorMessage(e.target.value)}
                className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2 text-sm"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#790d16]/10 pt-4">
                <div>
                  <p className="text-xs text-[#6b5a54]">Total Donation Amount</p>
                  <p className="text-2xl font-bold text-[#790d16]">₹{total.toFixed(2)}</p>
                </div>
                <button
                  type="button"
                  disabled={busy || !selected}
                  onClick={handleDonate}
                  className="inline-flex items-center gap-2 rounded-full bg-[#15803d] px-6 py-3 text-sm font-bold text-white hover:bg-[#166534] disabled:opacity-60"
                >
                  <Heart className="h-4 w-4" />
                  {busy ? "Processing..." : `Donate ₹${total.toFixed(2)} via Razorpay`}
                </button>
              </div>

              <p className="flex items-center gap-1.5 text-[11px] text-[#6b5a54]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#15803d]" />
                Donation receipts are separate from food order tax invoices. Videos are shared only after privacy consent and admin approval.
              </p>
            </div>
          )}
        </section>

        {user && history.length > 0 && (
          <section className="mt-8 rounded-3xl border border-[#790d16]/12 bg-white/95 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-[#790d16]">Your Donation History</h2>
            <div className="mt-4 space-y-3">
              {history.map((d) => (
                <div key={d._id} className="rounded-2xl border border-[#790d16]/12 bg-[#fffaf6] p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#790d16]">{d.donationId} • Receipt {d.receiptNumber}</span>
                    <span className="rounded-full bg-[#15803d]/12 px-2.5 py-0.5 font-bold text-[#15803d]">{d.status}</span>
                  </div>
                  <p className="mt-1 text-[#241916]">{d.quantity}× {d.packageName} — ₹{d.totalAmountInr}</p>
                  {d.approvedProof?.videoUrl && (
                    <div className="mt-3">
                      <p className="font-semibold text-[#15803d]">Your donated parcel has been delivered! ❤️ Thank you for spreading happiness.</p>
                      <video controls src={d.approvedProof.videoUrl} className="mt-2 max-h-60 w-full rounded-xl bg-black" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default DonateParcel;
