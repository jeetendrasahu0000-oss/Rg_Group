import React, { useState } from "react";
import { FileDown, Printer, Share2, Mail } from "lucide-react";
import api, { API_BASE_URL } from "../services/api";

export const fetchInvoicePdfBlobUrl = async (idOrOrderNumber) => {
  const token = localStorage.getItem("rg_token");
  const res = await fetch(`${API_BASE_URL}/api/invoices/${encodeURIComponent(idOrOrderNumber)}/pdf`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error("Could not generate invoice PDF.");
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
};

const InvoiceActions = ({ idOrOrderNumber, grandTotal, compact = false }) => {
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");

  const handleDownload = async () => {
    setBusy("pdf");
    setMsg("");
    try {
      const url = await fetchInvoicePdfBlobUrl(idOrOrderNumber);
      const a = document.createElement("a");
      a.href = url;
      a.download = `RGBK-Invoice-${idOrOrderNumber}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setMsg(err.message || "PDF failed.");
    } finally {
      setBusy("");
    }
  };

  const handlePrint = async () => {
    setBusy("print");
    setMsg("");
    try {
      const url = await fetchInvoicePdfBlobUrl(idOrOrderNumber);
      const win = window.open(url, "_blank");
      if (win) {
        win.addEventListener("load", () => {
          win.print();
        });
      }
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch (err) {
      setMsg(err.message || "Print failed.");
    } finally {
      setBusy("");
    }
  };

  const handleEmail = async () => {
    setBusy("email");
    setMsg("");
    try {
      const { data } = await api.post(`/api/invoices/${encodeURIComponent(idOrOrderNumber)}/email`);
      setMsg(data?.message || "Invoice emailed!");
    } catch (err) {
      setMsg(err.userMessage || "Email failed.");
    } finally {
      setBusy("");
    }
  };

  const waText = encodeURIComponent(
    `RG Biryani King Invoice — Order #${idOrOrderNumber}${grandTotal != null ? ` (Total: ₹${grandTotal})` : ""}. Thank you for ordering 100% Pure Veg!`
  );

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        disabled={busy === "pdf"}
        onClick={handleDownload}
        className="inline-flex items-center gap-1 rounded-full bg-[#790d16] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#5a0a11] disabled:opacity-60"
      >
        <FileDown className="h-3 w-3" /> {busy === "pdf" ? "..." : "PDF"}
      </button>
      <button
        type="button"
        disabled={busy === "print"}
        onClick={handlePrint}
        className="inline-flex items-center gap-1 rounded-full border border-[#790d16]/25 bg-white px-2.5 py-1 text-[11px] font-medium text-[#790d16] hover:bg-[#fff5f3]"
      >
        <Printer className="h-3 w-3" /> Print
      </button>
      {!compact && (
        <>
          <a
            href={`https://wa.me/?text=${waText}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-[#15803d] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#166534]"
          >
            <Share2 className="h-3 w-3" /> WhatsApp
          </a>
          <button
            type="button"
            disabled={busy === "email"}
            onClick={handleEmail}
            className="inline-flex items-center gap-1 rounded-full border border-[#790d16]/25 bg-white px-2.5 py-1 text-[11px] font-medium text-[#790d16] hover:bg-[#fff5f3]"
          >
            <Mail className="h-3 w-3" /> {busy === "email" ? "..." : "Email"}
          </button>
        </>
      )}
      {msg && <span className="text-[10px] text-[#15803d]">{msg}</span>}
    </div>
  );
};

export default InvoiceActions;
