require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const cloudinary = require("../config/cloudinary");
const { connectMongo } = require("../config/mongo");
const { Product, MediaAsset } = require("../models/mongo");

const BASE = "C:\\Users\\JEETENDRA SAHU\\.gemini\\antigravity\\brain\\89a21c56-44a7-482a-8199-72680bd7773c";

const IMAGE_MAP = [
  { slug: "royal-paneer-dum-biryani", file: path.join(BASE, "royal_paneer_dum_biryani_1797926752999.jpg") },
  { slug: "shahi-mushroom-dum-biryani", file: path.join(BASE, "shahi_mushroom_dum_biryani_1797926716914.jpg") },
  { slug: "desi-ghee-nawabi-biryani", file: path.join(BASE, "nawabi_veg_biryani_matka_1797926714550.jpg") },
  { slug: "butter-paneer-handi-biryani", file: path.join(BASE, "butter_paneer_handi_biryani_1797926713720.jpg") },
  { slug: "subz-mix-veg-dum-biryani", file: path.join(BASE, "subz_mix_veg_dum_biryani_1797926718361.jpg") },
  { slug: "soya-chaap-royal-biryani", file: path.join(BASE, "soya_chaap_royal_biryani_1797926717874.jpg") },
  { slug: "crisp-mysore-masala-dosa", file: path.join(BASE, "mysore_masala_dosa_1797926744930.jpg") },
  { slug: "ghee-podi-button-idli", file: path.join(BASE, "ghee_podi_button_idli_1797926736269.jpg") },
  { slug: "royal-kesar-pista-lassi", file: path.join(BASE, "royal_kesar_pista_lassi_1797926741972.jpg") },
  { slug: "spiced-royal-masala-chaas", file: path.join(BASE, "royal_masala_chaas_1797926731119.jpg") },
  { slug: "royal-family-biryani-feast", file: path.join(BASE, "royal_family_veg_biryani_feast_1797926742609.jpg") },
  { slug: "maharaja-pure-veg-thali", file: path.join(BASE, "maharaja_pure_veg_thali_1797926740487.jpg") },
];

async function run() {
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    throw new Error("Cloudinary credentials are missing in Backend/.env");
  }
  await connectMongo();

  const results = [];

  for (const item of IMAGE_MAP) {
    if (!fs.existsSync(item.file)) {
      throw new Error(`Image file missing for ${item.slug}: ${item.file}`);
    }

    const product = await Product.findOne({ slug: item.slug });
    if (!product) {
      throw new Error(`Product not found in MongoDB: ${item.slug}`);
    }

    const upload = await cloudinary.uploader.upload(item.file, {
      folder: "rg-biryani-king/products",
      public_id: item.slug,
      overwrite: true,
      resource_type: "image",
      quality: "auto",
      fetch_format: "auto",
    });

    // Preserve all other product fields — ONLY update images array
    product.images = [upload.secure_url];
    await product.save();

    // Upsert MediaAsset so it appears in Admin Media Library & is protected from accidental delete
    await MediaAsset.findOneAndUpdate(
      { publicId: upload.public_id },
      {
        $set: {
          publicId: upload.public_id,
          secureUrl: upload.secure_url,
          folder: "rg-biryani-king/products",
          filename: `${item.slug}.jpg`,
          format: upload.format || "jpg",
          width: upload.width || null,
          height: upload.height || null,
          bytes: upload.bytes || null,
          resourceType: "image",
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    results.push({
      slug: item.slug,
      name: product.name,
      price: product.price,
      discountPrice: product.discountPrice,
      publicId: upload.public_id,
      secureUrl: upload.secure_url,
      width: upload.width,
      height: upload.height,
      bytes: upload.bytes,
    });
    console.log(`UPLOADED: ${item.slug} -> ${upload.secure_url} (${upload.width}x${upload.height}, ${upload.bytes} bytes)`);
  }

  console.log(`\nTOTAL UPLOADED & SAVED: ${results.length}/12`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("UPLOAD FAILED:", err.message || err);
  process.exit(1);
});
