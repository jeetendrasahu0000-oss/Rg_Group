import axios from "axios";

const RAW_API_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5055";

export const API_BASE_URL = RAW_API_URL.replace(/\/api\/?$/, "").replace(/\/$/, "");

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token =
    localStorage.getItem("rg_token") || localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config || {};
    const status = error.response?.status;
    const isAuthEndpoint =
      originalRequest.url?.includes("/api/auth/refresh") ||
      originalRequest.url?.includes("/api/auth/login") ||
      originalRequest.url?.includes("/api/auth/verify-otp") ||
      originalRequest.url?.includes("/api/auth/google");

    if (status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          const storedRefresh = localStorage.getItem("rg_refresh_token");
          refreshPromise = axios
            .post(
              `${API_BASE_URL}/api/auth/refresh`,
              storedRefresh ? { refreshToken: storedRefresh } : {},
              { withCredentials: true }
            )
            .finally(() => {
              refreshPromise = null;
            });
        }

        const { data } = await refreshPromise;
        if (data?.success && data?.accessToken) {
          localStorage.setItem("rg_token", data.accessToken);
          if (data.refreshToken) {
            localStorage.setItem("rg_refresh_token", data.refreshToken);
          }
          if (data.user) {
            localStorage.setItem("rg_user", JSON.stringify(data.user));
          }
          window.dispatchEvent(new Event("rg-auth-change"));
          originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
          return api(originalRequest);
        }
      } catch {
        localStorage.removeItem("rg_token");
        localStorage.removeItem("rg_refresh_token");
        localStorage.removeItem("rg_user");
        window.dispatchEvent(new Event("rg-auth-change"));
      }
    }

    const message =
      error.response?.data?.message ||
      error.message ||
      "Something went wrong. Please try again.";
    return Promise.reject(Object.assign(error, { userMessage: message }));
  }
);

export const checkBackendHealth = async () => {
  const { data } = await api.get("/api/health");
  return data;
};

export default api;
