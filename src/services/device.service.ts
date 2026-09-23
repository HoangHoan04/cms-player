import { rootApiService } from "./api.service";
import { API_ENDPOINTS } from "./endpoint";

export const deviceService = {
  requestPairingCode(data: { deviceHintCode?: string; osType?: string }) {
    return rootApiService.post(API_ENDPOINTS.DEVICE.PAIRING_REQUEST, data);
  },

  getPairingStatus(pairingCode: string) {
    return rootApiService.get(API_ENDPOINTS.DEVICE.PAIRING_STATUS(pairingCode));
  },

  refreshToken(refreshToken: string) {
    return rootApiService.post(API_ENDPOINTS.DEVICE.TOKEN_REFRESH, {
      refreshToken,
    });
  },

  uploadScreenshot(imageBase64: string, commandId?: string) {
    return rootApiService.post(API_ENDPOINTS.DEVICE.SCREENSHOTS, {
      imageBase64,
      ...(commandId ? { commandId } : {}),
    });
  },
};
