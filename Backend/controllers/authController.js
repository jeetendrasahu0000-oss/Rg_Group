const { OAuth2Client } = require("google-auth-library");
const { User, Otp, RefreshToken } = require("../models/mongo");
const { generateOTP, hashOTP, verifyOTP: checkOTP } = require("../utils/otp");
const {
  REFRESH_TTL_MS,
  hashToken,
  isAdminRole,
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  generateProfileToken,
  verifyProfileToken,
  getRefreshExpiryDate,
} = require("../utils/jwt");
const { sendOTP } = require("../services/otpService");
const { env } = require("../config/env");

const googleClient = new OAuth2Client(env.googleClientId);

const OTP_EXPIRY_MS = 3 * 60 * 1000; // 3 minutes
const OTP_RESEND_COOLDOWN_MS = 45 * 1000; // 45 seconds
const OTP_MAX_ATTEMPTS = 3;
const REFRESH_COOKIE_NAME = "rg_refresh_token";

const isValidMobile = (mobile) => /^[6-9]\d{9}$/.test(String(mobile || ""));
const isValidName = (name) =>
  typeof name === "string" && name.trim().length >= 2 && name.trim().length <= 80;

const serializeUser = (user) => ({
  id: String(user._id),
  name: user.name || null,
  mobile: user.mobile || null,
  email: user.email || null,
  profile_photo: user.profilePhoto || null,
  profilePhoto: user.profilePhoto || null,
  role: user.role || "customer",
  is_admin: isAdminRole(user.role) ? 1 : 0,
  managedOutletId: user.managedOutletId ? String(user.managedOutletId) : null,
  loginMethod: user.loginMethod || "mobile",
  loyaltyTier: user.loyaltyTier || "Bronze",
  rewardPoints: user.rewardPoints || 0,
  walletBalance: user.walletBalance || 0,
  dateOfBirth: user.dateOfBirth || null,
  createdAt: user.createdAt,
});

const setRefreshCookie = (res, refreshToken) => {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? "none" : "lax",
    path: "/api/auth",
    maxAge: REFRESH_TTL_MS, // 90 days persistent session
  });
};

const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? "none" : "lax",
    path: "/api/auth",
  });
};

const issueSessionTokens = async (user, req, res) => {
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  const tokenHash = hashToken(refreshToken);

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    userAgent: String(req.headers["user-agent"] || "").slice(0, 240),
    ipAddress: String(req.ip || "").slice(0, 64),
    expiresAt: getRefreshExpiryDate(),
  });

  setRefreshCookie(res, refreshToken);
  return { accessToken, refreshToken };
};

