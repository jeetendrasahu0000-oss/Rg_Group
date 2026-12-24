import React from "react";
import logo from "../assets/logo.png";

const formatInr = (val) => `₹${Number(val || 0).toFixed(2)}`;

const formatReceiptDate = (dateInput) => {
  if (!dateInput) return "-";
  try {
    return new Date(dateInput).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return new Date(dateInput).toLocaleDateString("en-IN");
  }
};

const PureVegSymbol = ({ className = "h-3 w-3" }) => (
  <span
    aria-label="Pure Vegetarian"
    title="100% Pure Vegetarian"
    className={`inline-flex shrink-0 items-center justify-center rounded-[2px] border-[1.5px] border-[#15803d] bg-white ${className}`}
  >
    <span className="h-[46%] w-[46%] rounded-full bg-[#15803d]" />
  </span>
);

const InvoiceDocument = ({ invoice }) => {
  if (!invoice) return null;

  const p = invoice.pricing || {};
  const totalDiscount = Number(p.itemDiscountTotal || 0) + Number(p.couponDiscount || 0);
  const totalTax = Number(p.taxAmount || 0);
  const cgst = Math.round((totalTax / 2) * 100) / 100;
  const sgst = Math.round((totalTax - cgst) * 100) / 100;
  const gstin = String(invoice.gstin || invoice.outlet?.gstin || "").trim();
  const outletAddress = [invoice.outlet?.addressLine, invoice.outlet?.city]
    .filter(Boolean)
    .join(", ");

  return (
    <article
      className="invoice-sheet mx-auto w-full max-w-[460px] rounded-2xl border border-[#e6dfd5] bg-[#faf9f5] px-6 py-8 text-[#1c1917] shadow-md sm:px-8 sm:py-10 print:max-w-[440px] print:rounded-none print:border-0 print:bg-white print:px-4 print:py-4 print:shadow-none"
      aria-label={`Invoice ${invoice.invoiceNumber}`}
    >
      {/* Centered Restaurant Receipt Header */}
      <div className="flex flex-col items-center text-center">
        <img
          src={logo}
          alt="RG Biryani King Logo"
          className="mb-2.5 h-14 w-14 object-contain"
        />
        <h1 className="text-xl font-extrabold tracking-wide text-[#790d16] uppercase sm:text-2xl">
          RG BIRYANI KING
        </h1>
        <h2 className="mt-0.5 text-lg font-extrabold tracking-widest text-[#1c1917] uppercase sm:text-xl">
          FOOD BILL
        </h2>
        <p className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-bold tracking-widest text-[#15803d] uppercase">
          <PureVegSymbol className="h-3 w-3" />
          Pure Vegetarian Restaurant
        </p>
        {outletAddress && (
          <p className="mt-1.5 max-w-xs text-[11px] leading-snug text-[#57534e]">
            {outletAddress}
          </p>
        )}
        {invoice.outlet?.phone && (
          <p className="mt-0.5 text-[11px] text-[#57534e]">
            Phone: {invoice.outlet.phone}
          </p>
        )}
        {gstin && (
          <p className="mt-0.5 text-[11px] font-semibold text-[#1c1917]">
            GSTIN: {gstin}
          </p>
        )}
      </div>

      {/* Right-aligned Invoice Meta (matches reference receipt) */}
      <div className="mt-6 space-y-0.5 text-right text-xs text-[#1c1917]">
        <p>
          <span className="text-[#57534e]">Invoice #:</span>{" "}
          <span className="font-bold">{invoice.invoiceNumber}</span>
        </p>
        <p>
          <span className="text-[#57534e]">Order #:</span>{" "}
          <span className="font-semibold">{invoice.orderNumber}</span>
        </p>
        <p>
          <span className="text-[#57534e]">Date:</span>{" "}
          <span className="font-medium">{formatReceiptDate(invoice.issuedAt)}</span>
        </p>
      </div>

      {/* Compact Customer Details */}
      <div className="mt-4 border-t border-dashed border-[#a8a29e] pt-3 text-xs text-[#44403c]">
        <p>
          <span className="font-semibold text-[#1c1917]">Customer:</span>{" "}
          {invoice.customer?.name || "Customer"}
          {invoice.customer?.mobile ? ` • ${invoice.customer.mobile}` : ""}
        </p>
        {invoice.customer?.deliveryAddress && (
          <p className="mt-0.5 break-words text-[11px] leading-snug text-[#57534e]">
            <span className="font-semibold text-[#1c1917]">Address:</span>{" "}
            {invoice.customer.deliveryAddress}
          </p>
        )}
      </div>

      {/* Clean Horizontal-Rule Food Bill Table */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs sm:text-[13px]">
          <thead>
            <tr className="border-t-[1.5px] border-b-[1.5px] border-[#1c1917]">
              <th className="py-2.5 pr-2 font-extrabold tracking-wide text-[#1c1917] uppercase">
                Description
              </th>
              <th className="px-2 py-2.5 text-center font-extrabold tracking-wide text-[#1c1917] uppercase">
                Qty
              </th>
              <th className="px-2 py-2.5 text-right font-extrabold tracking-wide text-[#1c1917] uppercase">
                Rate
              </th>
              <th className="py-2.5 pl-2 text-right font-extrabold tracking-wide text-[#1c1917] uppercase">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {(invoice.items || []).map((item, idx) => (
              <tr key={item._id || idx}>
                <td className="py-2.5 pr-2 font-medium text-[#1c1917]">
                  <span className="inline-flex items-start gap-1.5">
                    <PureVegSymbol className="mt-0.5 h-2.5 w-2.5" />
                    <span>
                      {item.name}
                      {item.variantLabel ? ` (${item.variantLabel})` : ""}
                      {Number(item.itemDiscount || 0) > 0 && (
                        <span className="block text-[10px] font-normal text-[#15803d]">
                          Disc: -{formatInr(item.itemDiscount)}
                        </span>
                      )}
                    </span>
                  </span>
                </td>
                <td className="px-2 py-2.5 text-center tabular-nums text-[#1c1917]">
                  {item.quantity}
                </td>
                <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-[#44403c]">
                  {formatInr(item.unitPrice)}
                </td>
                <td className="whitespace-nowrap py-2.5 pl-2 text-right font-medium tabular-nums text-[#1c1917]">
                  {formatInr(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Subtotal, Discount, Delivery, Packaging, CGST, SGST */}
      <div className="mt-2 space-y-2 border-t-[1.5px] border-[#1c1917] py-3 text-xs sm:text-[13px]">
        <div className="flex justify-between gap-2">
          <span className="text-[#44403c]">Subtotal</span>
          <span className="tabular-nums text-[#1c1917]">{formatInr(p.subtotal)}</span>
        </div>
        {totalDiscount > 0 && (
          <div className="flex justify-between gap-2">
            <span className="text-[#15803d]">
              Discount{p.couponCode ? ` (${p.couponCode})` : ""}
            </span>
            <span className="font-medium tabular-nums text-[#15803d]">
              - {formatInr(totalDiscount)}
            </span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span className="text-[#44403c]">
            Delivery Charges{p.deliveryDistanceKm != null ? ` (${p.deliveryDistanceKm} km)` : ""}
          </span>
          <span className="tabular-nums text-[#1c1917]">{formatInr(p.deliveryFee)}</span>
        </div>
        {Number(p.platformFee || 0) > 0 && (
          <div className="flex justify-between gap-2">
            <span className="text-[#44403c]">Platform Fee</span>
            <span className="tabular-nums text-[#1c1917]">{formatInr(p.platformFee)}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span className="text-[#44403c]">Packaging Charges</span>
          <span className="tabular-nums text-[#1c1917]">{formatInr(p.packagingFee)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#44403c]">Tax</span>
          <span className="tabular-nums text-[#1c1917]">{formatInr(totalTax)}</span>
        </div>
      </div>

      {/* TOTAL Row (matches reference receipt bold rules) */}
      <div className="flex items-center justify-between border-t-[1.5px] border-b-[1.5px] border-[#1c1917] py-3">
        <span className="text-sm font-extrabold tracking-wide text-[#790d16] uppercase sm:text-base">
          TOTAL
        </span>
        <span className="text-base font-extrabold tabular-nums text-[#1c1917] sm:text-lg">
          {formatInr(p.grandTotal)}
        </span>
      </div>

      {/* Payment Line */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#57534e]">
        <span>
          Payment: <strong className="text-[#1c1917]">{invoice.paymentMethod}</strong>
        </span>
        <span>
          Status:{" "}
          <strong
            className={
              invoice.paymentStatus === "PAID"
                ? "text-[#15803d]"
                : invoice.paymentStatus === "FAILED"
                ? "text-red-700"
                : "text-amber-700"
            }
          >
            {invoice.paymentStatus}
          </strong>
        </span>
      </div>

      {/* Receipt Footer */}
      <footer className="mt-5 border-t border-dashed border-[#a8a29e] pt-4 text-center">
        <p className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#790d16]">
          <PureVegSymbol className="h-3 w-3" />
          Thank you for ordering from RG Biryani King!
        </p>
        <p className="mt-1 text-[10px] text-[#78716c]">
          100% Pure Vegetarian Restaurant • Computer-generated bill
        </p>
      </footer>
    </article>
  );
};

export default InvoiceDocument;
