import { Eraser, Send, Unlink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { clearStoredCredentials } from "../../core/auth/deviceAuth";
import { getRuntimeConfig } from "../../core/config/runtimeConfig";
import { countPendingOutbox, flushOutbox } from "../../core/offline/outbox";
import { clearMediaCache } from "../../core/sync/mediaSync";
import { getPlatform } from "../../platform";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { ActionNote } from "./ActionNote";
import { useAction } from "./useAction";

export function MaintenanceTab() {
  const [pending, setPending] = useState<number>();
  const [unpairing, setUnpairing] = useState(false);
  const { busy, result, run } = useAction();

  const recount = useCallback(
    () => countPendingOutbox().then(setPending),
    [],
  );
  useEffect(() => {
    void recount();
  }, [recount]);

  const unpair = async () => {
    clearStoredCredentials();
    await getPlatform().restartApp();
  };

  return (
    <div className="settings-body">
      <div className="row">
        <Send className="icon" />
        <div className="row-text">
          <p>Gửi lại hàng đợi</p>
          <small>
            {pending
              ? `${pending} bản ghi lượt phát đang chờ gửi về máy chủ`
              : "Không có bản ghi nào đang chờ gửi"}
          </small>
        </div>
        <button
          type="button"
          autoFocus
          className="btn"
          disabled={busy}
          onClick={() =>
            void run(
              () => flushOutbox().then(recount),
              "Đã gửi hàng đợi",
              "Không gửi được hàng đợi",
            )
          }
        >
          Gửi lại
        </button>
      </div>
      <div className="row">
        <Eraser className="icon" />
        <div className="row-text">
          <p>Xoá bộ nhớ media</p>
          <small>Nội dung sẽ được tải lại từ đầu</small>
        </div>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() =>
            void run(
              clearMediaCache,
              "Đã xoá bộ nhớ media",
              "Không xoá được bộ nhớ media",
            )
          }
        >
          Xoá bộ nhớ
        </button>
      </div>
      <div className="row">
        <Unlink className="icon" />
        <div className="row-text">
          <p>Huỷ ghép nối</p>
          <small>Màn hình ngừng phát và hiện mã ghép nối mới</small>
        </div>
        <button
          type="button"
          className="btn btn-danger"
          disabled={busy}
          onClick={() => setUnpairing(true)}
        >
          Huỷ ghép nối
        </button>
      </div>
      <div className="settings-foot">
        <ActionNote result={result} />
      </div>
      {unpairing && (
        <ConfirmDialog
          title="Huỷ ghép nối màn hình này?"
          text={`${getRuntimeConfig().deviceName || "Màn hình này"} sẽ ngừng phát ngay. Muốn phát lại, bạn phải nhập mã mới trên trang quản trị và chờ duyệt.`}
          confirmText="Huỷ ghép nối"
          cancelText="Giữ ghép nối"
          onCancel={() => setUnpairing(false)}
          onConfirm={() => {
            setUnpairing(false);
            void run(unpair, "Đã huỷ ghép nối", "Không huỷ được ghép nối");
          }}
        />
      )}
    </div>
  );
}
