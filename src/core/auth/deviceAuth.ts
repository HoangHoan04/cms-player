import axios from "axios";
import { apiClient } from "../../api/client";
import { API_ENDPOINTS } from "../../services";
import type { DeviceCredentials } from "../../types/domain";
import { getApiBaseUrl } from "../config/runtimeConfig";
import { getOsType } from "../platform/osType";
import { formatApiError } from "../util/formatApiError";
import { randomUUID } from "../util/randomId";

/** Key lưu credentials (deviceId, accessToken, refreshToken) trong localStorage */
const STORAGE_KEY = "signage_device_credentials";

/** installId được gắn vào phiên làm việc hiện tại (lấy từ platform) */
let boundInstallId: string | null = null;

/**
 * Gắn installId của thiết bị vào phiên làm việc hiện tại.
 *
 * Khi platform cung cấp installId (UUID duy nhất cho mỗi lần cài app),
 * hàm này sẽ:
 * 1. Lưu installId vào biến module.
 * 2. Nếu credentials đã lưu chưa có installId → ghi vào.
 * 3. Nếu installId không khớp (credentials của thiết bị khác) → xóa credentials
 *    để buộc thiết bị ghép nối lại, tránh dùng sai token.
 *
 * @param installId - UUID định danh lần cài app, lấy từ platform.getDeviceInfo()
 */
export function bindInstallIdentity(installId: string | undefined): void {
  if (!installId) return;
  boundInstallId = installId;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidStoredCredentials(parsed)) {
      clearStoredCredentials();
      return;
    }
    if (!parsed.installId) {
      storeCredentials({ ...parsed, installId });
      return;
    }
    if (parsed.installId !== installId) {
      console.warn(
        "[auth] Phát hiện credentials của máy khác — xóa và yêu cầu ghép nối lại",
      );
      clearStoredCredentials();
    }
  } catch {
    clearStoredCredentials();
  }
}

/**
 * Trả về installId đang được gắn với phiên làm việc hiện tại.
 * Trả về `null` nếu chưa gọi `bindInstallIdentity`.
 */
export function getBoundInstallId(): string | null {
  return boundInstallId;
}

/**
 * Kiểm tra nhanh xem một giá trị có phải là JWT hợp lệ về mặt cú pháp không.
 * Không xác minh chữ ký — chỉ kiểm tra cấu trúc 3 phần header.payload.signature.
 *
 * @param token - Giá trị cần kiểm tra
 * @returns `true` nếu có dạng JWT (3 segment Base64URL phân cách bằng dấu chấm)
 */
export function isLikelyJwt(token: unknown): token is string {
  return (
    typeof token === "string" &&
    /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
  );
}

/**
 * Type guard kiểm tra credentials đọc từ localStorage có hợp lệ không.
 * Yêu cầu: deviceId là string khác rỗng, accessToken và refreshToken là JWT.
 */
function isValidStoredCredentials(value: unknown): value is DeviceCredentials {
  if (!value || typeof value !== "object") return false;
  const creds = value as DeviceCredentials;
  return (
    typeof creds.deviceId === "string" &&
    creds.deviceId.length > 0 &&
    isLikelyJwt(creds.accessToken) &&
    isLikelyJwt(creds.refreshToken)
  );
}

/**
 * Đọc credentials đã lưu từ localStorage và xác thực tính hợp lệ.
 *
 * Sẽ tự động xóa và trả về `null` nếu:
 * - Không có dữ liệu trong localStorage
 * - Dữ liệu không hợp lệ (thiếu field, sai cấu trúc)
 * - installId không khớp với `boundInstallId` (thiết bị khác)
 */
export function getStoredCredentials(): DeviceCredentials | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidStoredCredentials(parsed)) {
      clearStoredCredentials();
      return null;
    }
    if (
      boundInstallId &&
      parsed.installId &&
      parsed.installId !== boundInstallId
    ) {
      clearStoredCredentials();
      return null;
    }
    return parsed;
  } catch {
    clearStoredCredentials();
    return null;
  }
}

