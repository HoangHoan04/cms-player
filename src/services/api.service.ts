import type { AxiosRequestConfig, AxiosResponse } from "axios";
import { apiClient } from "../api/client";

export class ApiService {
  async get<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const res: AxiosResponse<T> = await apiClient.get(url, config);
    return res.data;
  }

  async post<T = any>(
    url: string,
    data?: any,
    config?: AxiosRequestConfig,
  ): Promise<T> {
    const res: AxiosResponse<T> = await apiClient.post(url, data, config);
    return res.data;
  }

  async put<T = any>(
    url: string,
    data?: any,
    config?: AxiosRequestConfig,
  ): Promise<T> {
    const res: AxiosResponse<T> = await apiClient.put(url, data, config);
    return res.data;
  }

  async patch<T = any>(
    url: string,
    data?: any,
    config?: AxiosRequestConfig,
  ): Promise<T> {
    const res: AxiosResponse<T> = await apiClient.patch(url, data, config);
    return res.data;
  }

  async delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const res: AxiosResponse<T> = await apiClient.delete(url, config);
    return res.data;
  }
}

export const rootApiService = new ApiService();
