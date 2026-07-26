import { apiClient } from "../../api/client";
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
  status: "SUCCESS" | "FAILED",
  failedReason?: string,
) {
  await apiClient.post(`/device-commands/${commandId}/ack`, {
    status,
    failedReason,
  });
}

export function startCommandPollerLoop(
  deviceId: string,
  intervalMs = 15_000,
): () => void {
  const poll = async () => {
    try {
      const { data } = await apiClient.get<DeviceCommand[]>(
        `/devices/${deviceId}/commands`,
        { params: { status: "PENDING" } },
      );

      for (const cmd of data) {
        try {
          await handlers[cmd.commandType](cmd);
          await ackCommand(cmd.id, "SUCCESS");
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