/**
 * Lưu credentials vào localStorage.
 * Nếu `boundInstallId` đang được set, sẽ tự động gắn vào payload để
 * sau này có thể kiểm tra thiết bị khác nhau.
 *
 * @param creds - Thông tin xác thực cần lưu (deviceId, accessToken, refreshToken, ...)
 */
export function storeCredentials(creds: DeviceCredentials) {
  const payload = boundInstallId
    ? { ...creds, installId: boundInstallId }
    : creds;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

/**
 * Xóa toàn bộ credentials khỏi localStorage.
 * Dùng khi đăng xuất, phát hiện token hết hạn, hoặc nhận diện thiết bị sai.
 */
export function clearStoredCredentials() {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Định dạng thông báo lỗi khi quá trình ghép nối (pairing) thất bại.
 * Phân biệt lỗi mạng (không kết nối được server) với lỗi API (status code lỗi).
 *
 * @param err - Lỗi bắt được từ axios hoặc Error thông thường
 * @returns Chuỗi thông báo lỗi thân thiện với người dùng
 */
function formatPairingError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (err.code === "ERR_NETWORK" || !err.response) {
      return `Không kết nối được server tại ${getApiBaseUrl()}. Kiểm tra địa chỉ API, mạng và HTTPS.`;
    }
    return formatApiError(err, "pairing");
  }
  return (err as Error).message || "Không rõ nguyên nhân";
}

/** Key lưu "hint code" của thiết bị trong localStorage */
const HINT_CODE_KEY = "signage_device_hint_code";

/**
 * Lấy hoặc tạo mới hint code cho thiết bị.
 *
 * Hint code là UUID được lưu bền vững trong localStorage, dùng để giúp
 * server nhận diện thiết bị nào đang yêu cầu ghép nối (không phải xác thực,
 * chỉ là gợi ý — server có thể dùng để hiển thị tên thiết bị trong admin UI).
 *
 * @returns UUID hint code của thiết bị
 */
export function getOrGenerateDeviceHintCode(): string {
  let code = localStorage.getItem(HINT_CODE_KEY);
  if (!code) {
    code = randomUUID();
    localStorage.setItem(HINT_CODE_KEY, code);
  }
  return code;
}

/**
 * Yêu cầu server sinh mã ghép nối (pairing code) mới.
 *
 * Flow ghép nối:
 * 1. Player gửi hint code + loại OS lên server
 * 2. Server trả về mã hiển thị cho người dùng (VD: "ABC-123")
 * 3. Admin nhập mã này để phê duyệt thiết bị
 *
 * @returns Đối tượng chứa `code` (mã pairing), `expiresAt` (thời hạn), `ttlSec` (số giây còn lại)
 * @throws Error nếu server không trả về mã ghép nối
 */
export async function requestPairingCode(): Promise<{
  code: string;
  expiresAt: string;
  ttlSec?: number;
}> {
  const deviceHintCode = getOrGenerateDeviceHintCode();
  const osType = await getOsType();
  const { data } = await apiClient.post(API_ENDPOINTS.DEVICE.PAIRING_REQUEST, {
    deviceHintCode,
    ...(osType ? { osType } : {}),
  });
  const payload = data.data || data;
  if (!payload?.code) {
    throw new Error("Server không trả về mã ghép nối");
  }
  return payload;
}

import { EPairingStatus } from "../../types/enums";

/**
 * Lỗi báo hiệu mã pairing đã được sử dụng nhưng credentials không tìm thấy.
 * Thường xảy ra khi admin đã phê duyệt thiết bị nhưng player chưa nhận được
 * credentials qua polling — thiết bị có thể ở trạng thái "PENDING_ACTIVATION".
 */
export class PairingTokenConsumedError extends Error {
  constructor() {
    super("PAIRING_TOKEN_CONSUMED");
    this.name = "PairingTokenConsumedError";
  }
}

/**
 * Lỗi báo hiệu thiết bị đã được ghép nối nhưng chưa được admin kích hoạt.
 * Player sẽ hiển thị màn hình chờ kích hoạt khi nhận lỗi này.
 */
