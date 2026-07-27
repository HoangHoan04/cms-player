import axios from "axios";
import {
  clearStoredCredentials,
  getStoredCredentials,
  refreshDeviceToken,
} from "../core/auth/deviceAuth";

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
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
