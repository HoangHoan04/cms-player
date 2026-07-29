import axios, { AxiosHeaders } from "axios";
import {
  clearStoredCredentials,
  getStoredCredentials,
  isLikelyJwt,
  refreshDeviceToken,
} from "../core/auth/deviceAuth";
import { getApiBaseUrl } from "../core/config/runtimeConfig";

export const apiClient = axios.create({
  timeout: 20000,
});
function isPendingActivationError(error: unknown): boolean {
  if (!axios.isAxiosError(error) || error.response?.status !== 401)
    return false;
  const body = error.response.data as
    | { message?: string | string[] }
    | undefined;
  const msg = Array.isArray(body?.message)
    ? body.message.join(" ")
    : (body?.message ?? "");
  return (
    msg.includes("PENDING_ACTIVATION") ||
    msg.includes("chưa được kích hoạt") ||
    msg.includes("chờ duyệt")
  );
}

apiClient.interceptors.request.use((config) => {
  config.baseURL = getApiBaseUrl();

  const creds = getStoredCredentials();
  if (creds?.accessToken) {
    if (!config.headers) {
      config.headers = new AxiosHeaders();
    }
    config.headers.set("Authorization", `Bearer ${creds.accessToken}`);
  }
  return config;
});

let isRefreshing = false;
let refreshPromise: Promise<void> | null = null;

apiClient.interceptors.response.use(
  (res) => res,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isPendingActivationError(error)) {
        return Promise.reject(error);
      }

      const creds = getStoredCredentials();
      if (!creds?.refreshToken || !isLikelyJwt(creds.refreshToken)) {
        clearStoredCredentials();
        return Promise.reject(error);
      }

      originalRequest._retry = true;

      if (isRefreshing && refreshPromise) {
        try {
          await refreshPromise;
          return apiClient(originalRequest);
        } catch {
          return Promise.reject(error);
        }
      }

      isRefreshing = true;
      refreshPromise = refreshDeviceToken()
        .then(() => {
          isRefreshing = false;
          refreshPromise = null;
        })
        .catch((err) => {
          isRefreshing = false;
          refreshPromise = null;
          if (axios.isAxiosError(err) && err.response) {
            clearStoredCredentials();
          }
          throw err;
        });

      try {
        await refreshPromise;
        return apiClient(originalRequest);
      } catch {
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  },
);