export class DevicePendingActivationError extends Error {
  constructor() {
    super("DEVICE_PENDING_ACTIVATION");
    this.name = "DevicePendingActivationError";
  }
}

/**
 * Polling kiểm tra trạng thái của mã pairing trên server.
 *
 * Được gọi định kỳ (mỗi 3 giây) trong khi chờ admin phê duyệt.
 * - Nếu mã đã được dùng và có credentials → lưu và trả về credentials
 * - Nếu mã đã hết hạn → ném lỗi để yêu cầu sinh mã mới
 * - Nếu chưa có kết quả → trả về `null` (tiếp tục polling)
 *
 * @param pairingCode - Mã pairing đang chờ duyệt
 * @returns Credentials nếu ghép nối thành công, `null` nếu chưa có kết quả
 */
export async function pollPairingStatus(
  pairingCode: string,
): Promise<DeviceCredentials | null> {
  const { data } = await apiClient.get(
    API_ENDPOINTS.DEVICE.PAIRING_STATUS(pairingCode),
  );

  const res = data.data || data;

  if (res.status === EPairingStatus.USED) {
    if (res.credentials?.accessToken) {
      const creds: DeviceCredentials = {
        deviceId: res.deviceId,
        accessToken: res.credentials.accessToken,
        refreshToken: res.credentials.refreshToken,
        tokenExpiresAt: res.credentials.tokenExpiresAt,
      };
      storeCredentials(creds);
      return creds;
    }
    const stored = getStoredCredentials();
    if (stored) return stored;
    throw new PairingTokenConsumedError();
  }

  if (res.status === EPairingStatus.EXPIRED) {
    throw new Error("Mã pairing đã hết hạn, cần sinh mã mới");
  }

  return null;
}

/**
 * Thử tái sử dụng credentials đã lưu bằng cách refresh token.
 *
 * Nếu refreshToken hợp lệ và server còn chấp nhận → trả về credentials mới.
 * Nếu server từ chối (401/403) → xóa credentials và trả về `null` để buộc ghép nối lại.
 * Nếu lỗi mạng (không phải response error) → ném lỗi để caller xử lý.
 *
 * @returns Credentials mới sau khi refresh, hoặc `null` nếu không thể tái sử dụng
 */
async function tryReuseStoredCredentials(): Promise<DeviceCredentials | null> {
  const existing = getStoredCredentials();
  if (!existing?.refreshToken) {
    if (existing) clearStoredCredentials();
    return null;
  }

  try {
    return await refreshDeviceToken();
  } catch (err) {
    if (axios.isAxiosError(err) && err.response) {
      clearStoredCredentials();
      return null;
    }
    throw err;
  }
}

import { disconnectDeviceSocket, initDeviceSocket } from "../socket/socket";

/**
 * Chờ admin phê duyệt mã ghép nối, sử dụng kết hợp WebSocket + polling định kỳ.
 *
 * Cơ chế dual-channel:
 * - **WebSocket** (`initDeviceSocket`): Nhận tín hiệu paired ngay lập tức từ server push
 * - **Polling** (mỗi 3 giây): Backup phòng khi WebSocket không kết nối được
 *
 * Hàm kết thúc khi:
 * - Nhận được credentials hợp lệ (resolve)
 * - AbortSignal bị huỷ (reject với ABORTED)
 * - Lỗi không thể phục hồi như token hết hạn (reject)
 *
 * @param code - Mã pairing hiển thị cho người dùng
 * @param expiresAt - Thời điểm hết hạn (ISO string)
 * @param ttlSec - Số giây còn lại trước khi hết hạn
 * @param onShowCode - Callback để hiển thị mã lên UI
 * @param signal - AbortSignal để huỷ quá trình chờ
 */
