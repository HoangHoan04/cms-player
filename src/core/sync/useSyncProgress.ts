import { useEffect, useState } from "react";
import { subscribeSyncState } from "./mediaSync";

const OFFLINE_NOTICE_MS = 10_000;

/** Số tệp đã tải trên tổng số của đợt đồng bộ hiện tại, bằng 0 khi không tải gì */
export function useSyncProgress() {
  const [batch, setBatch] = useState({ left: 0, total: 0 });

  useEffect(
    () =>
      subscribeSyncState((left) =>
        setBatch((prev) => {
          if (!left) return { left: 0, total: 0 };
          // Có tệp mới thêm vào thì tổng tăng theo, phần đã xong giữ nguyên
          const added = Math.max(0, left - prev.left);
          return { left, total: prev.total + added };
        }),
      ),
    [],
  );

  return { done: batch.total - batch.left, total: batch.total };
}

/** Bật lên một lúc khi vừa mất mạng rồi tự tắt, không che quảng cáo suốt thời gian mất mạng */
export function useNetworkNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = () => {
      setVisible(true);
      timer = setTimeout(() => setVisible(false), OFFLINE_NOTICE_MS);
    };
    const hide = () => {
      clearTimeout(timer);
      setVisible(false);
    };
    window.addEventListener("offline", show);
    window.addEventListener("online", hide);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("offline", show);
      window.removeEventListener("online", hide);
    };
  }, []);

  return visible;
}
