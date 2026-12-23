const db = require("../config/db");

// Create OTP Table
db.exec(`
  CREATE TABLE IF NOT EXISTS otps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mobile TEXT NOT NULL,
    otp_hash TEXT NOT NULL,
    expires_at DATETIME NOT NULL,
    attempts INTEGER DEFAULT 0,
    verified INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Save OTP
const saveOTP = db.prepare(`
  INSERT INTO otps (mobile, otp_hash, expires_at)
  VALUES (?, ?, ?)
`);

// Find Latest OTP
const findLatestOTP = db.prepare(`
  SELECT * FROM otps
  WHERE mobile = ? AND verified = 0
  ORDER BY id DESC
  LIMIT 1
`);

// Update OTP Attempts
const updateOTPAttempts = db.prepare(`
  UPDATE otps
  SET attempts = attempts + 1
  WHERE id = ?
`);

// Mark OTP Verified
const markOTPVerified = db.prepare(`
  UPDATE otps
  SET verified = 1
  WHERE id = ?
`);

// Export Functions
module.exports = {
  saveOTP,
  findLatestOTP,
  updateOTPAttempts,
  markOTPVerified,
};

console.log("OTP Table Created Successfully!");