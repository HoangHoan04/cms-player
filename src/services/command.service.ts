import { rootApiService } from "./api.service";
import { API_ENDPOINTS } from "./endpoint";

export const commandService = {
  getCommands(deviceId: string) {
    return rootApiService.get<{ data?: any[] }>(
      API_ENDPOINTS.DEVICE.COMMANDS(deviceId),
    );
  },

  ackCommand(commandId: string, status?: string) {
    return rootApiService.post(API_ENDPOINTS.DEVICE.COMMAND_ACK(commandId), {
      status,
    });
  },
};
