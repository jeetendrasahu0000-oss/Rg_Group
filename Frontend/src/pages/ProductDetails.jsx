import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  Star,
  Clock,
  Flame,
  Users,
  Plus,
  Minus,
  ShoppingBag,
  Check,
  MapPin,
} from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import PureVegBadge from "../components/home/PureVegBadge";
import FoodVisual from "../components/home/FoodVisual";
import { useLocationContext } from "../context/LocationContext";
import { useCart } from "../context/CartContext";
import { fetchProductDetail } from "../services/catalogService";

const ProductDetails = () => {
  const { slug } = useParams();
  const { place, location } = useLocationContext();
  const { addItem } = useCart();

  const [data, setData] = useState({ product: null, related: [], reviews: [] });
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState(0);
  const [qty, setQty] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [selectedAddOns, setSelectedAddOns] = useState([]);
  const [instructions, setInstructions] = useState("");
  const [addedToast, setAddedToast] = useState(false);

  const userLat = place?.latitude ?? location?.latitude;
  const userLng = place?.longitude ?? location?.longitude;

  useEffect(() => {
    setLoading(true);
    setActiveImage(0);
    setQty(1);
    setSelectedAddOns([]);
    setInstructions("");

    const coords =
      Number.isFinite(userLat) && Number.isFinite(userLng)
        ? { lat: userLat, lng: userLng }
        : null;

    fetchProductDetail(slug, coords)
      .then((res) => {
        setData({
          product: res?.product || null,
          related: res?.related || [],
          reviews: res?.reviews || [],
        });
        if (res?.product?.variants?.length) {
          setSelectedVariant(res.product.variants[0]);
        } else {
          setSelectedVariant(null);
        }
      })
      .catch(() => setData({ product: null, related: [], reviews: [] }))
      .finally(() => setLoading(false));
  }, [slug, userLat, userLng]);

  if (loading) {
    return (
      <div className="min-h-screen">
        <Header />
        <main className="mx-auto max-w-6xl px-4 pt-32 pb-24">
          <div className="animate-pulse grid gap-8 lg:grid-cols-2">
            <div className="aspect-square rounded-3xl bg-[#790d16]/10" />
            <div className="space-y-4">
              <div className="h-8 w-3/4 rounded bg-[#790d16]/10" />
              <div className="h-4 w-full rounded bg-[#790d16]/10" />
              <div className="h-12 w-1/3 rounded bg-[#790d16]/10" />
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { product, related, reviews } = data;
  if (!product) {
    return (
      <div className="min-h-screen">
        <Header />
        <main className="mx-auto max-w-3xl px-4 pt-36 pb-24 text-center">
          <h1 className="text-2xl font-semibold text-[#33221c]">Dish not found</h1>
          <Link
            to="/menu"
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#790d16] px-5 py-2.5 text-sm text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Menu
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const basePrice = selectedVariant
    ? selectedVariant.price
    : product.effectivePrice ?? product.discountPrice ?? product.price;
  const addOnsTotal = selectedAddOns.reduce((sum, a) => sum + (a.price || 0), 0);
  const unitPrice = basePrice + addOnsTotal;
  const totalPrice = unitPrice * qty;
  const gallery = product.images?.length ? product.images : [""];
  const outOfStock = product.stockStatus === "OUT_OF_STOCK";

  const toggleAddOn = (addOn) => {
    setSelectedAddOns((prev) =>
      prev.some((x) => x.name === addOn.name)
        ? prev.filter((x) => x.name !== addOn.name)
        : [...prev, addOn]
    );
  };

  const handleAddToCart = async () => {
    try {
      await addItem({
        productId: product._id,
        slug: product.slug,
        name: product.name,
        image: product.images?.[0] || "",
        variantLabel: selectedVariant?.label || null,
        addOns: selectedAddOns,
        specialInstructions: instructions.trim(),
        unitPrice,
        quantity: qty,
      });
      setAddedToast(true);
      setTimeout(() => setAddedToast(false), 2500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-6xl px-4 pt-32 pb-24 sm:px-6 lg:px-8">
        <Link
          to="/menu"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#790d16] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Menu
        </Link>

        <div className="grid gap-8 rounded-[2rem] border border-[#790d16]/12 bg-white/92 p-5 shadow-md backdrop-blur-xl sm:p-8 lg:grid-cols-12">
          {/* Gallery */}
          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3.6] overflow-hidden rounded-3xl">
              <FoodVisual
                src={gallery[activeImage]}
                alt={product.name}
                slug={product.slug}
              />
              <div className="absolute left-4 top-4 flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 shadow-sm">
                <PureVegBadge size="sm" showLabel />
              </div>
              {product.isBestseller && (
                <div className="absolute right-4 top-4 rounded-full bg-[#790d16] px-3 py-1 text-[11px] font-medium text-[#f8c28b]">
                  Bestseller
                </div>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto">
                {gallery.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveImage(i)}
                    className={`h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 ${
                      activeImage === i ? "border-[#790d16]" : "border-transparent"
                    }`}
                  >
                    <FoodVisual src={img} alt={product.name} slug={product.slug} compact />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info & Customization */}
          <div className="flex flex-col lg:col-span-6">
            <p className="text-xs font-medium tracking-widest uppercase text-[#790d16]/70">
              {product.categoryId?.name || "Royal Specialty"}
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-[#33221c] sm:text-3xl">
              {product.name}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#33221c]/70">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fff5f3] px-2.5 py-1 text-[#790d16]">
                <Star className="h-3.5 w-3.5 fill-[#f59e0b] text-[#f59e0b]" />
                {Number(product.rating || 4.7).toFixed(1)} ({product.ratingCount || 0})
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#790d16]" /> {product.prepTimeMins || 22} mins
              </span>
              <span className="inline-flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-[#c2410c]" /> {product.spiceLevel}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#790d16]" /> {product.servingSize}
              </span>
            </div>

            {product.routedOutlet && (
              <div className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full border border-[#790d16]/15 bg-[#fff5f3] px-3 py-1 text-[11px] text-[#790d16]">
                <MapPin className="h-3 w-3" />
                Prepared fresh at <strong>{product.routedOutlet.area}</strong>
                {outOfStock ? " • Out of Stock" : ` • ${product.stockStatus.replace("_", " ")}`}
              </div>
            )}

            <p className="mt-4 text-sm leading-relaxed text-[#33221c]/75">
              {product.description}
            </p>

            {/* Price */}
            <div className="mt-4 flex items-baseline gap-2.5">
              <span className="text-3xl font-semibold text-[#790d16]">₹{basePrice}</span>
              {basePrice < product.price && (
                <span className="text-base text-[#33221c]/40 line-through">₹{product.price}</span>
              )}
            </div>

            {/* Ingredients */}
            {product.ingredients?.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold text-[#33221c]">Ingredients</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {product.ingredients.map((ing) => (
                    <span
                      key={ing}
                      className="rounded-full border border-[#790d16]/12 bg-[#fffdf8] px-3 py-1 text-[11px] text-[#33221c]/75"
                    >
                      {ing}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Variants */}
            {product.variants?.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold text-[#33221c]">Portion / Size</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {product.variants.map((v) => (
                    <button
                      key={v.label}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-medium ${
                        selectedVariant?.label === v.label
                          ? "border-[#790d16] bg-[#790d16] text-white"
                          : "border-[#790d16]/15 bg-white text-[#33221c]"
                      }`}
                    >
                      {v.label} — ₹{v.price}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Add-ons */}
            {product.addOns?.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold text-[#33221c]">Royal Add-Ons</p>
                <div className="mt-2 space-y-2">
                  {product.addOns.map((a) => {
                    const checked = selectedAddOns.some((x) => x.name === a.name);
                    return (
                      <label
                        key={a.name}
                        className="flex cursor-pointer items-center justify-between rounded-xl border border-[#790d16]/12 px-3 py-2 text-xs"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAddOn(a)}
                            className="accent-[#790d16]"
                          />
                          {a.name}
                        </span>
                        <span className="font-medium text-[#790d16]">+₹{a.price}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cooking Instructions */}
            <div className="mt-4">
              <label className="text-xs font-semibold text-[#33221c]">
                Special Cooking Instructions (optional)
              </label>
              <textarea
                rows={2}
                maxLength={250}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g., Less spicy, extra mint chutney, no raw onions..."
                className="mt-1.5 w-full rounded-xl border border-[#790d16]/15 bg-[#fffdf8] p-3 text-xs focus:border-[#790d16] focus:outline-none"
              />
            </div>

            {/* Quantity & Add to Cart */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-3 rounded-full border border-[#790d16]/20 bg-[#fff5f3] px-3 py-2">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="rounded-full p-1 text-[#790d16] hover:bg-white"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-6 text-center text-sm font-semibold">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(20, q + 1))}
                  className="rounded-full p-1 text-[#790d16] hover:bg-white"
                  aria-label="Increase quantity"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAddToCart}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#790d16] to-[#5a0a11] px-6 py-3 text-sm font-medium text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
              >
                {addedToast ? (
                  <>
                    <Check className="h-4 w-4" /> Added to Cart
                  </>
                ) : outOfStock ? (
                  "Currently Out of Stock"
                ) : (
                  <>
                    <ShoppingBag className="h-4 w-4" /> Add to Cart • ₹{totalPrice}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Reviews */}
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-[#33221c]">Customer Reviews</h2>
          {reviews.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-dashed border-[#790d16]/20 bg-white/80 p-6 text-center text-xs text-[#33221c]/60">
              No verified reviews for this dish yet.
            </p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {reviews.map((r) => (
                <div key={r.id} className="rounded-2xl border border-[#790d16]/12 bg-white/90 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{r.name}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-[#790d16]">
                      <Star className="h-3.5 w-3.5 fill-[#f59e0b] text-[#f59e0b]" /> {r.rating}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#33221c]/75">{r.comment}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Related Products */}
        {related.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-5 text-xl font-semibold text-[#33221c]">
              You May Also <span className="text-[#790d16]">Love</span>
            </h2>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {related.map((item) => (
                <Link
                  key={item._id}
                  to={`/product/${item.slug}`}
                  className="group overflow-hidden rounded-2xl border border-[#790d16]/10 bg-white/90 p-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="aspect-[4/3] overflow-hidden rounded-xl">
                    <FoodVisual src={item.images?.[0]} alt={item.name} slug={item.slug} compact />
                  </div>
                  <p className="mt-2 line-clamp-1 text-sm font-medium text-[#33221c] group-hover:text-[#790d16]">
                    {item.name}
                  </p>
                  <p className="text-xs font-semibold text-[#790d16]">
                    ₹{item.effectivePrice ?? item.discountPrice ?? item.price}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default ProductDetails;
