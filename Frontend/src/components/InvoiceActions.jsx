import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Eye, FileDown, Printer, Share2, Mail } from "lucide-react";
import api from "../services/api";

/**
 * Fetches an authenticated invoice PDF via the shared Axios `api` client
 * so automatic JWT refresh token rotation, cookies, and server error messages work reliably.
 */
export const fetchInvoicePdfBlobUrl = async (idOrOrderNumber) => {
  try {
    const response = await api.get(
      `/api/invoices/${encodeURIComponent(idOrOrderNumber)}/pdf`,
      { responseType: "blob", timeout: 30000 }
    );
    const contentType = response.headers?.["content-type"] || "";
    const blob = response.data;
    if (!blob || blob.size === 0 || !contentType.includes("application/pdf")) {
      throw new Error("Server did not return a valid PDF document.");
    }
    const disposition = response.headers?.["content-disposition"] || "";
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename = match?.[1] || `RGBK-Invoice-${idOrOrderNumber}.pdf`;
    return {
      url: URL.createObjectURL(new Blob([blob], { type: "application/pdf" })),
      filename,
    };
  } catch (err) {
    // Parse JSON error body when responseType is "blob"
    const maybeBlob = err?.response?.data;
    if (maybeBlob instanceof Blob && maybeBlob.type?.includes("application/json")) {
      try {
        const text = await maybeBlob.text();
        const json = JSON.parse(text);
        if (json?.message) {
          throw new Error(json.message);
        }
      } catch (parseErr) {
        if (parseErr?.message && parseErr.message !== "Unexpected end of JSON input") {
          throw parseErr;
        }
      }
    }
    throw new Error(
      err?.response?.data?.message ||
        err?.userMessage ||
        err?.message ||
        "Could not generate invoice PDF."
    );
  }
};

const InvoiceActions = ({
  idOrOrderNumber,
  grandTotal,
  compact = false,
  onView = null,
}) => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [isError, setIsError] = useState(false);

  const invoicePath = `/invoice/${encodeURIComponent(idOrOrderNumber)}`;

  const handleDownload = async () => {
    setBusy("pdf");
    setMsg("");
    setIsError(false);
    try {
      const { url, filename } = await fetchInvoicePdfBlobUrl(idOrOrderNumber);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setIsError(true);
      setMsg(err.message || "Could not generate invoice PDF.");
    } finally {
      setBusy("");
    }
  };

  /**
   * Synchronous popup-safe print workflow:
   * Opens the dedicated printable invoice page directly inside the user's click event
   * (never after an async API request). Falls back cleanly to in-tab navigation if blocked.
   */
  const handlePrint = () => {
    setMsg("");
    setIsError(false);
    const win = window.open(`${invoicePath}?print=1`, "_blank", "noopener");
    if (!win) {
      // Popup blocker prevented new tab -> navigate cleanly inside the current tab
      navigate(`${invoicePath}?print=1`);
    }
  };

  const handleView = () => {
    if (onView) {
      onView();
    } else {
      navigate(invoicePath);
    }
  };

  const handleShare = async () => {
    setMsg("");
    setIsError(false);
    const text = `RG Biryani King Invoice ${idOrOrderNumber}${
      grandTotal != null ? ` (Total: ₹${Number(grandTotal).toFixed(2)})` : ""
    }. Thank you for ordering 100% Pure Veg!`;
    const shareUrl = `${window.location.origin}${invoicePath}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: `RG Biryani King — ${idOrOrderNumber}`, text, url: shareUrl });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${shareUrl}`);
      setMsg("Link copied!");
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    }
  };

  const handleEmail = async () => {
    setBusy("email");
    setMsg("");
    setIsError(false);
    try {
      const { data } = await api.post(`/api/invoices/${encodeURIComponent(idOrOrderNumber)}/email`);
      setMsg(data?.message || "Invoice emailed!");
    } catch (err) {
      setIsError(true);
      setMsg(err.userMessage || "Email failed.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleView}
          className="inline-flex items-center gap-1 rounded-full border border-[#790d16]/25 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#790d16] hover:bg-[#fff5f3]"
        >
          <Eye className="h-3 w-3" /> View
        </button>
        <button
          type="button"
          disabled={busy === "pdf"}
          onClick={handleDownload}
          className="inline-flex items-center gap-1 rounded-full bg-[#790d16] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#5a0a11] disabled:opacity-60"
        >
          <FileDown className="h-3 w-3" /> {busy === "pdf" ? "..." : "PDF"}
        </button>
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1 rounded-full border border-[#790d16]/25 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#790d16] hover:bg-[#fff5f3]"
        >
          <Printer className="h-3 w-3" /> Print
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1 rounded-full bg-[#15803d] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#166534]"
        >
          <Share2 className="h-3 w-3" /> Share
        </button>
        {!compact && (
          <button
            type="button"
            disabled={busy === "email"}
            onClick={handleEmail}
            className="inline-flex items-center gap-1 rounded-full border border-[#790d16]/25 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#790d16] hover:bg-[#fff5f3]"
          >
            <Mail className="h-3 w-3" /> {busy === "email" ? "..." : "Email"}
          </button>
        )}
      </div>
      {msg && (
        <span className={`text-[11px] font-medium ${isError ? "text-red-600" : "text-[#15803d]"}`}>
          {msg}
          {isError && /email address/i.test(msg) && (
            <>
              {" "}
              <Link to="/profile" className="underline text-[#790d16] hover:text-[#5a0a11]">
                Go to Profile
              </Link>
            </>
          )}
        </span>
      )}
    </div>
  );
};

export default InvoiceActions;