function waitForPairingCompletion(
  code: string,
  expiresAt: string,
  ttlSec: number,
  onShowCode: (code: string, expiresAt: string, ttlSec: number) => void,
  signal?: AbortSignal,
): Promise<DeviceCredentials> {
  onShowCode(code, expiresAt, ttlSec);

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearInterval(interval);
      if (signal) {
        signal.removeEventListener("abort", onAbort);
      }
    };

    const onAbort = () => {
      cleanup();
      disconnectDeviceSocket();
      reject(new Error("ABORTED"));
    };

    if (signal?.aborted) {
      return onAbort();
    }
    if (signal) {
      signal.addEventListener("abort", onAbort);
    }

    const onSocketPaired = (creds: any) => {
      cleanup();
      if (creds && creds.accessToken) {
        const deviceCreds: DeviceCredentials = {
          deviceId: creds.deviceId,
          accessToken: creds.accessToken,
          refreshToken: creds.refreshToken,
          tokenExpiresAt: creds.tokenExpiresAt,
        };
        storeCredentials(deviceCreds);
        resolve(deviceCreds);
      }
    };

    initDeviceSocket(
      () => {},
      async () => {},
      onSocketPaired,
    );

    const interval = setInterval(async () => {
      try {
        const creds = await pollPairingStatus(code);
        if (creds) {
          cleanup();
          resolve(creds);
        }
      } catch (err) {
        cleanup();
        if (err instanceof PairingTokenConsumedError) {
          const stored = getStoredCredentials();
          if (stored) {
            resolve(stored);
          } else {
            reject(new DevicePendingActivationError());
          }
        } else {
          reject(err);
        }
      }
    }, 3000);
  });
}

/**
 * Đảm bảo thiết bị đã được ghép nối với hệ thống — entry point chính của luồng auth.
 *
 * Thứ tự thực hiện:
 * 1. Thử refresh credentials cũ → nếu thành công, trả về ngay
 * 2. Nếu không có credentials hợp lệ → yêu cầu mã pairing mới từ server
 * 3. Chờ admin phê duyệt (WebSocket + polling)
 * 4. Khi được phê duyệt → lưu và trả về credentials
 *
 * @param onShowCode - Callback hiển thị mã pairing lên UI
 * @param signal - AbortSignal để người dùng có thể huỷ quá trình ghép nối
 * @returns Credentials của thiết bị sau khi ghép nối thành công
 * @throws `DevicePendingActivationError` nếu thiết bị chờ admin kích hoạt
 * @throws `Error` với thông báo thân thiện nếu có lỗi mạng hoặc API
 */
export async function ensureDevicePaired(
  onShowCode: (code: string, expiresAt: string, ttlSec: number) => void,
  signal?: AbortSignal,
): Promise<DeviceCredentials> {
  const reused = await tryReuseStoredCredentials();
  if (reused) return reused;

  try {
    const { code, expiresAt, ttlSec = 300 } = await requestPairingCode();
    return await waitForPairingCompletion(
      code,
      expiresAt,
      ttlSec,
      onShowCode,
      signal,
    );
  } catch (err) {
    if (err instanceof DevicePendingActivationError) {
      throw err;
    }
    throw new Error(formatPairingError(err));
  }
}

/**
 * Làm mới access token bằng refresh token đang lưu.
 *
 * Dùng khi access token hết hạn (thường do interceptor của apiClient gọi tự động).
 * Sau khi refresh thành công, credentials mới sẽ được lưu vào localStorage.
 *
 * @returns Credentials mới với access token được làm mới
 * @throws Error nếu không có credentials hợp lệ hoặc server từ chối refresh token
 */
export async function refreshDeviceToken(): Promise<DeviceCredentials> {
  const current = getStoredCredentials();
  if (!current?.refreshToken || !isLikelyJwt(current.refreshToken)) {
    clearStoredCredentials();
    throw new Error("Chưa có credentials hợp lệ để refresh");
  }

  const { data } = await apiClient.post(API_ENDPOINTS.DEVICE.TOKEN_REFRESH, {
    refreshToken: current.refreshToken,
  });

  const res = data.data || data;
  const updated: DeviceCredentials = {
    ...current,
    accessToken: res.accessToken,
    refreshToken: res.refreshToken,
    tokenExpiresAt: res.tokenExpiresAt,
  };
  storeCredentials(updated);
  return updated;
}
