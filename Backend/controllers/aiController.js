const axios = require("axios");
const { Product, Category } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { env } = require("../config/env");

const extractBudget = (text) => {
  const match = text.match(/(?:under|below|within|budget|₹|rs\.?)\s*(\d{2,4})/i);
  return match ? Number(match[1]) : null;
};

const HINDI_KEYWORD_MAP = {
  "पनीर": "paneer",
  "मशरूम": "mushroom",
  "घी": "ghee",
  "बटर": "butter",
  "सोया": "soya",
  "डोसा": "dosa",
  "इडली": "idli",
  "लस्सी": "lassi",
  "छाछ": "chaas",
  "थाली": "thali",
  "कॉम्बो": "combo",
  "बिरयानी": "biryani",
  "तीखा": "spicy",
  "तीखी": "spicy",
  "हल्का": "mild",
};

const extractSpice = (text) => {
  const low = text.toLowerCase();
  if (low.includes("mild") || low.includes("less spicy") || low.includes("creamy") || low.includes("हल्का")) return "Mild";
  if (low.includes("royal hot") || low.includes("extra spicy")) return "Royal Hot";
  if (low.includes("spicy") || low.includes("hot") || low.includes("तीखा") || low.includes("तीखी")) return "Spicy";
  if (low.includes("medium")) return "Medium";
  return null;
};

const recommendFood = async (req, res, next) => {
  try {
    const rawMsg = String(req.body?.message || "").trim();
    if (!rawMsg || rawMsg.length > 500) {
      return sendError(res, "Please enter a food question or preference (1-500 chars).", 400);
    }

    const lower = rawMsg.toLowerCase();
    const budget = extractBudget(lower);
    const spice = extractSpice(lower);

    const allProducts = await Product.find({ isPureVeg: true, isAvailable: true })
      .populate("categoryId", "name slug")
      .lean();

    // Rank real MongoDB products based on query (Hindi/English/Hinglish), budget, spice, category & ingredients
    let normalizedQuery = lower;
    for (const [hi, en] of Object.entries(HINDI_KEYWORD_MAP)) {
      if (normalizedQuery.includes(hi)) normalizedQuery += ` ${en}`;
    }
    const keywords = normalizedQuery
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !["under", "below", "best", "show", "give", "want", "food", "veg", "pure", "some", "with", "for", "and", "the", "hai", "chahiye", "dikhao", "liye", "available", "suggest", "something", "mujhe"].includes(w));

    let scored = allProducts.map((p) => {
      let score = p.isBestseller ? 1 : 0;
      const effPrice = p.discountPrice ?? p.price;
      const nameLow = String(p.name || "").toLowerCase();
      const catLow = String(p.categoryId?.name || "").toLowerCase();
      const haystack = `${nameLow} ${p.description} ${catLow} ${(p.ingredients || []).join(" ")} ${(p.tags || []).join(" ")}`.toLowerCase();

      keywords.forEach((kw) => {
        if (nameLow.includes(kw)) score += 6;
        else if (catLow.includes(kw)) score += 5;
        else if (haystack.includes(kw)) score += 3;
      });
      if (spice && p.spiceLevel === spice) score += 3;
      if (budget !== null) {
        if (effPrice <= budget) score += 3;
        else score -= 5;
      }
      return { product: p, score, effPrice };
    });

    if (budget !== null) {
      const within = scored.filter((s) => s.effPrice <= budget);
      if (within.length > 0) scored = within;
    }

    scored.sort((a, b) => b.score - a.score || (b.product.rating || 0) - (a.product.rating || 0));
    const recommendations = scored.slice(0, 4).map((s) => ({
      _id: s.product._id,
      slug: s.product.slug,
      name: s.product.name,
      category: s.product.categoryId?.name || "Pure Veg",
      price: s.product.price,
      discountPrice: s.product.discountPrice,
      effectivePrice: s.effPrice,
      spiceLevel: s.product.spiceLevel,
      servingSize: s.product.servingSize,
      isPureVeg: true,
      isAvailable: s.product.isAvailable,
      rating: s.product.rating,
      image: s.product.images?.[0] || "",
    }));

    // Keep Gemini AI integration ready in code, disabled while GEMINI_DISABLED=true
    const geminiDisabled = String(process.env.GEMINI_DISABLED || "true").toLowerCase() !== "false";
    const aiConfigured = Boolean(env.geminiApiKey) && !geminiDisabled;
    let reply = "";
    let mode = "menu-search-fallback";

    if (aiConfigured) {
      try {
        const menuContext = recommendations
          .map((r) => `- ${r.name} (₹${r.effectivePrice}, ${r.spiceLevel}, ${r.category})`)
          .join("\n");

        const geminiRes = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel || "gemini-2.5-flash"}:generateContent`,
          {
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `You are RG AI Food Assistant for RG Biryani King (100% Pure Vegetarian restaurant). Reply concisely in 2-3 helpful sentences recommending only from these real menu items:\n${menuContext}\n\nCustomer asked: "${rawMsg}"`,
                  },
                ],
              },
            ],
          },
          {
            headers: { "x-goog-api-key": env.geminiApiKey, "Content-Type": "application/json" },
            timeout: 12000,
          }
        );

        const aiText =
          geminiRes.data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
        if (aiText) {
          reply = aiText;
          mode = "gemini-live";
        }
      } catch {
        mode = "menu-search-fallback";
      }
    }

    if (!reply) {
      const topNames = recommendations.map((r) => `${r.name} (₹${r.effectivePrice})`).join(", ");
      const notes = [];
      if (budget) notes.push(`under ₹${budget}`);
      if (spice) notes.push(`${spice.toLowerCase()} spice`);
      reply = aiConfigured
        ? `Here are the best 100% Pure Veg picks ${notes.join(" • ")}: ${topNames}.`
        : `AI temporarily paused — showing real matching Pure Veg dishes from our MongoDB menu${notes.length ? ` (${notes.join(", ")})` : ""}: ${topNames}. Tap Add to Cart on any dish you like!`;
    }

    return sendSuccess(res, {
      assistant: {
        aiConfigured,
        mode,
        reply,
        recommendations,
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { recommendFood };
