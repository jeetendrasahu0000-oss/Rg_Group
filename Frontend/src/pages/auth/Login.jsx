import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  Check,
  AlertCircle,
  Phone,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
  UserRound,
} from "lucide-react";
import Footer from "../../components/Footer";
import Header from "../../components/Header";
import { useAuth } from "../../context/AuthContext";

const API_URL = `${(import.meta.env.VITE_API_BASE_URL || "http://localhost:5055/api").replace(/\/$/, "")}/auth`;
const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
const GSI_SCRIPT_SRC = "https://accounts.google.com/gsi/client";

// Module-level guard so Google Identity Services is initialized only once per client ID
let gsiInitializedClientId = null;
let gsiScriptPromise = null;

function ensureGsiScriptLoaded(timeoutMs = 8000) {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser environment unavailable."));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google);
  }
  if (gsiScriptPromise) {
    return gsiScriptPromise;
  }

  gsiScriptPromise = new Promise((resolve, reject) => {
    let settled = false;
    let pollTimer = null;

    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (pollTimer) clearInterval(pollTimer);
      if (err) {
        gsiScriptPromise = null; // allow clean retry
        reject(err);
      } else {
        resolve(val);
      }
    };

    const timer = setTimeout(() => {
      finish(new Error("Google Sign-In timed out. Please retry."));
    }, timeoutMs);

    let script = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.addEventListener("error", () => {
      finish(new Error("Google Sign-In script was blocked or failed to load."));
    });

    pollTimer = setInterval(() => {
      if (window.google?.accounts?.id) {
        finish(null, window.google);
      }
    }, 150);
  });

  return gsiScriptPromise;
}

/* ================= 3D ANIMATION STYLES ================= */

const login3dCss = `
@keyframes rg-float-slow {
  0%, 100% {
    transform: translate3d(0, 0px, 24px);
  }
  50% {
    transform: translate3d(0, -7px, 24px);
  }
}

@keyframes rg-card-flip-in {
  0% {
    opacity: 0;
    transform: perspective(900px) rotateY(-8deg) translateY(12px) scale(0.97);
  }
  100% {
    opacity: 1;
    transform: perspective(900px) rotateY(0deg) translateY(0) scale(1);
  }
}

.rg-float-card {
  animation: rg-float-slow 5.5s ease-in-out infinite;
}

.rg-step-enter {
  animation: rg-card-flip-in 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
}

@media (prefers-reduced-motion: reduce) {
  .rg-float-card,
  .rg-step-enter {
    animation: none;
  }
}
`;

/* ================= 3D VIDEO-LIKE CINEMATIC CANVAS ================= */

const VERT_SHADER = `
  attribute vec2 a_pos;
  void main() {
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAG_SHADER = `
  precision highp float;
  uniform float u_time;
  uniform vec2 u_res;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_res.xy;
    vec2 p = (gl_FragCoord.xy - 0.5 * u_res.xy) / min(u_res.x, u_res.y);

    float t = u_time * 0.24;

    // Flowing 3D-like silk & aromatic steam domain warp
    vec2 q = vec2(
      fbm(p * 1.8 + vec2(0.0, -t * 0.7)),
      fbm(p * 1.8 + vec2(5.2, 1.3 - t * 0.5))
    );

    vec2 r = vec2(
      fbm(p * 2.1 + 3.2 * q + vec2(1.7, 9.2 - t * 0.8)),
      fbm(p * 2.1 + 3.2 * q + vec2(8.3, 2.8 - t * 0.6))
    );

    float f = fbm(p * 1.6 + 2.4 * r - vec2(0.0, t * 0.4));

    vec3 deepEspresso = vec3(0.16, 0.02, 0.04);
    vec3 royalMaroon  = vec3(0.47, 0.05, 0.11);
    vec3 warmCrimson  = vec3(0.64, 0.10, 0.16);
    vec3 saffronGold  = vec3(0.88, 0.65, 0.28);
    vec3 softPeach    = vec3(0.98, 0.79, 0.56);

    vec3 col = mix(deepEspresso, royalMaroon, smoothstep(0.15, 0.65, f));
    col = mix(col, warmCrimson, smoothstep(0.35, 0.8, length(q)) * 0.65);

    // Golden saffron silk ribbons
    float ribbon = smoothstep(0.58, 0.88, f * 0.65 + r.x * 0.45);
    col = mix(col, saffronGold, ribbon * 0.42);
    col = mix(col, softPeach, pow(ribbon, 2.5) * 0.28);

    // Rising glowing spice / ember particles
    float embers = 0.0;
    for (int i = 0; i < 14; i++) {
      float fi = float(i);
      float speed = 0.12 + hash(vec2(fi, 1.0)) * 0.14;
      float px = (hash(vec2(fi, 2.0)) - 0.5) * 1.8 + sin(u_time * 0.5 + fi) * 0.08;
      float py = fract(hash(vec2(fi, 3.0)) + u_time * speed) * 2.2 - 1.1;
      float d = length(p - vec2(px, py));
      float size = 0.012 + hash(vec2(fi, 4.0)) * 0.022;
      embers += smoothstep(size, 0.0, d) * (0.35 + 0.65 * sin(u_time * 1.5 + fi));
    }

    col += softPeach * embers * 0.55;

    // Subtle vignette for crisp text readability
    float vig = 1.0 - smoothstep(0.45, 1.35, length(p));
    col *= mix(0.65, 1.05, vig);

    // Darken bottom-left subtly where brand text sits
    float textSafe = smoothstep(0.95, 0.15, uv.y) * smoothstep(0.95, 0.1, uv.x);
    col = mix(col, deepEspresso, textSafe * 0.28);

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

