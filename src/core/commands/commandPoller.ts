import { apiClient } from "../../api/client";
import { getPlatform } from "../../platform";
import type { DeviceCommand } from "../../types/domain";
import { getStoredCredentials } from "../auth/deviceAuth";
import { getRuntimeConfig } from "../config/runtimeConfig";
import { requestForceSync } from "../content/forceSync";
import { postReliable } from "../offline/outbox";
import { setAppVolume } from "../playback/volume";
import { disconnectDeviceSocket, initDeviceSocket } from "../socket/socket";
import { clearMediaCache } from "../sync/mediaSync";
import { checkForUpdate } from "../update/updateChecker";
import { formatApiError } from "../util/formatApiError";
import { uploadScreenshot } from "./screenshot";

const DISRUPTIVE_COMMAND_MAX_AGE_MS = 30 * 60_000;

interface CommandHandler {
  ackBeforeRun?: boolean;
  expires?: boolean;
  run: (command: DeviceCommand) => Promise<void>;
}

function staleAgeMs(command: DeviceCommand): number | null {
  if (!command.createdAt) return null;
  const created = Date.parse(command.createdAt);
  if (Number.isNaN(created)) return null;

  const age = Date.now() - created;
  return age > DISRUPTIVE_COMMAND_MAX_AGE_MS ? age : null;
}

function readPayload(command: DeviceCommand): Record<string, unknown> {
  const raw = command.payloadJson;
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return raw;
}

function readNumber(
  payload: Record<string, unknown>,
  keys: string[],
): number | undefined {
  for (const key of keys) {
    const value = Number(payload[key]);
    if (Number.isFinite(value)) return value;
  }
  return undefined;
}

const captureAndUpload: CommandHandler["run"] = async (command) => {
  const image = await getPlatform().screenshot();
  await uploadScreenshot(image, command.id);
};

const syncNow: CommandHandler["run"] = async () => {
  await requestForceSync();
};

const handlers: Record<string, CommandHandler> = {
  REBOOT: {
    ackBeforeRun: true,
    expires: true,
    run: () => getPlatform().reboot(),
  },
  SCREENSHOT: { run: captureAndUpload },
  TAKE_SCREENSHOT: { run: captureAndUpload },
  CLEAR_CACHE: {
    run: async () => {
      await clearMediaCache();
      await requestForceSync();
    },
  },
  UPDATE_APP: {
    ackBeforeRun: true,
    expires: true,
    run: async (command) => {
      const payload = readPayload(command);
      const resolved = payload.url
        ? payload
        : ((await checkForUpdate()) ?? payload);
      await getPlatform().applyUpdate(resolved);
    },
  },
  VOLUME_SET: {
    run: async (command) => {
      const payload = readPayload(command);
      const percent = readNumber(payload, ["volume", "percent", "level"]);
      if (percent == null) {
        throw new Error("Lệnh VOLUME_SET thiếu mức âm lượng trong payload");
      }

      setAppVolume(percent);
      try {
        await getPlatform().setSystemVolume(percent);
      } catch (err) {
        console.warn("[command] Không chỉnh được âm lượng hệ điều hành:", err);
      }
    },
  },
  POWER_ON: { expires: true, run: () => getPlatform().setPower(true) },
  POWER_OFF: {
    ackBeforeRun: true,
    expires: true,
    run: () => getPlatform().setPower(false),
  },
  SYNC_NOW: { run: syncNow },
  SYNC_CONTENT: { run: syncNow },
  SYNC: { run: syncNow },
  VOLUME: {
    run: async (command) => {
      const payload = readPayload(command);
      const percent = readNumber(payload, ["volume", "percent", "level"]);
      if (percent == null) {
        throw new Error("Lệnh VOLUME thiếu mức âm lượng trong payload");
      }

      setAppVolume(percent);
      try {
        await getPlatform().setSystemVolume(percent);
      } catch (err) {
        console.warn("[command] Không chỉnh được âm lượng hệ điều hành:", err);
      }
    },
  },
};

function ackCommand(
  commandId: string,
  status: "ACKED" | "FAILED",
  failedReason?: string,
): Promise<boolean> {
  return postReliable(
    `/player/device/commands/ack/${commandId}`,
    { status, ...(failedReason ? { failedReason } : {}) },
    { dedupeKey: `ack:${commandId}`, maxAgeMs: 24 * 60 * 60 * 1000 },
  );
}

