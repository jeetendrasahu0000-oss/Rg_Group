const crypto = require("crypto");

// Generate 4 Digit OTP
const generateOTP = () => {
  return crypto.randomInt(1000, 10000).toString();
};

// Hash OTP
const hashOTP = (otp) => {
  return crypto
    .createHash("sha256")
    .update(otp)
    .digest("hex");
};

// Verify OTP
const verifyOTP = (otp, hashedOTP) => {
  const inputHash = hashOTP(otp);

  return crypto.timingSafeEqual(
    Buffer.from(inputHash, "hex"),
    Buffer.from(hashedOTP, "hex")
  );
};

module.exports = {
  generateOTP,
  hashOTP,
  verifyOTP,
};