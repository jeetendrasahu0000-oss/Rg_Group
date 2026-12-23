const axios = require("axios");

// Send OTP using APITxT
const sendOTP = async (mobile, otp) => {
  try {
    const bearerKey = process.env.APITXT_API_KEY || process.env.APITXT_AUTH_KEY;
    const response = await axios.post(
      `${process.env.APITXT_BASE_URL}/api/sendOTP`,
      {
        authkey: process.env.APITXT_AUTH_KEY,
        mobile: mobile,
        otp: otp,
        channel: "sms",
      },
      {
        headers: {
          Authorization: `Bearer ${bearerKey}`,
          "Content-Type": "application/json",
        },
        timeout: 15000,
      }
    );

    return response.data;

  } catch (error) {
    console.error(
      "APITxT OTP Error:",
      error.response?.data || error.message
    );

    throw new Error("OTP could not be sent!");
  }
};

module.exports = {
  sendOTP,
};