const activeCommandIds = new Set<string>();
const executedCommandIds = new Set<string>();
const executedQueue: string[] = [];

function markCommandExecuted(id: string) {
  if (executedCommandIds.has(id)) return;
  executedCommandIds.add(id);
  executedQueue.push(id);
  if (executedQueue.length > 200) {
    const oldest = executedQueue.shift();
    if (oldest) executedCommandIds.delete(oldest);
  }
}

export async function executeCommand(command: DeviceCommand): Promise<void> {
  if (activeCommandIds.has(command.id) || executedCommandIds.has(command.id)) {
    console.warn(
      `[commands] Bỏ qua lệnh trùng lặp hoặc đang thực thi: ${command.commandType} (ID: ${command.id})`,
    );
    return;
  }

  activeCommandIds.add(command.id);
  markCommandExecuted(command.id);
  console.log(
    `[commands] Bắt đầu thực thi lệnh: ${command.commandType} (ID: ${command.id})`,
  );
  const handler = handlers[command.commandType];

  const finish = (status: "ACKED" | "FAILED", errReason?: string) => {
    activeCommandIds.delete(command.id);
    markCommandExecuted(command.id);
    return ackCommand(command.id, status, errReason);
  };

  if (!handler) {
    console.warn(`[commands] Lệnh không được hỗ trợ: ${command.commandType}`);
    await finish("FAILED", `Player chưa hỗ trợ lệnh "${command.commandType}"`);
    return;
  }

  if (handler.expires) {
    const age = staleAgeMs(command);
    if (age != null) {
      const minutes = Math.round(age / 60_000);
      console.warn(
        `[commands] Bỏ qua lệnh quá hạn: ${command.commandType} (tuổi: ${minutes} phút)`,
      );
      await finish(
        "FAILED",
        `Bỏ qua lệnh "${command.commandType}" vì đã chờ ${minutes} phút, quá hạn ${DISRUPTIVE_COMMAND_MAX_AGE_MS / 60_000} phút. Gửi lại nếu vẫn cần.`,
      );
      return;
    }
  }

  if (handler.ackBeforeRun) {
    console.log(
      `[commands] Phản hồi ACKED trước khi chạy cho lệnh: ${command.commandType}`,
    );
    await ackCommand(command.id, "ACKED");
    try {
      await handler.run(command);
      console.log(
        `[commands] Thực thi lệnh thành công (ack trước): ${command.commandType}`,
      );
      activeCommandIds.delete(command.id);
      markCommandExecuted(command.id);
    } catch (err) {
      console.error(
        `[commands] Lệnh thất bại (ack trước): ${command.commandType} - Lỗi:`,
        err,
      );
      await finish("FAILED", (err as Error).message);
    }
    return;
  }

  try {
    await handler.run(command);
    await finish("ACKED");
    console.log(`[commands] Thực thi lệnh thành công: ${command.commandType}`);
  } catch (err) {
    console.error(
      `[commands] Lệnh thất bại: ${command.commandType} - Lỗi:`,
      err,
    );
    await finish("FAILED", (err as Error).message);
  }
}

export function startCommandPollerLoop(
  onDeviceActivated?: () => void,
  intervalMs?: number,
  onSocketStatus?: (connected: boolean) => void,
): () => void {
  const creds = getStoredCredentials();
  const deviceId = creds?.deviceId;
  if (!deviceId) {
    console.error("[commands] Chưa có deviceId");
    return () => {};
  }

  const period = intervalMs ?? getRuntimeConfig().commandPollIntervalSec * 1000;

  const poll = async () => {
    try {
      const { data: response } = await apiClient.get<{
        data?: DeviceCommand[];
      }>(`/player/device/commands/${deviceId}`);

      const commands = response.data ?? [];
      for (const command of commands) {
        await executeCommand(command);
      }
    } catch (err) {
      console.error(
        "[commands] Poll thất bại:",
        formatApiError(err, "command-poll"),
      );
    }
  };

  void poll();
  const timer = setInterval(() => void poll(), period);

  initDeviceSocket(
    poll,
    async (cmd) => {
      try {
        await executeCommand(cmd);
      } catch (err) {
        console.error(
          "[commands] Thực thi lệnh trực tiếp từ socket thất bại:",
          err,
        );
      }
    },
    undefined,
    onDeviceActivated,
    () => {
      void requestForceSync();
    },
    onSocketStatus,
  );

  return () => {
    clearInterval(timer);
    disconnectDeviceSocket();
  };
}