const CinematicBrandCanvas = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const updateSize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(parent.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(parent.clientHeight * dpr));
    };

    updateSize();

    const gl =
      canvas.getContext("webgl", { antialias: true }) ||
      canvas.getContext("experimental-webgl", { antialias: true });

    // Canvas2D fallback if WebGL is unavailable
    if (!gl) {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const drawFallback = () => {
        updateSize();
        const { width, height } = canvas;
        const grad = ctx.createLinearGradient(0, 0, width, height);
        grad.addColorStop(0, "#4a060d");
        grad.addColorStop(0.55, "#790d16");
        grad.addColorStop(1, "#330408");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      };

      drawFallback();
      const ro = new ResizeObserver(drawFallback);
      if (canvas.parentElement) ro.observe(canvas.parentElement);
      return () => ro.disconnect();
    }

    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SHADER);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(prog, "a_pos");
    const timeLoc = gl.getUniformLocation(prog, "u_time");
    const resLoc = gl.getUniformLocation(prog, "u_res");

    const renderFrame = (sec) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(prog);
      gl.enableVertexAttribArray(posLoc);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(timeLoc, sec);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const ro = new ResizeObserver(() => {
      updateSize();
      if (reduce) renderFrame(2.5);
    });
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    let raf;
    const loop = (ms) => {
      if (!document.hidden) {
        renderFrame(ms / 1000);
      }
      raf = requestAnimationFrame(loop);
    };

    if (reduce) {
      renderFrame(2.5);
    } else {
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
};

/* ================= MAIN LOGIN COMPONENT ================= */

