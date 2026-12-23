const cloudinary = require("../config/cloudinary");

// Upload Image Controller
const uploadImage = async (req, res) => {
  try {
    // Check image
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select an image!",
      });
    }

    // Upload image to Cloudinary
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "rg-biryani-king",
          resource_type: "image",
        },
        (error, result) => {
          if (error) {
            reject(error);
          } else {
            resolve(result);
          }
        }
      );

      stream.end(req.file.buffer);
    });

    return res.status(200).json({
      success: true,
      message: "Image uploaded successfully!",
      image: {
        url: result.secure_url,
        public_id: result.public_id,
      },
    });

  } catch (error) {
    console.error("Cloudinary Upload Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Image upload failed!",
    });
  }
};

module.exports = {
  uploadImage,
};