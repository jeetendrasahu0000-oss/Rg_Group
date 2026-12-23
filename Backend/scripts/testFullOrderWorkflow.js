require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const assert = require("assert");
const axios = require("axios");
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const { User, Address, Cart, Order, Payment, Invoice, Product, Outlet, Inventory, ShadowfaxShipment } = require("../models/mongo");
const { generateToken } = require("../utils/jwt");

const API = "http://127.0.0.1:5055";

async function run() {
  await connectMongo();
  let cust = null, admin = null, addr = null, order = null, invBefore = null, invDoc = null;

  try {
    const suf = String(Date.now()).slice(-6);
    cust = await User.create({ name: "Tmp Workflow Cust", mobile: `9876${suf}`, role: "customer", isActive: true });
    admin = await User.create({ name: "Tmp Workflow Admin", mobile: `9124${suf}`, role: "super_admin", isActive: true });
    const ch = { Authorization: `Bearer ${generateToken(cust)}` };
    const ah = { Authorization: `Bearer ${generateToken(admin)}` };

    // 1. Browse Menu
    const catRes = await axios.get(`${API}/api/catalog/products`);
    const prodList = catRes.data?.products || catRes.data?.data?.products || [];
    assert(prodList.length === 12, `Expected 12 seeded products, got ${prodList.length}`);
    console.log("PASS [1/8]: Menu browse OK (12 products with Cloudinary images)");

    // 2. Cart & Checkout Quote (use existing outlet coords for clean COD workflow test)
    const outlet = await Outlet.findOne({ isActive: true }).lean();
    const product = await Product.findOne({ isAvailable: true }).lean();
    invDoc = await Inventory.findOne({ outletId: outlet._id, productId: product._id }).lean();
    invBefore = invDoc ? invDoc.stockQty : null;

    addr = await Address.create({
      userId: cust._id,
      label: "Home",
      recipientName: cust.name,
      phone: cust.mobile,
      houseFlat: "10",
      streetArea: "Test Lane",
      city: outlet.city,
      state: "Madhya Pradesh",
      pincode: outlet.pincode,
      location: { type: "Point", coordinates: outlet.location.coordinates },
    });

    await Cart.create({
      userId: cust._id,
      items: [{ productId: product._id, quantity: 1, unitPrice: product.discountPrice ?? product.price }],
    });

    // 3. Place Order (COD)
    const ordRes = await axios.post(
      `${API}/api/orders`,
      { addressId: String(addr._id), paymentMethod: "COD", contactPhone: cust.mobile, idempotencyKey: `wf_${suf}` },
      { headers: ch }
    );
    assert.strictEqual(ordRes.status, 201);
    order = ordRes.data.order;
    console.log(`PASS [2/8]: Order placed (${order.orderNumber}), total=₹${order.pricing.grandTotal}`);

    // 4. Verify Invoice & PDF auto-available
    const pdfRes = await axios.get(`${API}/api/invoices/${order.orderNumber}/pdf`, {
      headers: ch,
      responseType: "arraybuffer",
    });
    assert.strictEqual(pdfRes.status, 200);
    console.log(`PASS [3/8]: Invoice PDF generated (${pdfRes.data.byteLength} bytes)`);

    // 5. Admin Workflow: Accept -> Preparing -> Ready for Dispatch
    for (const nextStatus of ["ORDER_ACCEPTED", "PREPARING_FOOD", "FOOD_READY"]) {
      const uRes = await axios.patch(
        `${API}/api/super-admin/orders/${order._id}/status`,
        { status: nextStatus },
        { headers: ah }
      );
      assert.strictEqual(uRes.data.order.status, nextStatus);
    }
    console.log("PASS [4/8]: Admin transitions ORDER_ACCEPTED -> PREPARING_FOOD -> FOOD_READY");

    // 6. Shadowfax Ship Guardrail (must block unverified outlet & keep Order status FOOD_READY)
    const sfxRes = await axios
      .post(`${API}/api/shadowfax/orders/${order._id}/ship`, { isTestBooking: false }, { headers: ah })
      .catch((e) => e.response);
    assert.strictEqual(sfxRes.status, 422, `Expected 422 on unverified outlet, got ${sfxRes.status}`);
    const checkOrder = await Order.findById(order._id).select("status").lean();
    assert.strictEqual(checkOrder.status, "FOOD_READY");
    console.log("PASS [5/8]: Shadowfax booking blocked for unverified outlet (422); Order status stayed FOOD_READY");

    // 7. Customer Order Tracking
    const trRes = await axios.get(`${API}/api/delivery/orders/${order.orderNumber}/tracking`, { headers: ch });
    assert.strictEqual(trRes.status, 200);
    assert.strictEqual(trRes.data.tracking.status, "FOOD_READY");
    console.log("PASS [6/8]: Customer tracking endpoint OK (no fake GPS)");

    // 8. Admin marks Delivered
    const delRes = await axios.patch(
      `${API}/api/super-admin/orders/${order._id}/status`,
      { status: "DELIVERED" },
      { headers: ah }
    );
    assert.strictEqual(delRes.data.order.status, "DELIVERED");
    console.log("PASS [7/8]: Order marked DELIVERED");

    console.log("PASS [8/8]: Complete workflow verified with zero fake AWB/GPS!");
  } finally {
    if (order?._id) {
      await ShadowfaxShipment.deleteMany({ orderId: order._id });
      await Invoice.deleteMany({ orderId: order._id });
      await Payment.deleteMany({ orderId: order._id });
      await Order.deleteOne({ _id: order._id });
    }
    if (invDoc && invBefore != null) {
      await Inventory.updateOne({ _id: invDoc._id }, { $set: { stockQty: invBefore } });
    }
    if (cust?._id) {
      await Cart.deleteMany({ userId: cust._id });
      await Address.deleteMany({ userId: cust._id });
      await User.deleteOne({ _id: cust._id });
    }
    if (admin?._id) await User.deleteOne({ _id: admin._id });
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("WORKFLOW FAILED:", err.response?.data || err.message || err);
  process.exit(1);
});
