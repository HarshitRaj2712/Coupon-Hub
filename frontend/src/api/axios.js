// src/api/axios.js
import axios from "axios";

const rawBase = import.meta.env.VITE_API_BASE || "http://localhost:5000";
export const API_ORIGIN = rawBase.trim().replace(/\/+$/, "").replace(/\/api$/, "");
export const API_BASE = `${API_ORIGIN}/api`;

const AUTH_SKIP_REFRESH_PATHS = [
  "/auth/login",
  "/auth/signup",
  "/auth/logout",
  "/auth/refresh",
];

const api = axios.create({
  baseURL: API_BASE,
  headers: { "Content-Type": "application/json" },
  withCredentials: true, // allows sending/receiving httpOnly refresh cookie
});

// Monotonic session version prevents late refresh responses from restoring a logged-out session
let sessionVersion = 0;
let refreshPromise = null;

export function bumpSessionVersion() {
  sessionVersion += 1;
  return sessionVersion;
}

// --------------------
// ACCESS TOKEN HELPERS
// --------------------
export function getAccessToken() {
  return localStorage.getItem("accessToken");
}

export function setAccessToken(token) {
  if (token) {
    localStorage.setItem("accessToken", token);
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    localStorage.removeItem("accessToken");
    delete api.defaults.headers.common.Authorization;
  }
}

export function clearSession({ notify = true } = {}) {
  bumpSessionVersion();
  refreshPromise = null;
  localStorage.removeItem("accessToken");
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  delete api.defaults.headers.common.Authorization;

  if (notify && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("auth:session-cleared"));
  }
}

// Attach access token to every request
api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function shouldSkipRefresh(url = "") {
  const normalized = String(url).split("?")[0];
  return AUTH_SKIP_REFRESH_PATHS.some((path) => normalized.endsWith(path));
}

// ----------------------------
// REFRESH TOKEN INTERCEPTOR
// ----------------------------
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const originalRequest = err.config;
    if (!originalRequest) return Promise.reject(err);

    const status = err.response?.status;
    if (
      status !== 401 ||
      originalRequest._retry ||
      shouldSkipRefresh(originalRequest.url)
    ) {
      return Promise.reject(err);
    }

    originalRequest._retry = true;
    const startVersion = sessionVersion;

    if (!refreshPromise) {
      refreshPromise = axios
        .post(`${API_BASE}/auth/refresh`, {}, { withCredentials: true })
        .then((refreshResponse) => {
          const newAccessToken = refreshResponse.data?.accessToken;
          if (!newAccessToken) {
            throw new Error("No access token received");
          }
          // If user logged out or switched accounts while refresh was in flight, discard token
          if (startVersion !== sessionVersion) {
            throw new Error("Session invalidated during refresh");
          }
          setAccessToken(newAccessToken);
          return newAccessToken;
        })
        .catch((refreshError) => {
          if (startVersion === sessionVersion) {
            clearSession({ notify: true });
          }
          throw refreshError;
        })
        .finally(() => {
          refreshPromise = null;
        });
    }

    const newAccessToken = await refreshPromise;
    originalRequest.headers = originalRequest.headers || {};
    originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
    return api(originalRequest);
  }
);

export default api;
