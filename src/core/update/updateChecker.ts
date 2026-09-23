import axios from "axios";
import type { UpdatePayload } from "../../platform";
import { getPlatform } from "../../platform";
import { updateService } from "../../services";
import { getRuntimeConfig } from "../config/runtimeConfig";

import { EOsType } from "../../types/enums";

/**
 * Thời gian chờ trước khi kiểm tra update lần đầu sau khi app khởi động.
 * Delay 60 giây để tránh cạnh tranh tài nguyên mạng khi app vừa mở —
 * ưu tiên cho heartbeat và content sync trước.
 */
const INITIAL_DELAY_MS = 60_000;

import type { UpdateCheckResponse } from "../../dto";
export type { UpdateCheckResponse };

/**
 * Chuyển đổi loại OS của thiết bị sang tên platform update tương ứng.
 *
 * Server update service dùng tên platform để xác định file update đúng:
 * - WINDOWS → Windows installer (.exe)
 * - LINUX → Linux binary hoặc AppImage
 * - ANDROID → APK
 * - Web platform không hỗ trợ cập nhật qua API (tự cập nhật qua browser)
 *
 * @param osType - Loại OS từ platform.getDeviceInfo()
 * @returns Tên platform cho update server, hoặc `null` nếu không hỗ trợ
 */
function osTypeToUpdatePlatform(osType?: string): string | null {
  switch (osType) {
    case EOsType.WINDOWS:
      return EOsType.WINDOWS;
    case EOsType.LINUX:
      return EOsType.LINUX;
    case EOsType.ANDROID:
      return EOsType.ANDROID;
    default:
      return null;
  }
}

/**
 * Kiểm tra xem có bản cập nhật app mới không trên update server.
 *
 * Gửi thông tin về platform (OS), kiến trúc CPU, phiên bản hiện tại
 * lên server để server quyết định có bản mới phù hợp không.
 *
 * Không chạy trên web platform (web tự cập nhật qua browser/CDN).
 * Nếu server trả 404: không có bản cho platform này → `null`
 * Nếu lỗi khác: log warning và trả về `null` (không crash app).
 *
 * @returns Thông tin bản cập nhật mới (url, version, sha512...) hoặc `null`
 */
export async function checkForUpdate(): Promise<UpdateCheckResponse | null> {
  const platform = getPlatform();
  if (platform.kind === "web") return null;

  const info = await platform.getDeviceInfo();
  const target = osTypeToUpdatePlatform(info.osType);
  if (!target) return null;

  try {
    const data = await updateService.checkUpdate({
      platform: target,
      arch: info.arch,
      version: platform.getAppVersion(),
      versionCode: platform.getAppVersionCode?.(),
    });
    return data.data ?? (data as UpdateCheckResponse);
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404)
      return null;
    console.warn("[update] Không kiểm tra được bản cập nhật:", error);
    return null;
  }
}

/**
 * Kiểm tra và áp dụng bản cập nhật nếu có.
 *
 * Nếu server báo `hasUpdate = true` và có `url`, tiến hành:
 * 1. Log thông tin bản mới
 * 2. Tạo UpdatePayload với url, version, sha512 (để verify), mandatory flag
 * 3. Gọi `platform.applyUpdate()` — platform sẽ tải xuống và cài đặt
 *    (có thể restart app hoặc hiển thị prompt tùy platform)
 */
async function checkAndApply(): Promise<void> {
  const result = await checkForUpdate();
  if (!result?.hasUpdate || !result.url) return;

  console.info(`[update] Có bản mới ${result.version}, bắt đầu cài đặt`);

  const payload: UpdatePayload = {
    version: result.version,
    url: result.url,
    sha512: result.sha512,
    mandatory: result.mandatory,
  };

  try {
    await getPlatform().applyUpdate(payload);
  } catch (err) {
    console.error("[update] Cài bản mới thất bại:", err);
  }
}

/**
 * Khởi động vòng lặp kiểm tra bản cập nhật định kỳ.
 *
 * Không chạy trên web platform (trả về hàm cleanup rỗng ngay).
 *
 * Lịch chạy:
 * - Lần đầu: sau `INITIAL_DELAY_MS` (60 giây) kể từ khi app khởi động
 * - Các lần tiếp theo: mỗi `updateCheckIntervalHours` (mặc định 6 giờ)
 *
 * Delay ban đầu giúp tránh cạnh tranh tài nguyên mạng khi app vừa mở.
 *
 * @param intervalMs - Khoảng thời gian giữa các lần kiểm tra (ms).
 *   Mặc định lấy từ `runtimeConfig.updateCheckIntervalHours * 3600 * 1000`.
 * @returns Hàm cleanup để dừng vòng lặp (xóa cả first-run timeout)
 */
export function startUpdateCheckLoop(intervalMs?: number): () => void {
  if (getPlatform().kind === "web") return () => {};

  const period =
    intervalMs ?? getRuntimeConfig().updateCheckIntervalHours * 60 * 60 * 1000;

  const firstRun = setTimeout(() => void checkAndApply(), INITIAL_DELAY_MS);
  const timer = setInterval(() => void checkAndApply(), period);

  return () => {
    clearTimeout(firstRun);
    clearInterval(timer);
  };
}