// =================================
// 1. REQUEST OTP (APITxT + Cooldown + MongoDB Hash)
// =================================
const requestOTP = async (req, res) => {
  try {
    const { fullName, mobile, profileToken } = req.body || {};

    if (!isValidMobile(mobile)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 10-digit Indian mobile number!",
      });
    }

    let purpose = "login";
    if (profileToken) {
      verifyProfileToken(profileToken);
      purpose = "complete_profile";
    } else if (!isValidName(fullName)) {
      return res.status(400).json({
        success: false,
        message: "Please enter your full name (2-80 characters)!",
      });
    }

    // Enforce resend cooldown (45s)
    const recentOtp = await Otp.findOne({ mobile }).sort({ createdAt: -1 }).lean();
    if (recentOtp?.lastSentAt) {
      const elapsed = Date.now() - new Date(recentOtp.lastSentAt).getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        return res.status(429).json({
          success: false,
          message: `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
          retryAfterSeconds,
        });
      }
    }

    const otp = generateOTP();
    const otpHash = hashOTP(otp);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    // Send SMS via APITxT (never log OTP or API secrets)
    await sendOTP(mobile, otp);

    // Invalidate older unverified OTPs for this mobile
    await Otp.updateMany({ mobile, verified: false }, { $set: { verified: true } });

    await Otp.create({
      mobile,
      otpHash,
      expiresAt,
      attempts: 0,
      verified: false,
      purpose,
      lastSentAt: new Date(),
    });

    return res.status(200).json({
      success: true,
      message: "OTP sent successfully!",
      expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
      resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
    });
  } catch (error) {
    console.error("[Auth] Request OTP Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to send OTP right now. Please try again.",
    });
  }
};

// =================================
// 2. VERIFY OTP & CREATE/LOGIN USER (MongoDB + Refresh Rotation)
// =================================
const verifyLoginOTP = async (req, res) => {
  try {
    const { mobile, otp, fullName, profileToken } = req.body || {};

    if (!isValidMobile(mobile) || !/^\d{4}$/.test(String(otp || ""))) {
      return res.status(400).json({
        success: false,
        message: "Invalid mobile number or 4-digit OTP!",
      });
    }

    const otpRecord = await Otp.findOne({ mobile, verified: false }).sort({
      createdAt: -1,
    });

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: "Please request a new OTP!",
      });
    }

    if (otpRecord.expiresAt.getTime() < Date.now()) {
      otpRecord.verified = true;
      await otpRecord.save();
      return res.status(400).json({
        success: false,
        message: "OTP has expired! Please request a new one.",
      });
    }

    if (otpRecord.attempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: "Too many incorrect attempts. Please request a new OTP.",
      });
    }

    const isValid = checkOTP(String(otp), otpRecord.otpHash);
    if (!isValid) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - otpRecord.attempts);
      return res.status(400).json({
        success: false,
        message:
          remaining > 0
            ? `Incorrect OTP! ${remaining} attempt(s) remaining.`
            : "Maximum incorrect attempts reached. Please request a new OTP.",
        attemptsRemaining: remaining,
      });
    }

    let user;

    if (profileToken) {
      // Google account mobile verification & linking
      const profile = verifyProfileToken(profileToken);
      user = await User.findById(profile.id);

      if (!user || !user.isActive || user.isBlocked) {
        return res.status(403).json({
          success: false,
          message: "Account is inactive or blocked.",
        });
      }

      const existingMobile = await User.findOne({ mobile });
      if (existingMobile && String(existingMobile._id) !== String(user._id)) {
        return res.status(409).json({
          success: false,
          message: "This mobile number is already registered with another account!",
        });
      }

      user.mobile = mobile;
      user.lastLoginAt = new Date();
      await user.save();
    } else {
      // Standard mobile registration / login (role ALWAYS stays customer on new signup)
      if (!isValidName(fullName)) {
        return res.status(400).json({
          success: false,
          message: "Please enter your full name!",
        });
      }

      user = await User.findOne({ mobile });
      if (user) {
        if (!user.isActive || user.isBlocked) {
          return res.status(403).json({
            success: false,
            message: "Your account is inactive or blocked.",
          });
        }
        user.name = fullName.trim();
        user.lastLoginAt = new Date();
        await user.save();
      } else {
        user = await User.create({
          name: fullName.trim(),
          mobile,
          loginMethod: "mobile",
          role: "customer",
          isActive: true,
          lastLoginAt: new Date(),
        });
      }
    }

    otpRecord.verified = true;
    await otpRecord.save();

    const { accessToken, refreshToken } = await issueSessionTokens(user, req, res);

    return res.status(200).json({
      success: true,
      message: "Login successful!",
      token: accessToken, // backward compatible with existing Login.jsx
      accessToken,
      refreshToken,
      user: serializeUser(user),
    });
  } catch (error) {
    console.error("[Auth] Verify OTP Error:", error.message);
    return res.status(401).json({
      success: false,
      message: "OTP verification failed!",
    });
  }
};

// =================================
// 3. GOOGLE LOGIN (Server-verified ID Token + Account Linking)
// =================================
const googleLogin = async (req, res) => {
  try {
    const { idToken } = req.body || {};

    if (!idToken) {
      return res.status(400).json({
        success: false,
        message: "Google ID Token is required!",
      });
    }

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.googleClientId,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.email_verified) {
      return res.status(401).json({
        success: false,
        message: "Google email is not verified!",
      });
    }

    const googleId = payload.sub;
    const email = String(payload.email || "").toLowerCase();
    const name = payload.name || null;
    const photo = payload.picture || null;

    let user = await User.findOne({ googleId });

    if (!user) {
      user = await User.findOne({ email });
      if (user) {
        // Safely link Google ID to existing verified email account
        user.googleId = googleId;
        if (photo && !user.profilePhoto) user.profilePhoto = photo;
        await user.save();
      } else {
        user = await User.create({
          name,
          email,
          googleId,
          profilePhoto: photo,
          loginMethod: "google",
          role: "customer",
          isActive: true,
        });
      }
    } else if (photo && !user.profilePhoto) {
      user.profilePhoto = photo;
      await user.save();
    }

    if (!user.isActive || user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive or blocked.",
      });
    }

    if (!user.mobile) {
      return res.status(200).json({
        success: true,
        requires_profile: true,
        profile_token: generateProfileToken(user),
        message: "Please verify your mobile number to complete your profile!",
        user: serializeUser(user),
      });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const { accessToken, refreshToken } = await issueSessionTokens(user, req, res);

    return res.status(200).json({
      success: true,
      requires_profile: false,
      message: "Google Login Successful!",
      token: accessToken,
      accessToken,
      refreshToken,
      user: serializeUser(user),
    });
  } catch (error) {
    console.error("[Auth] Google Login Error:", error.message);
    return res.status(401).json({
      success: false,
      message: "Google Login Failed!",
    });
  }
};

// =================================
// 4. REFRESH TOKEN ROTATION (With Reuse Detection)
// =================================
const refreshSession = async (req, res) => {
  try {
    const incomingToken =
      req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

    if (!incomingToken) {
      return res.status(401).json({
        success: false,
        message: "Refresh token missing.",
      });
    }

    const decoded = verifyRefreshToken(incomingToken);
    const tokenHash = hashToken(incomingToken);

    const existing = await RefreshToken.findOne({ tokenHash });
    if (!existing) {
      return res.status(401).json({
        success: false,
        message: "Session not found. Please log in again.",
      });
    }

    // Reuse detection: revoked token presented -> revoke all user sessions
    if (existing.revokedAt) {
      await RefreshToken.updateMany(
        { userId: existing.userId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      clearRefreshCookie(res);
      return res.status(401).json({
        success: false,
        message: "Security alert: session token reused. Please log in again.",
      });
    }

    if (existing.expiresAt.getTime() < Date.now()) {
      clearRefreshCookie(res);
      return res.status(401).json({
        success: false,
        message: "Refresh token expired. Please log in again.",
      });
    }

    const user = await User.findById(decoded.id);
    if (!user || !user.isActive || user.isBlocked) {
      clearRefreshCookie(res);
      return res.status(403).json({
        success: false,
        message: "Account is inactive or blocked.",
      });
    }

    // Rotate: revoke old token and issue brand new pair
    existing.revokedAt = new Date();
    await existing.save();

    const { accessToken, refreshToken } = await issueSessionTokens(user, req, res);

    return res.status(200).json({
      success: true,
      token: accessToken,
      accessToken,
      refreshToken,
      user: serializeUser(user),
    });
  } catch (error) {
    clearRefreshCookie(res);
    return res.status(401).json({
      success: false,
      message: "Invalid or expired refresh token.",
    });
  }
};

// =================================
// 5. LOGOUT & SESSION MANAGEMENT
// =================================
const logout = async (req, res) => {
  try {
    const incomingToken =
      req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

    if (incomingToken) {
      await RefreshToken.updateOne(
        { tokenHash: hashToken(incomingToken), revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }

    clearRefreshCookie(res);
    return res.status(200).json({
      success: true,
      message: "Logged out successfully.",
    });
  } catch (error) {
    clearRefreshCookie(res);
    return res.status(200).json({
      success: true,
      message: "Logged out.",
    });
  }
};

const logoutAll = async (req, res) => {
  try {
    await RefreshToken.updateMany(
      { userId: req.user.id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    clearRefreshCookie(res);
    return res.status(200).json({
      success: true,
      message: "Signed out from all devices.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to revoke all sessions.",
    });
  }
};

const getSessions = async (req, res) => {
  try {
    const sessions = await RefreshToken.find({
      userId: req.user.id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .select("userAgent ipAddress createdAt expiresAt")
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return res.status(200).json({
      success: true,
      sessions,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch active sessions.",
    });
  }
};

// =================================
// 6. CURRENT USER & PROFILE UPDATE (STRICT ALLOWLIST)
// =================================
const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user,
  });
};

const updateProfile = async (req, res) => {
  try {
    const { name, email, profilePhoto, dateOfBirth } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      if (!isValidName(name)) {
        return res.status(400).json({
          success: false,
          message: "Full name must be between 2 and 80 characters.",
        });
      }
      updates.name = name.trim();
    }

    if (email !== undefined && email !== null && email !== "") {
      const normalized = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid email address.",
        });
      }
      const conflict = await User.findOne({
        email: normalized,
        _id: { $ne: req.user.id },
      }).lean();
      if (conflict) {
        return res.status(409).json({
          success: false,
          message: "This email is already used by another account.",
        });
      }
      updates.email = normalized;
    }

    if (profilePhoto !== undefined && typeof profilePhoto === "string") {
      if (profilePhoto === "" || /^https?:\/\//i.test(profilePhoto)) {
        updates.profilePhoto = profilePhoto || null;
      }
    }

    if (dateOfBirth !== undefined) {
      const parsed = dateOfBirth ? new Date(dateOfBirth) : null;
      if (parsed && Number.isNaN(parsed.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid date of birth.",
        });
      }
      updates.dateOfBirth = parsed;
    }

    // Explicitly NEVER allow role, walletBalance, rewardPoints, isActive, isBlocked from frontend
    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully!",
      user: serializeUser(updated),
    });
  } catch (error) {
    console.error("[Auth] Update Profile Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to update profile.",
    });
  }
};

module.exports = {
  requestOTP,
  verifyLoginOTP,
  googleLogin,
  refreshSession,
  logout,
  logoutAll,
  getSessions,
  getMe,
  updateProfile,
  serializeUser,
};
