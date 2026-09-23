import { API_ENDPOINTS, commandService } from "../../services";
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

/**
 * Thời gian tối đa (ms) để chấp nhận thực thi các lệnh "gây gián đoạn"
 * (REBOOT, UPDATE_APP, POWER_OFF, POWER_ON).
 *
 * Nếu lệnh cũ hơn giới hạn này, player sẽ từ chối thực thi để tránh
 * reboot/tắt nguồn lỗi thời từ hàng chờ tích lũy khi device offline.
 */
const DISRUPTIVE_COMMAND_MAX_AGE_MS = 30 * 60_000;

/** Định nghĩa một handler xử lý lệnh từ server */
interface CommandHandler {
  /**
   * Nếu `true`: gửi ACK ngay trước khi chạy lệnh.
   * Dùng cho các lệnh có thể làm mất kết nối (REBOOT, POWER_OFF)
   * để server biết lệnh đã được nhận trước khi thiết bị mất phản hồi.
   */
  ackBeforeRun?: boolean;
  /**
   * Nếu `true`: lệnh sẽ bị bỏ qua nếu quá hạn `DISRUPTIVE_COMMAND_MAX_AGE_MS`.
   * Tránh thực thi lệnh REBOOT/UPDATE cũ tích lũy khi device vừa online trở lại.
   */
  expires?: boolean;
  /** Hàm thực thi logic của lệnh */
  run: (command: DeviceCommand) => Promise<void>;
}

/**
 * Tính thời gian lệnh đã tồn tại kể từ khi tạo.
 * Trả về số ms nếu lệnh đã quá hạn, `null` nếu còn trong hạn hoặc không có timestamp.
 *
 * @param command - Lệnh cần kiểm tra
 * @returns Số ms tuổi của lệnh nếu quá hạn, hoặc `null`
 */
function staleAgeMs(command: DeviceCommand): number | null {
  if (!command.createdAt) return null;
  const created = Date.parse(command.createdAt);
  if (Number.isNaN(created)) return null;

  const age = Date.now() - created;
  return age > DISRUPTIVE_COMMAND_MAX_AGE_MS ? age : null;
}

/**
 * Đọc và parse trường `payloadJson` của lệnh thành object.
 * Xử lý cả trường hợp payload là JSON string hoặc đã là object.
 * Trả về object rỗng nếu không có payload hoặc parse thất bại.
 *
 * @param command - Lệnh cần đọc payload
 */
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

/**
 * Tìm kiếm giá trị số trong payload theo danh sách key (ưu tiên theo thứ tự).
 * Dùng để đọc các field có nhiều tên khác nhau tùy version API
 * (VD: âm lượng có thể là `volume`, `percent`, hoặc `level`).
 *
 * @param payload - Object payload của lệnh
 * @param keys - Danh sách key cần thử theo thứ tự ưu tiên
 * @returns Giá trị số đầu tiên tìm được, hoặc `undefined`
 */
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

/**
 * Handler chụp màn hình: yêu cầu platform chụp và upload lên server.
 * Gắn với lệnh SCREENSHOT và TAKE_SCREENSHOT.
 */
const captureAndUpload: CommandHandler["run"] = async (command) => {
  const image = await getPlatform().screenshot();
  await uploadScreenshot(image, command.id);
};

/**
 * Handler đồng bộ nội dung ngay lập tức.
 * Gắn với các lệnh SYNC_NOW, SYNC_CONTENT, SYNC.
 */
const syncNow: CommandHandler["run"] = async () => {
  await requestForceSync();
};

/**
 * Bảng ánh xạ tên lệnh → handler xử lý.
 *
 * Các lệnh được hỗ trợ:
 * - **REBOOT**: Khởi động lại thiết bị (có expires, ACK trước)
 * - **SCREENSHOT / TAKE_SCREENSHOT**: Chụp và upload ảnh màn hình
 * - **CLEAR_CACHE**: Xóa toàn bộ media cache và đồng bộ lại
 * - **UPDATE_APP**: Kiểm tra và áp dụng bản cập nhật app (có expires, ACK trước)
 * - **VOLUME_SET / VOLUME**: Đặt mức âm lượng app và hệ điều hành
 * - **POWER_ON / POWER_OFF**: Bật/tắt nguồn màn hình (có expires)
 * - **SYNC_NOW / SYNC_CONTENT / SYNC**: Đồng bộ nội dung ngay
 */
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

