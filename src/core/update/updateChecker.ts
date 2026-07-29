import axios from "axios";
import { apiClient } from "../../api/client";
import type { UpdatePayload } from "../../platform";
import { getPlatform } from "../../platform";
import { getRuntimeConfig } from "../config/runtimeConfig";

import { EOsType } from "../../types/enums";

const INITIAL_DELAY_MS = 60_000;

interface UpdateCheckResponse {
  hasUpdate: boolean;
  version?: string;
  versionCode?: number;
  url?: string;
  sha512?: string;
  mandatory?: boolean;
  notes?: string;
}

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

export async function checkForUpdate(): Promise<UpdateCheckResponse | null> {
  const platform = getPlatform();
  if (platform.kind === "web") return null;

  const info = await platform.getDeviceInfo();
  const target = osTypeToUpdatePlatform(info.osType);
  if (!target) return null;

  try {
    const { data } = await apiClient.get<{ data?: UpdateCheckResponse }>(
      "/player/app-update/check",
      {
        params: {
          platform: target,
          arch: info.arch,
          version: platform.getAppVersion(),
          versionCode: platform.getAppVersionCode?.(),
        },
      },
    );
    return data.data ?? (data as UpdateCheckResponse);
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404)
      return null;
    console.warn("[update] Không kiểm tra được bản cập nhật:", error);
    return null;
  }
}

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

export function startUpdateCheckLoop(intervalMs?: number): () => void {
  if (getPlatform().kind === "web") return () => { };

  const period =
    intervalMs ?? getRuntimeConfig().updateCheckIntervalHours * 60 * 60 * 1000;

  const firstRun = setTimeout(() => void checkAndApply(), INITIAL_DELAY_MS);
  const timer = setInterval(() => void checkAndApply(), period);

  return () => {
    clearTimeout(firstRun);
    clearInterval(timer);
  };
}
