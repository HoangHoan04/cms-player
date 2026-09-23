import { API_ENDPOINTS } from "../../services";
import { getStoredCredentials } from "../auth/deviceAuth";
import { postReliable } from "../offline/outbox";

import { EPopStatus } from "../../types/enums";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Ghi nhận bằng chứng phát quảng cáo / nội dung (Proof of Play - POP):
 * Mỗi khi một media hoàn thành lượt phát (hoặc bị lỗi), hàm này được gọi để:
 * 1. Thu thập thời gian phát, thời lượng thực phát và trạng thái (SUCCESS / FAILED).
 * 2. Đưa vào hàng đợi Outbox (hỗ trợ offline lưu tới 7 ngày) và gửi lên CMS server để lập báo cáo / nghiệm thu quảng cáo.
 *
 * @param mediaId ID của file media vừa phát
 * @param playedAt Thời điểm bắt đầu phát
 * @param durationServed Thời lượng thực tế đã hiển thị trên màn hình (giây)
 * @param status Trạng thái phát (SUCCESS / FAILED)
 * @param playlistId ID playlist chứa nội dung (nếu có)
 */
export async function reportProofOfPlay(
  mediaId: string,
  playedAt: Date,
  durationServed: number,
  status: EPopStatus = EPopStatus.SUCCESS,
  playlistId?: string,
) {
  const creds = getStoredCredentials();
  if (!creds?.deviceId) return;

  await postReliable(
    API_ENDPOINTS.DEVICE.PROOF_OF_PLAY,
    {
      mediaId,
      playlistId,
      playedAt: playedAt.toISOString(),
      durationServed,
      status,
    },
    { maxAgeMs: SEVEN_DAYS_MS },
  );
}
