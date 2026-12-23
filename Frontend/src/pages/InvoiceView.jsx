import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, FileDown, Printer, Share2, AlertCircle } from "lucide-react";
import api from "../services/api";
import InvoiceDocument from "../components/InvoiceDocument";
import { fetchInvoicePdfBlobUrl } from "../components/InvoiceActions";

const InvoiceView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const shouldAutoPrint = searchParams.get("print") === "1";

  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const printedRef = useRef(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const { data } = await api.get(`/api/invoices/${encodeURIComponent(id)}`);
        if (!active) return;
        setInvoice(data?.invoice || null);
      } catch (err) {
        if (!active) return;
        setError(err?.userMessage || "Could not load invoice details.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [id]);

  // If opened from a synchronous Print button click (?print=1), auto-open system print dialog once invoice is rendered
  useEffect(() => {
    if (shouldAutoPrint && invoice && !printedRef.current) {
      printedRef.current = true;
      const timer = setTimeout(() => {
        try {
          window.print();
        } catch {
          setNotice("Please use the Print button above or press Ctrl+P / Cmd+P.");
        }
      }, 450);
      return () => clearTimeout(timer);
    }
  }, [shouldAutoPrint, invoice]);

  const handleDownloadPdf = async () => {
    if (!invoice) return;
    setBusy("pdf");
    setNotice("");
    try {
      const { url, filename } = await fetchInvoicePdfBlobUrl(invoice.invoiceNumber);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setNotice(err?.message || "Could not generate invoice PDF.");
    } finally {
      setBusy("");
    }
  };

  const handlePrint = () => {
    setNotice("");
    try {
      window.print();
    } catch {
      setNotice("Unable to open print dialog on this browser. Try Download PDF instead.");
    }
  };

  const handleShare = async () => {
    if (!invoice) return;
    setNotice("");
    const text = `RG Biryani King Invoice ${invoice.invoiceNumber} (Order ${invoice.orderNumber}) — Total: ₹${Number(
      invoice.pricing?.grandTotal || 0
    ).toFixed(2)}. 100% Pure Vegetarian!`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `RG Biryani King — ${invoice.invoiceNumber}`,
          text,
          url: window.location.href.split("?")[0],
        });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${window.location.href.split("?")[0]}`);
      setNotice("Invoice link copied to clipboard.");
    } catch {
      setNotice("Sharing is not supported on this device.");
    }
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/admin?tab=billing");
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f1ea] px-3 py-4 sm:px-6 sm:py-8 print:min-h-0 print:bg-white print:p-0">
      {/* Toolbar hidden during print */}
      <div className="mx-auto mb-4 flex max-w-[780px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e6d5c8] bg-white p-3 shadow-xs print:hidden">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#790d16]/25 px-3.5 py-2 text-xs font-semibold text-[#790d16] hover:bg-[#fff5f3]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!invoice || busy === "pdf"}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#790d16] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5a0a11] disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            {busy === "pdf" ? "Generating..." : "Download PDF"}
          </button>
          <button
            type="button"
            disabled={!invoice}
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#790d16]/30 bg-white px-4 py-2 text-xs font-semibold text-[#790d16] hover:bg-[#fff5f3] disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" /> Print / Save as PDF
          </button>
          <button
            type="button"
            disabled={!invoice}
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#15803d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
          >
            <Share2 className="h-3.5 w-3.5" /> Share
          </button>
        </div>
      </div>

      {notice && (
        <p className="mx-auto mb-3 max-w-[780px] rounded-xl border border-[#790d16]/15 bg-white px-4 py-2 text-center text-xs font-medium text-[#790d16] print:hidden">
          {notice}
        </p>
      )}

      {loading && (
        <div className="mx-auto flex max-w-[780px] flex-col items-center justify-center rounded-2xl border border-[#e6d5c8] bg-white py-20 text-center print:hidden">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#790d16]/20 border-t-[#790d16]" />
          <p className="mt-3 text-xs font-medium text-[#790d16]">Loading invoice...</p>
        </div>
      )}

      {!loading && error && (
        <div className="mx-auto max-w-[780px] rounded-2xl border border-red-200 bg-white p-8 text-center print:hidden">
          <AlertCircle className="mx-auto h-9 w-9 text-red-600" />
          <h2 className="mt-3 text-base font-bold text-[#241916]">Could not load invoice</h2>
          <p className="mt-1 text-xs text-[#6b5a54]">{error}</p>
        </div>
      )}

      {!loading && invoice && <InvoiceDocument invoice={invoice} />}
    </div>
  );
};

export default InvoiceView;
