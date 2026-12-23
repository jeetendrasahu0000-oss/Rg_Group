const axios = require("axios");
const {
  generateOTP,
  hashOTP,
} = require("../utils/otp");

const {
  saveOTP,
} = require("../models/otpModel");

// Send OTP Controller
const sendOTP = async (req, res) => {
  try {
    const { mobile } = req.body;

    if (!/^[6-9]\d{9}$/.test(mobile || "")) {
      return res.status(400).json({
        success: false,
        message: "Valid Indian mobile number required!",
      });
    }

    // Generate 4 digit OTP
    const otp = generateOTP();

    // Hash OTP
    const otpHash = hashOTP(otp);

    // OTP expiry: 3 minutes
    const expiresAt = new Date(Date.now() + 3 * 60 * 1000)
      .toISOString();

    // Send OTP through APITxT
    const response = await axios.post(
      "https://apitxt.com/api/sendOTP",
      {
        authkey: process.env.APITXT_AUTH_KEY,
        mobile: `91${mobile}`,
        otp: otp,
        channel: "sms",
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.APITXT_API_KEY}`,
        },
      }
    );

    if (response.data.status !== "success") {
      return res.status(502).json({
        success: false,
        message: "OTP SMS could not be sent!",
      });
    }

    // Save OTP only after successful SMS request
    saveOTP.run(mobile, otpHash, expiresAt);

    return res.json({
      success: true,
      message: "OTP sent successfully!",
    });

  } catch (error) {
    console.error(
      "OTP Send Error:",
      error.response?.data || error.message
    );

    return res.status(500).json({
      success: false,
      message: "Unable to send OTP. Please try again!",
    });
  }
};

module.exports = {
  sendOTP,
};