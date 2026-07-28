import axios from "axios";
import {
  clearStoredCredentials,
  getStoredCredentials,
  isLikelyJwt,
  refreshDeviceToken,
} from "../core/auth/deviceAuth";
import { getApiBaseUrl } from "../core/config/runtimeConfig";

export const apiClient = axios.create({
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  // Đọc lại mỗi request để đổi server tại chỗ có hiệu lực ngay, không cần reload
  config.baseURL = getApiBaseUrl();

  const creds = getStoredCredentials();
  if (creds?.accessToken) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${creds.accessToken}`;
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
          clearStoredCredentials();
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
          clearStoredCredentials();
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
