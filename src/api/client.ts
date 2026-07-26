import axios from "axios";
import { getStoredCredentials } from "../core/auth/deviceAuth";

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

apiClient.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (error.response?.status === 401) {
      // TODO: gọi refreshDeviceToken() ở deviceAuth.ts rồi retry request gốc
      console.warn("[api] Token hết hạn, cần refresh device token");
    }
    return Promise.reject(error);
  },
);