export default function Login({ adminMode = false }) {
  const { user: authUser, isAuthenticated, loading: authLoading } = useAuth();
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");

  const [otpSent, setOtpSent] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [loading, setLoading] = useState(false);

  const [status, setStatus] = useState({ type: "", text: "" });

  // Google Profile Completion
  const [googleProfile, setGoogleProfile] = useState(false);
  const [profileToken, setProfileToken] = useState("");
  const [googleUser, setGoogleUser] = useState(null);

  // Subtle 3D tilt state for right form card on desktop
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const googleButtonRef = useRef(null);
  const googleCallbackRef = useRef(null);
  const [googleReady, setGoogleReady] = useState(false);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [googleRetryCount, setGoogleRetryCount] = useState(0);
  const otpRefs = useRef([]);

  // Auto-redirect already-authenticated admin users away from /admin/login
  useEffect(() => {
    if (authLoading || !isAuthenticated || !authUser) return;
    if (adminMode && ["admin", "super_admin", "outlet_manager"].includes(authUser.role)) {
      window.location.replace("/admin");
    }
  }, [authLoading, isAuthenticated, authUser, adminMode]);

  // =================================
  // RESEND OTP COUNTDOWN
  // =================================

  useEffect(() => {
    if (resendTimer <= 0) return;
    const timer = setTimeout(() => setResendTimer((t) => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendTimer]);

  // Keep latest Google credential handler without re-initializing GSI
  googleCallbackRef.current = async (response) => {
    if (!response?.credential) {
      setStatus({
        type: "error",
        text: "Google did not return a sign-in credential. Please try again.",
      });
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      setGoogleAuthLoading(true);
      setLoading(true);
      setGoogleError("");
      setStatus({ type: "info", text: "Signing in with Google..." });

      const result = await fetch(`${API_URL}/google`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          idToken: response.credential,
        }),
        signal: controller.signal,
      });

      const data = await result.json();

      if (!result.ok) {
        throw new Error(data.message || "Google Login Failed!");
      }

      // Google user needs mobile verification
      if (data.requires_profile) {
        setGoogleProfile(true);
        setProfileToken(data.profile_token);
        setGoogleUser(data.user);

        setFullName(data.user.name || "");
        setStatus({
          type: "info",
          text: "Please enter your mobile number to complete your profile.",
        });
        return;
      }

      // Existing complete Google user
      localStorage.setItem("rg_token", data.token);
      if (data.refreshToken) {
        localStorage.setItem("rg_refresh_token", data.refreshToken);
      }
      localStorage.setItem("rg_user", JSON.stringify(data.user));
      window.dispatchEvent(new Event("rg-auth-change"));
      const role = data.user?.role;
      const goAdmin = adminMode || ["admin", "super_admin", "outlet_manager"].includes(role);
      window.location.href = goAdmin ? "/admin" : "/";
    } catch (error) {
      const message =
        error?.name === "AbortError"
          ? "Google sign-in request timed out. Please try again."
          : error?.message || "Google authentication failed. Please try again.";
      setStatus({ type: "error", text: message });
    } finally {
      clearTimeout(timeoutId);
      setGoogleAuthLoading(false);
      setLoading(false);
    }
  };

  // =================================
  // GOOGLE LOGIN INITIALIZATION (SINGLETON)
  // =================================

  useEffect(() => {
    if (googleProfile || otpSent) return undefined;

    if (!GOOGLE_CLIENT_ID) {
      setGoogleReady(false);
      setGoogleError("Google Sign-In is not configured. Please use Mobile OTP.");
      return undefined;
    }

    let cancelled = false;
    setGoogleError("");

    const mountGoogleButton = async () => {
      try {
        await ensureGsiScriptLoaded(8000);
        if (cancelled || !googleButtonRef.current || !window.google?.accounts?.id) {
          return;
        }

        if (gsiInitializedClientId !== GOOGLE_CLIENT_ID) {
          window.google.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (res) => googleCallbackRef.current?.(res),
            auto_select: false,
            cancel_on_tap_outside: true,
          });
          gsiInitializedClientId = GOOGLE_CLIENT_ID;
        }

        const parentWidth =
          googleButtonRef.current.parentElement?.clientWidth || 320;
        const btnWidth = Math.min(340, Math.max(240, parentWidth - 8));

        // Render button only once into the container
        if (!googleButtonRef.current.hasChildNodes()) {
          window.google.accounts.id.renderButton(googleButtonRef.current, {
            theme: "outline",
            size: "large",
            shape: "pill",
            text: "continue_with",
            width: btnWidth,
          });
        }

        setGoogleReady(true);
        setGoogleError("");
      } catch (err) {
        if (cancelled) return;
        setGoogleReady(false);
        setGoogleError(
          err?.message ||
            "Google Sign-In could not load. Please allow accounts.google.com or retry."
        );
      }
    };

    mountGoogleButton();

    return () => {
      cancelled = true;
    };
  }, [googleProfile, otpSent, googleRetryCount]);

  // =================================
  // REQUEST OTP
  // =================================

  const handleSendOTP = async (e) => {
    if (e) e.preventDefault();

    if (!googleProfile && fullName.trim().length < 2) {
      setStatus({ type: "error", text: "Please enter your full name." });
      return;
    }

    if (!/^[6-9]\d{9}$/.test(mobile)) {
      setStatus({
        type: "error",
        text: "Please enter a valid 10-digit mobile number.",
      });
      return;
    }

    try {
      setLoading(true);
      setStatus({ type: "", text: "" });

      const response = await fetch(`${API_URL}/request-otp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          mobile,
          ...(googleProfile && { profileToken }),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to send OTP.");
      }

      setOtpSent(true);
      setResendTimer(30);
      setStatus({ type: "success", text: "OTP sent successfully!" });

      setTimeout(() => {
        otpRefs.current[0]?.focus();
      }, 80);
    } catch (error) {
      setStatus({ type: "error", text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // =================================
  // VERIFY OTP
  // =================================

  const handleVerifyOTP = async (e) => {
    e.preventDefault();

    if (!/^\d{4}$/.test(otp)) {
      setStatus({ type: "error", text: "Please enter a valid 4-digit OTP." });
      return;
    }

    try {
      setLoading(true);
      setStatus({ type: "", text: "" });

      const response = await fetch(`${API_URL}/verify-otp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          mobile,
          otp,
          ...(googleProfile && { profileToken }),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "OTP verification failed.");
      }

      localStorage.setItem("rg_token", data.token);
      if (data.refreshToken) {
        localStorage.setItem("rg_refresh_token", data.refreshToken);
      }
      localStorage.setItem("rg_user", JSON.stringify(data.user));
      window.dispatchEvent(new Event("rg-auth-change"));
      const role = data.user?.role;
      const goAdmin = adminMode || ["admin", "super_admin", "outlet_manager"].includes(role);
      window.location.href = goAdmin ? "/admin" : "/";
    } catch (error) {
      setStatus({ type: "error", text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // =================================
  // 4-DIGIT OTP BOX HANDLERS
  // =================================

  const handleOtpChange = (index, value) => {
    const clean = value.replace(/\D/g, "");

    // Handle paste or mobile SMS autofill (e.g., "1234")
    if (clean.length > 1) {
      const sliced = clean.slice(0, 4);
      setOtp(sliced);
      const nextIdx = Math.min(sliced.length, 3);
      otpRefs.current[nextIdx]?.focus();
      return;
    }

    const digits = otp.padEnd(4, " ").split("");
    digits[index] = clean || " ";
    const nextOtp = digits.join("").trimEnd().replace(/ /g, "");
    setOtp(nextOtp);

    if (clean && index < 3) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  // =================================
  // 3D MOUSE TILT HANDLERS (DESKTOP)
  // =================================

  const handleFormMouseMove = (e) => {
    if (
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    setTilt({
      rx: (0.5 - y) * 5,
      ry: (x - 0.5) * 5,
      gx: x * 100,
      gy: y * 100,
    });
  };

  const resetFormTilt = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  };

  // =================================
  // LOGIN PAGE UI
  // =================================

  return (
    <>
      <style>{login3dCss}</style>
      <Header />

      <main className="relative min-h-[calc(100vh-80px)] overflow-hidden bg-gradient-to-br from-[#fffaf3] via-[#fff4e6] to-[#fcead5] px-3.5 py-5 sm:px-6 sm:py-8 lg:flex lg:items-center lg:justify-center lg:py-12">
        {/* Soft Ambient Background Blobs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-[#790d16]/[0.06] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 bottom-10 h-80 w-80 rounded-full bg-[#e6b75c]/20 blur-3xl"
        />

        {/* MAIN SPLIT CONTAINER */}
        <div className="relative mx-auto grid w-full max-w-[1060px] overflow-hidden rounded-[26px] border border-[#790d16]/10 bg-white shadow-[0_24px_70px_rgba(75,8,14,0.14)] lg:grid-cols-12 lg:rounded-[32px]">
          {/* ================= LEFT: 3D LIVE VIDEO-LIKE SHOWCASE ================= */}

          <div className="relative min-h-[195px] overflow-hidden bg-[#3a050b] text-white sm:min-h-[225px] lg:col-span-6 lg:min-h-[600px]">
            {/* Real-time 3D WebGL Flowing Silk, Saffron & Ember Backdrop */}
            <CinematicBrandCanvas />

            {/* Subtle Glass Overlay Texture */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#2a0307]/85 via-transparent to-[#2a0307]/30"
            />

            <div className="relative z-10 flex h-full flex-col justify-between p-6 pb-9 sm:p-8 sm:pb-10 lg:p-11">
              {/* Top Pill */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f8c28b]/30 bg-black/25 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#f8c28b] backdrop-blur-md">
                  <Sparkles size={11} />
                  Pure Veg • Multi-Cuisine
                </span>

                <span className="hidden items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-medium text-white/85 backdrop-blur-md sm:inline-flex">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  Fresh Kitchen Live
                </span>
              </div>

              {/* Center/Bottom Hero Copy */}
              <div className="my-auto py-4 lg:py-0">
                <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-white drop-shadow-sm sm:text-3xl lg:text-[42px] lg:leading-[1.12]">
                  Welcome to{" "}
                  <span className="bg-gradient-to-r from-[#ffd8a8] via-[#f8c28b] to-[#fff1db] bg-clip-text text-transparent">
                    RG Biryani King
                  </span>
                </h1>

                <p className="mt-2 max-w-md text-xs leading-relaxed text-white/80 sm:text-sm lg:mt-4 lg:text-[15px]">
                  Authentic flavours, royal taste, and 100% pure vegetarian
                  goodness delivered piping hot to your doorstep.
                </p>
              </div>

              {/* Desktop Floating 3D Feature Cards */}
              <div className="hidden gap-3 lg:grid lg:grid-cols-2">
                <div className="rg-float-card rounded-2xl border border-white/15 bg-white/[0.08] p-3.5 shadow-lg backdrop-blur-md">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f8c28b]/20 text-[#f8c28b]">
                      <ShieldCheck size={17} />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white">
                        100% Pure Veg
                      </p>
                      <p className="text-[11px] text-white/65">
                        Fresh & hygienic kitchen
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className="rg-float-card rounded-2xl border border-white/15 bg-white/[0.08] p-3.5 shadow-lg backdrop-blur-md"
                  style={{ animationDelay: "1.2s" }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f8c28b]/20 text-[#f8c28b]">
                      <Truck size={17} />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white">
                        Express Delivery
                      </p>
                      <p className="text-[11px] text-white/65">
                        स्वाद भी, शुद्धता भी!
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ================= RIGHT: 3D INTERACTIVE LOGIN FORM ================= */}

          <div
            onMouseMove={handleFormMouseMove}
            onMouseLeave={resetFormTilt}
            className="relative z-20 -mt-5 rounded-t-[26px] bg-white px-5 pb-7 pt-6 sm:px-8 sm:pb-9 sm:pt-8 lg:col-span-6 lg:mt-0 lg:flex lg:items-center lg:rounded-none lg:p-11"
            style={{ perspective: "1200px" }}
          >
            <div
              className="relative w-full transition-transform duration-200 ease-out"
              style={{
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                transformStyle: "preserve-3d",
              }}
            >
              {/* Subtle Cursor Specular Glow on Desktop */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 hidden rounded-3xl opacity-60 transition-opacity lg:block"
                style={{
                  background: `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(248, 194, 139, 0.14), transparent 70%)`,
                }}
              />

              <div className="relative">
                {/* Form Header */}
                <div className="mb-6">
                  <span className="inline-block rounded-full bg-[#790d16]/[0.07] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#790d16]">
                    RG Biryani King
                  </span>

                  <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#28211E] sm:text-[28px]">
                    {googleProfile
                      ? "Complete Your Profile"
                      : otpSent
                      ? "Verify OTP"
                      : "Welcome Back!"}
                  </h2>

                  <p className="mt-1.5 text-[13.5px] text-[#33221c]/65">
                    {googleProfile
                      ? "Just one more step to activate your royal account."
                      : otpSent
                      ? `Enter the 4-digit OTP sent to +91 ${mobile}`
                      : "Login or create your account to order faster."}
                  </p>
                </div>

                {/* Google Profile Card */}
                {googleProfile && googleUser && (
                  <div className="rg-step-enter mb-5 flex items-center gap-3 rounded-2xl border border-[#790d16]/12 bg-[#FFF9EF] p-3 shadow-sm">
                    {googleUser.profile_photo ? (
                      <img
                        src={googleUser.profile_photo}
                        alt="Profile"
                        className="h-11 w-11 rounded-full border border-[#e6b75c] object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#790d16] font-bold text-white">
                        {fullName.charAt(0).toUpperCase() || "U"}
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#28211E]">
                        {googleUser.name}
                      </p>
                      <p className="truncate text-xs text-[#33221c]/60">
                        {googleUser.email}
                      </p>
                    </div>
                  </div>
                )}

                {/* STEP 1: NAME & MOBILE FORM */}
                {!otpSent ? (
                  <form
                    key="step-phone"
                    onSubmit={handleSendOTP}
                    className="rg-step-enter space-y-4"
                  >
                    {!googleProfile && (
                      <div>
                        <label
                          htmlFor="rg-fullname"
                          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#33221c]/75"
                        >
                          Full Name
                        </label>

                        <div className="group flex items-center gap-2.5 rounded-2xl border border-[#33221c]/15 bg-[#fffcf8] px-3.5 py-2.5 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)] transition-all focus-within:border-[#790d16] focus-within:bg-white focus-within:shadow-[0_6px_18px_rgba(121,13,22,0.08)] focus-within:ring-4 focus-within:ring-[#790d16]/10">
                          <UserRound
                            size={17}
                            className="shrink-0 text-[#33221c]/45 transition group-focus-within:text-[#790d16]"
                          />
                          <input
                            id="rg-fullname"
                            type="text"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Enter your full name"
                            maxLength={80}
                            className="w-full bg-transparent text-sm font-medium text-[#28211E] outline-none placeholder:text-[#33221c]/40"
                            required
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="rg-mobile"
                        className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#33221c]/75"
                      >
                        Mobile Number
                      </label>

                      <div className="group flex items-center overflow-hidden rounded-2xl border border-[#33221c]/15 bg-[#fffcf8] shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)] transition-all focus-within:border-[#790d16] focus-within:bg-white focus-within:shadow-[0_6px_18px_rgba(121,13,22,0.08)] focus-within:ring-4 focus-within:ring-[#790d16]/10">
                        <span className="flex items-center gap-1.5 border-r border-[#33221c]/10 bg-[#790d16]/[0.04] px-3.5 py-3 text-sm font-bold text-[#790d16]">
                          <Phone size={14} />
                          +91
                        </span>

                        <input
                          id="rg-mobile"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={mobile}
                          onChange={(e) =>
                            setMobile(e.target.value.replace(/\D/g, ""))
                          }
                          placeholder="10-digit mobile number"
                          className="w-full bg-transparent px-3.5 py-3 text-sm font-medium tracking-wide text-[#28211E] outline-none placeholder:text-[#33221c]/40"
                          required
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-[#790d16] via-[#8c111b] to-[#5a0a11] py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(121,13,22,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_rgba(121,13,22,0.34)] active:translate-y-0 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span>{loading ? "Sending OTP..." : "Send OTP"}</span>
                      {!loading && (
                        <ArrowRight
                          size={16}
                          className="transition-transform group-hover:translate-x-1"
                        />
                      )}
                    </button>
                  </form>
                ) : (
                  /* STEP 2: 3D 4-DIGIT OTP VERIFICATION */
                  <form
                    key="step-otp"
                    onSubmit={handleVerifyOTP}
                    className="rg-step-enter space-y-5"
                  >
                    <div>
                      <label className="mb-2.5 block text-xs font-bold uppercase tracking-wider text-[#33221c]/75">
                        Enter 4-Digit OTP
                      </label>

                      <div className="grid grid-cols-4 gap-2.5 sm:gap-3.5">
                        {[0, 1, 2, 3].map((idx) => (
                          <input
                            key={idx}
                            ref={(el) => {
                              otpRefs.current[idx] = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            autoComplete={idx === 0 ? "one-time-code" : "off"}
                            maxLength={4}
                            value={otp[idx] || ""}
                            onChange={(e) =>
                              handleOtpChange(idx, e.target.value)
                            }
                            onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                            aria-label={`OTP digit ${idx + 1}`}
                            className="h-14 w-full rounded-2xl border border-[#33221c]/15 bg-[#fffcf8] text-center text-xl font-extrabold text-[#790d16] shadow-[0_4px_12px_rgba(51,34,28,0.04)] outline-none transition-all focus:-translate-y-0.5 focus:border-[#790d16] focus:bg-white focus:shadow-[0_8px_20px_rgba(121,13,22,0.12)] focus:ring-4 focus:ring-[#790d16]/10"
                          />
                        ))}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#790d16] via-[#8c111b] to-[#5a0a11] py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(121,13,22,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_rgba(121,13,22,0.34)] active:translate-y-0 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span>
                        {loading
                          ? "Verifying..."
                          : "Verify & Complete Profile"}
                      </span>
                    </button>

                    <div className="flex items-center justify-between pt-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtp("");
                          setStatus({ type: "", text: "" });
                        }}
                        className="text-[#33221c]/65 transition hover:text-[#790d16]"
                      >
                        Change Number
                      </button>

                      <button
                        type="button"
                        disabled={resendTimer > 0 || loading}
                        onClick={() => handleSendOTP()}
                        className="inline-flex items-center gap-1 text-[#790d16] transition hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <RotateCcw size={13} />
                        {resendTimer > 0
                          ? `Resend in ${resendTimer}s`
                          : "Resend OTP"}
                      </button>
                    </div>
                  </form>
                )}

                {/* STATUS MESSAGE */}
                {status.text && (
                  <div
                    role="status"
                    className={`mt-4 flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-center text-xs font-semibold ${
                      status.type === "success"
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        : status.type === "info"
                        ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                        : "bg-rose-50 text-[#790d16] ring-1 ring-[#790d16]/20"
                    }`}
                  >
                    {status.type === "success" ? (
                      <Check size={14} className="shrink-0" />
                    ) : (
                      <AlertCircle size={14} className="shrink-0" />
                    )}
                    <span>{status.text}</span>
                  </div>
                )}

                {/* GOOGLE LOGIN */}
                {!googleProfile && !otpSent && (
                  <>
                    <div className="my-6 flex items-center gap-3">
                      <div className="h-px flex-1 bg-[#33221c]/10" />
                      <span className="text-[11px] font-bold uppercase tracking-widest text-[#33221c]/40">
                        or
                      </span>
                      <div className="h-px flex-1 bg-[#33221c]/10" />
                    </div>

                    <div className="flex w-full flex-col items-center gap-2.5">
                      <div
                        ref={googleButtonRef}
                        className={`max-w-full overflow-hidden ${
                          googleReady ? "min-h-[44px]" : "hidden"
                        } ${googleAuthLoading ? "pointer-events-none opacity-60" : ""}`}
                      />

                      {googleAuthLoading && (
                        <p className="text-center text-xs font-semibold text-[#790d16]">
                          Signing in with Google...
                        </p>
                      )}

                      {!googleReady && !googleAuthLoading && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.google?.accounts?.id && gsiInitializedClientId === GOOGLE_CLIENT_ID) {
                              window.google.accounts.id.prompt((notification) => {
                                if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
                                  setStatus({
                                    type: "error",
                                    text: "Google popup was blocked or cookies are disabled. Please allow popups/third-party cookies or use Mobile OTP.",
                                  });
                                }
                              });
                            } else {
                              setGoogleError("");
                              setGoogleRetryCount((c) => c + 1);
                            }
                          }}
                          className="flex w-full max-w-[340px] items-center justify-center gap-2.5 rounded-full border border-[#33221c]/15 bg-white px-5 py-2.5 text-sm font-medium text-[#33221c] shadow-sm transition hover:bg-[#fffaf5]"
                        >
                          <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 shrink-0" aria-hidden="true">
                            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                            <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                          </svg>
                          <span>Continue with Google</span>
                        </button>
                      )}

                      {googleError && !googleReady && (
                        <div className="flex flex-col items-center gap-1.5 text-center">
                          <p className="text-[11px] text-[#790d16]">{googleError}</p>
                          <button
                            type="button"
                            onClick={() => {
                              setGoogleError("");
                              setGoogleRetryCount((c) => c + 1);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#790d16]/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#790d16] transition hover:bg-[#fff5f3]"
                          >
                            <RotateCcw size={12} />
                            Retry Google Sign-In
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* TERMS */}
                <p className="mt-6 text-center text-[11px] leading-relaxed text-[#33221c]/45">
                  By continuing, you agree to our{" "}
                  <a href="/terms" className="underline hover:text-[#790d16]">
                    Terms & Conditions
                  </a>{" "}
                  and{" "}
                  <a
                    href="/privacy-policy"
                    className="underline hover:text-[#790d16]"
                  >
                    Privacy Policy
                  </a>
                  .
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}