/**
 * Gửi ACK xác nhận trạng thái thực thi lệnh lên server qua outbox (đảm bảo gửi được ngay cả khi offline).
 *
 * Dùng `dedupeKey` để tránh gửi ACK trùng nếu outbox được flush nhiều lần.
 * ACK có TTL 24 giờ — sau đó sẽ bị xóa khỏi outbox nếu chưa gửi được.
 *
 * @param commandId - ID của lệnh cần ACK
 * @param status - Kết quả: "ACKED" (thành công) hoặc "FAILED" (thất bại)
 * @param failedReason - Lý do thất bại (chỉ gửi khi status là "FAILED")
 */
function ackCommand(
  commandId: string,
  status: "ACKED" | "FAILED",
  failedReason?: string,
): Promise<boolean> {
  return postReliable(
    API_ENDPOINTS.DEVICE.COMMAND_ACK(commandId),
    { status, ...(failedReason ? { failedReason } : {}) },
    { dedupeKey: `ack:${commandId}`, maxAgeMs: 24 * 60 * 60 * 1000 },
  );
}

/** Set các lệnh đang được thực thi (tránh chạy song song cùng một lệnh) */
const activeCommandIds = new Set<string>();
/** Set các lệnh đã thực thi gần đây (tránh thực thi lại khi server trả về trùng) */
const executedCommandIds = new Set<string>();
/** Queue FIFO để giới hạn kích thước executedCommandIds (tối đa 200 entries) */
const executedQueue: string[] = [];

/**
 * Đánh dấu lệnh đã được thực thi và quản lý bộ nhớ của tập đã-thực-thi.
 * Khi vượt quá 200 entries, tự động xóa entry cũ nhất.
 *
 * @param id - ID lệnh cần đánh dấu
 */
function markCommandExecuted(id: string) {
  if (executedCommandIds.has(id)) return;
  executedCommandIds.add(id);
  executedQueue.push(id);
  if (executedQueue.length > 200) {
    const oldest = executedQueue.shift();
    if (oldest) executedCommandIds.delete(oldest);
  }
}

/**
 * Thực thi một lệnh từ server, bao gồm:
 * - Kiểm tra trùng lặp (idempotent — không chạy lại lệnh đang chạy hoặc đã chạy)
 * - Kiểm tra handler có tồn tại không
 * - Kiểm tra lệnh còn trong hạn không (với lệnh `expires: true`)
 * - Gửi ACK trước khi chạy (với lệnh `ackBeforeRun: true`) hoặc sau khi hoàn thành
 * - Ghi log trạng thái thực thi
 *
 * @param command - Lệnh cần thực thi
 */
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

/**
 * Khởi động vòng lặp polling lệnh từ server và lắng nghe lệnh real-time qua WebSocket.
 *
 * Cơ chế dual-channel:
 * - **HTTP Polling**: Định kỳ lấy danh sách lệnh pending từ API, thực thi từng lệnh
 * - **WebSocket**: Nhận lệnh ngay lập tức khi server push (không cần đợi poll)
 *
 * WebSocket còn xử lý các sự kiện:
 * - `onDeviceActivated`: Khi admin kích hoạt thiết bị
 * - Content refresh: Khi server báo có nội dung mới
 *
 * @param onDeviceActivated - Callback khi thiết bị được admin kích hoạt
 * @param intervalMs - Khoảng thời gian polling (ms), mặc định lấy từ `runtimeConfig.commandPollIntervalSec`
 * @param onSocketStatus - Callback khi trạng thái WebSocket thay đổi (connected/disconnected)
 * @returns Hàm cleanup để dừng polling và ngắt kết nối WebSocket
 */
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
      const response = await commandService.getCommands(deviceId);

      const commands = (response.data ?? []) as DeviceCommand[];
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
