import React, { useEffect, useState, useCallback } from "react";
import { Headset, Send, Plus, CheckCircle2 } from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../services/api";

const Support = ({ embedded = false }) => {
  const [tickets, setTickets] = useState([]);
  const [active, setActive] = useState(null);
  const [reply, setReply] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ subject: "", category: "ORDER_ISSUE", description: "" });
  const [notice, setNotice] = useState("");

  const loadTickets = useCallback(async () => {
    try {
      const { data } = await api.get("/api/support/tickets/my");
      setTickets(data.tickets || []);
    } catch {
      setTickets([]);
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const { data } = await api.post("/api/support/tickets", form);
    setForm({ subject: "", category: "ORDER_ISSUE", description: "" });
    setShowNew(false);
    setActive(data.ticket);
    setNotice("Support ticket created!");
    loadTickets();
  };

  const handleReply = async (e) => {
    e.preventDefault();
    if (!active || !reply.trim()) return;
    const { data } = await api.post(`/api/support/tickets/${active._id}/reply`, { text: reply });
    setActive(data.ticket);
    setReply("");
    loadTickets();
  };

  const content = (
      <main className={embedded ? "space-y-4" : "mx-auto max-w-5xl px-4 pt-32 pb-24 sm:px-6"}>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold text-[#33221c]">
              Customer <span className="text-[#790d16]">Support</span>
            </h1>
            <p className="text-xs text-[#33221c]/65">Raise a ticket or track your existing requests.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#790d16] px-5 py-2.5 text-xs font-medium text-white"
          >
            <Plus className="h-4 w-4" /> New Ticket
          </button>
        </div>

        {notice && (
          <p className="mb-4 inline-flex items-center gap-1.5 rounded-xl bg-[#f0fdf4] px-4 py-2 text-xs text-[#15803d]">
            <CheckCircle2 className="h-4 w-4" /> {notice}
          </p>
        )}

        {showNew && (
          <form onSubmit={handleCreate} className="mb-6 space-y-3 rounded-3xl border border-[#790d16]/12 bg-white/95 p-5 shadow-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <input required placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm" />
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm">
                <option value="ORDER_ISSUE">Order Issue</option>
                <option value="MISSING_ITEM">Missing Item</option>
                <option value="REFUND">Refund Request</option>
                <option value="DELIVERY">Delivery Issue</option>
                <option value="GENERAL">General Inquiry</option>
              </select>
            </div>
            <textarea required rows={3} placeholder="Describe your issue..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-full bg-[#790d16] px-6 py-2 text-xs font-medium text-white">
              Submit Ticket
            </button>
          </form>
        )}

        <div className="grid gap-6 md:grid-cols-12">
          <div className="space-y-2 md:col-span-5">
            {tickets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#790d16]/20 bg-white/85 p-8 text-center text-xs text-[#33221c]/60">
                <Headset className="mx-auto mb-2 h-7 w-7 text-[#790d16]/40" />
                No support tickets yet.
              </div>
            ) : (
              tickets.map((t) => (
                <button
                  key={t._id}
                  type="button"
                  onClick={() => setActive(t)}
                  className={`w-full rounded-2xl border p-4 text-left text-xs transition ${
                    active?._id === t._id ? "border-[#790d16] bg-[#fff5f3]" : "border-[#790d16]/12 bg-white/90"
                  }`}
                >
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#790d16]">#{t.ticketNumber}</span>
                    <span className="rounded-full bg-[#790d16]/10 px-2 py-0.5 text-[10px]">{t.status}</span>
                  </div>
                  <p className="mt-1 font-medium text-[#33221c]">{t.subject}</p>
                </button>
              ))
            )}
          </div>

          <div className="rounded-3xl border border-[#790d16]/12 bg-white/92 p-5 md:col-span-7">
            {!active ? (
              <p className="py-12 text-center text-xs text-[#33221c]/55">Select a ticket to view conversation.</p>
            ) : (
              <div className="flex h-full flex-col">
                <div className="border-b border-[#790d16]/10 pb-3">
                  <p className="text-xs font-semibold text-[#790d16]">#{active.ticketNumber} • {active.status}</p>
                  <h2 className="text-lg font-semibold text-[#33221c]">{active.subject}</h2>
                </div>
                <div className="my-4 max-h-72 flex-1 space-y-2 overflow-y-auto text-xs">
                  {(active.messages || []).map((m, i) => (
                    <div key={i} className={`rounded-xl p-3 ${m.senderRole === "customer" ? "bg-[#fff5f3]" : "bg-[#f0fdf4]"}`}>
                      <p className="text-[10px] font-semibold uppercase text-[#790d16]/70">{m.senderRole}</p>
                      <p className="mt-0.5 text-[#33221c]">{m.text}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleReply} className="flex gap-2">
                  <input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Type a reply..." className="flex-1 rounded-full border border-[#790d16]/15 px-4 py-2 text-xs" />
                  <button type="submit" className="inline-flex items-center gap-1 rounded-full bg-[#790d16] px-4 py-2 text-xs text-white">
                    <Send className="h-3.5 w-3.5" /> Send
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </main>
  );

  if (embedded) return content;

  return (
    <div className="min-h-screen">
      <Header />
      {content}
      <Footer />
    </div>
  );
};

export default Support;
