import { rootApiService } from "./api.service";
import { API_ENDPOINTS } from "./endpoint";

export const updateService = {
  checkUpdate(params: {
    platform: string;
    arch?: string;
    version: string;
    versionCode?: number;
  }) {
    return rootApiService.get<{ data?: any }>(API_ENDPOINTS.APP_UPDATE.CHECK, {
      params,
    });
  },
};
