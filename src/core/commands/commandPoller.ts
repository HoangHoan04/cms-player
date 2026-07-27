import { apiClient } from "../../api/client";
import { getStoredCredentials } from "../auth/deviceAuth";
import type { DeviceCommand } from "../../types/domain";

type CommandHandler = (command: DeviceCommand) => Promise<void>;

const handlers: Record<DeviceCommand["commandType"], CommandHandler> = {
  REBOOT: async () => {
    // TODO: gọi API native của platform để reboot thật
    console.log("[command] Reboot device...");
  },
  TAKE_SCREENSHOT: async (cmd) => {
    // TODO: chụp screenshot canvas hiện tại, upload lên storage, gửi kèm image_url
    console.log("[command] Take screenshot for command", cmd.id);
  },
  CLEAR_CACHE: async () => {
    console.log("[command] Clear cache...");
  },
  UPDATE_APP: async (cmd) => {
    console.log("[command] Update app", cmd.payloadJson);
  },
  SYNC_CONTENT: async () => {
    console.log("[command] Force sync content...");
  },
};

async function ackCommand(
  commandId: string,
  status: "ACKED" | "FAILED",
  failedReason?: string,
) {
  await apiClient.post(`/player/device/commands/${commandId}/ack`, {
    status,
    failedReason,
  });
}

export function startCommandPollerLoop(intervalMs = 15_000): () => void {
  const creds = getStoredCredentials();
  const deviceId = creds?.deviceId;
  if (!deviceId) {
    console.error("[commands] Chưa có deviceId");
    return () => {};
  }

  const poll = async () => {
    try {
      const { data: response } = await apiClient.get<any>(
        `/player/device/${deviceId}/commands`,
      );
      const data: DeviceCommand[] = response.data || response;

      for (const cmd of data) {
        try {
          const handler = handlers[cmd.commandType];
          if (handler) {
            await handler(cmd);
          }
          await ackCommand(cmd.id, "ACKED");
        } catch (err) {
          await ackCommand(cmd.id, "FAILED", (err as Error).message);
        }
      }
    } catch (err) {
      console.error("[commands] Poll thất bại:", err);
    }
  };

  poll();
  const timer = setInterval(poll, intervalMs);
  return () => clearInterval(timer);
}
