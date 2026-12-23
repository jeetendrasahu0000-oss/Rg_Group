const axios = require("axios");

const WEB3FORMS_ENDPOINT = "https://api.web3forms.com/submit";

// Simple in-memory deduplication set so the same order never triggers duplicate emails
const sentOrderKeys = new Set();

const isConfigured = () => Boolean(String(process.env.WEB3FORMS_ACCESS_KEY || "").trim());

const isValidEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());

/**
 * Low-level Web3Forms submission helper.
 * Strictly backend-only — WEB3FORMS_ACCESS_KEY is never exposed to frontend or logs.
 */
const sendWeb3FormEmail = async ({ subject, fromName = "RG Biryani King", replyTo = "", message, extra = {} }) => {
  const accessKey = String(process.env.WEB3FORMS_ACCESS_KEY || "").trim();
  if (!accessKey) {
    return {
      sent: false,
      reason: "WEB3FORMS_ACCESS_KEY is not configured in Backend/.env.",
    };
  }

  try {
    const payload = {
      access_key: accessKey,
      subject: String(subject || "RG Biryani King Notification").slice(0, 200),
      from_name: String(fromName || "RG Biryani King").slice(0, 100),
      message: String(message || "").slice(0, 5000),
      ...extra,
    };
    if (isValidEmail(replyTo)) {
      payload.email = String(replyTo).trim();
    }

    const res = await axios.post(WEB3FORMS_ENDPOINT, payload, {
      timeout: 12000,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
    });

    if (res.data?.success === true) {
      return { sent: true, message: res.data?.message || "Email sent via Web3Forms." };
    }
    return {
      sent: false,
      reason: res.data?.message || "Web3Forms rejected the email request.",
    };
  } catch (err) {
    return {
      sent: false,
      reason:
        err?.response?.data?.message ||
        err?.message ||
        "Web3Forms API request failed.",
    };
  }
};

/**
 * Sends Contact Us inquiry notification to the configured Web3Forms admin email.
 */
const sendContactInquiryEmail = async (inquiry) => {
  if (!inquiry) return { sent: false, reason: "Missing inquiry payload." };
  const message = [
    `New Contact Inquiry — RG Biryani King`,
    `Name: ${inquiry.name || "-"}`,
    `Mobile: ${inquiry.phone || "-"}`,
    `Email: ${inquiry.email || "Not provided"}`,
    `Subject: ${inquiry.subject || "General Enquiry"}`,
    ``,
    `Message:`,
    `${inquiry.message || "-"}`,
  ].join("\n");

  return sendWeb3FormEmail({
    subject: `[Contact] ${inquiry.subject || "New Inquiry"} — ${inquiry.name || "Customer"}`,
    fromName: inquiry.name || "RG Biryani King Website",
    replyTo: inquiry.email || "",
    message,
  });
};

/**
 * Sends Admin New Order email via Web3Forms (strictly deduplicated per orderNumber).
 */
const sendAdminNewOrderEmail = async (order, outlet) => {
  if (!order?.orderNumber) return { sent: false, reason: "Missing order number." };
  const key = String(order.orderNumber).toUpperCase();
  if (sentOrderKeys.has(key)) {
    return { sent: false, duplicatePrevented: true, reason: "Notification already sent for this order." };
  }

  const itemLines = (order.items || []).map(
    (i) => `• ${i.quantity}x ${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ""} — ₹${Number(i.lineTotal || 0).toFixed(2)}`
  );

  const message = [
    `NEW CUSTOMER ORDER — RG Biryani King`,
    `Order ID: #${order.orderNumber}`,
    `Customer: ${order.deliveryAddress?.recipientName || "Customer"}`,
    `Mobile: ${order.contactPhone || order.deliveryAddress?.phone || "-"}`,
    `Outlet: ${outlet?.name || "Outlet"} (${outlet?.area || ""})`,
    `Address: ${[order.deliveryAddress?.houseFlat, order.deliveryAddress?.streetArea, order.deliveryAddress?.city, order.deliveryAddress?.pincode].filter(Boolean).join(", ")}`,
    ``,
    `Items:`,
    ...itemLines,
    ``,
    `Grand Total: ₹${Number(order.pricing?.grandTotal || 0).toFixed(2)}`,
    `Payment Method: ${order.paymentMethod || "-"}`,
    `Payment Status: ${order.paymentStatus || "-"}`,
    `Order Status: ${order.status || "-"}`,
  ].join("\n");

  const result = await sendWeb3FormEmail({
    subject: `[New Order #${order.orderNumber}] ₹${Number(order.pricing?.grandTotal || 0).toFixed(2)} — ${order.paymentMethod}`,
    fromName: "RG Biryani King Orders",
    message,
  });

  if (result.sent) {
    sentOrderKeys.add(key);
  }
  return result;
};

module.exports = {
  isConfigured,
  isValidEmail,
  sendWeb3FormEmail,
  sendContactInquiryEmail,
  sendAdminNewOrderEmail,
};
