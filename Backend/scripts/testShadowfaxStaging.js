require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const {
  getConfig,
  checkServiceability,
  createForwardOrder,
  trackShipment,
  cancelShipment,
} = require("../services/shadowfaxService");

async function run() {
  const cfg = getConfig();
  console.log("=== 1. SHADOWFAX STAGING CONFIG (NO SECRETS PRINTED) ===");
  console.log({
    env: cfg.env,
    baseUrl: cfg.baseUrl,
    tokenConfigured: cfg.configured,
    isStaging: cfg.isStaging,
    webhookConfigured: Boolean(cfg.webhookSecret),
  });

  if (!cfg.configured) {
    throw new Error("SHADOWFAX_API_TOKEN missing in Backend/.env");
  }

  console.log("\n=== 2. TEST STAGING AUTH & SERVICEABILITY (INDORE 452001 & 452010) ===");
  try {
    const svc = await checkServiceability(["452001", "452010", "560102"]);
    console.log("PASS SERVICEABILITY:", svc.method, JSON.stringify(svc.data).slice(0, 600));
  } catch (err) {
    console.log(
      "FAIL/RESPONSE SERVICEABILITY:",
      err.response?.status || err.statusCode,
      err.message,
      JSON.stringify(err.shadowfaxResponse || err.response?.data || {}).slice(0, 500)
    );
  }

  console.log("\n=== 3. TEST STAGING FORWARD ORDER CREATION (test_ PREFIX) ===");
  const testClientId = `test_rgbk_${Date.now()}`;
  let createdAwb = null;
  try {
    const order = await createForwardOrder({
      order_details: {
        client_order_id: testClientId,
        payment_mode: "prepaid",
        cod_amount: 0,
        product_value: 249,
        total_amount: 249,
        actual_weight: 0.5,
      },
      customer_details: {
        name: "Test Staging Receiver",
        contact: "9876543210",
        address_line_1: "123 Test Staging Road, HSR Layout",
        pincode: 560102,
        city: "Bangalore",
        state: "Karnataka",
      },
      pickup_details: {
        pickup_type: "seller",
        name: "RG Biryani King Staging Test",
        contact: "9000000001",
        address_line_1: "45 Test Staging Hub, Bommanahalli",
        pincode: 560068,
        city: "Bangalore",
      },
      rts_details: {
        name: "RG Biryani King Staging Test",
        contact: "9000000001",
        address_line_1: "45 Test Staging Hub, Bommanahalli",
        pincode: 560068,
        city: "Bangalore",
      },
      product_details: [
        {
          sku_id: "test_item_1",
          sku_name: "Royal Paneer Dum Biryani (Staging Test)",
          price: 249,
          quantity: 1,
        },
      ],
    });
    createdAwb = order.awbNumber;
    console.log("PASS CREATE ORDER:", {
      awbNumber: order.awbNumber,
      sfxOrderId: order.sfxOrderId,
      clientOrderId: order.clientOrderId,
      trackingUrl: order.trackingUrl,
    });
  } catch (err) {
    console.log(
      "FAIL/RESPONSE CREATE ORDER:",
      err.response?.status || err.statusCode,
      err.message,
      JSON.stringify(err.shadowfaxResponse || err.response?.data || {}).slice(0, 600)
    );
  }

  if (createdAwb) {
    console.log("\n=== 4. TEST TRACKING ===");
    try {
      const tr = await trackShipment(createdAwb);
      console.log("PASS TRACK:", tr.endpoint, JSON.stringify(tr.data).slice(0, 500));
    } catch (err) {
      console.log("FAIL/RESPONSE TRACK:", err.response?.status || err.statusCode, err.message);
    }

    console.log("\n=== 5. TEST CANCELLATION ===");
    try {
      const cx = await cancelShipment(createdAwb);
      console.log("PASS CANCEL:", JSON.stringify(cx.data).slice(0, 500));
    } catch (err) {
      console.log("FAIL/RESPONSE CANCEL:", err.response?.status || err.statusCode, err.message);
    }
  } else {
    console.log("\nSKIPPED TRACK/CANCEL: No staging AWB was returned.");
  }
}

run().catch((err) => {
  console.error("SCRIPT ERROR:", err.message);
  process.exit(1);
});
