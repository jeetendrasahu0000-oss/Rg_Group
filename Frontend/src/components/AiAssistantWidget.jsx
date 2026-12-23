import React, { useState } from "react";
import { Sparkles, X, Send, ShoppingBag, Check } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../services/api";
import { useCart } from "../context/CartContext";
import PureVegBadge from "./home/PureVegBadge";

const QUICK_PROMPTS = [
  "Under ₹250",
  "Mild & creamy biryani",
  "Spicy biryani",
  "Best veg thali",
  "Cold lassi",
];

const AiAssistantWidget = () => {
  const { addItem } = useCart();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState("");
  const [addedId, setAddedId] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Namaste! Tell me your mood, budget or spice preference and I'll recommend 100% Pure Veg dishes from our live menu.",
      products: [],
    },
  ]);

  const ask = async (promptText) => {
    const text = String(promptText || input).trim();
    if (!text || loading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", text }]);
    setLoading(true);

    try {
      const { data } = await api.post("/api/ai/recommend", { message: text });
      const a = data.assistant || {};
      setMode(a.mode || "");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: a.reply || "Here are my top picks from our menu!",
          products: a.recommendations || [],
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: err.userMessage || "Could not reach the assistant right now.",
          products: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleAddConfirmed = async (product) => {
    await addItem({
      productId: product._id,
      slug: product.slug,
      name: product.name,
      image: product.image || "",
      unitPrice: product.effectivePrice ?? product.price,
      quantity: 1,
    });
    setAddedId(product._id);
    setTimeout(() => setAddedId(null), 1800);
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open RG AI Food Assistant"
          className="fixed bottom-24 right-3 z-40 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#790d16] to-[#5a0a11] px-3.5 py-2.5 text-xs font-medium text-[#f8c28b] shadow-[0_12px_32px_rgba(121,13,22,0.38)] transition hover:-translate-y-0.5 lg:bottom-6 lg:right-6"
        >
          <Sparkles className="h-4 w-4" />
          <span className="hidden sm:inline">Ask RG AI</span>
        </button>
      )}

      {open && (
        <div className="fixed bottom-24 right-3 z-50 flex h-[500px] w-[min(370px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border border-[#790d16]/20 bg-white shadow-2xl lg:bottom-6 lg:right-6">
          <div className="flex items-center justify-between bg-gradient-to-r from-[#790d16] to-[#5a0a11] px-4 py-3.5 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#f8c28b]" />
              <div>
                <p className="text-sm font-semibold">RG AI Food Assistant</p>
                <p className="text-[10px] text-[#f8c28b]/90">
                  {mode === "gemini-live" ? "Live Gemini AI" : "Pure Veg Menu Discovery"}
                </p>
              </div>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close assistant">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#fffaf5] p-3.5">
            {messages.map((m, idx) => (
              <div key={idx} className={m.role === "user" ? "flex justify-end" : "space-y-2"}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#790d16] text-white"
                      : "border border-[#790d16]/10 bg-white text-[#33221c] shadow-xs"
                  }`}
                >
                  {m.text}
                </div>

                {m.products?.length > 0 && (
                  <div className="space-y-2 pl-1">
                    {m.products.map((p) => (
                      <div key={p._id} className="flex items-center justify-between gap-2 rounded-xl border border-[#790d16]/12 bg-white p-2.5 text-xs shadow-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <PureVegBadge size="sm" />
                            <Link to={`/product/${p.slug}`} onClick={() => setOpen(false)} className="truncate font-semibold text-[#33221c] hover:text-[#790d16]">
                              {p.name}
                            </Link>
                          </div>
                          <p className="text-[11px] text-[#790d16]">₹{p.effectivePrice} • {p.spiceLevel}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddConfirmed(p)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#790d16] px-2.5 py-1 text-[10px] font-medium text-white hover:bg-[#5a0a11]"
                        >
                          {addedId === p._id ? <Check className="h-3 w-3" /> : <ShoppingBag className="h-3 w-3" />}
                          {addedId === p._id ? "Added" : "Add"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && <p className="text-xs text-[#790d16]/70">Finding the best Pure Veg picks...</p>}
          </div>

          <div className="border-t border-[#790d16]/10 bg-white p-2.5">
            <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto pb-1">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => ask(q)}
                  className="shrink-0 rounded-full border border-[#790d16]/15 bg-[#fff5f3] px-2.5 py-1 text-[10px] text-[#790d16]"
                >
                  {q}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask(input);
              }}
              className="flex items-center gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask for veg biryani, budget, spice..."
                className="flex-1 rounded-full border border-[#790d16]/15 px-3.5 py-2 text-xs focus:border-[#790d16] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#790d16] text-white"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default AiAssistantWidget;
