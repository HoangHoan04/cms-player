import {
  BadgeCheck,
  CalendarOff,
  CloudOff,
  Download,
  LoaderCircle,
  RefreshCw,
  Settings,
  Unplug,
} from "lucide-react";
import type { AppUpdateProgress } from "../../platform";
import { getPlatform } from "../../platform";
import {
  ProgressBar,
  SETTINGS_HINT,
  StatusScreen,
  StatusText,
  Steps,
} from "../ui/StatusScreen";

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

export function ConnectingScreen({ apiBaseUrl }: { apiBaseUrl: string }) {
  return (
    <StatusScreen>
      <StatusText
        icon={LoaderCircle}
        spinning
        title="Đang kết nối máy chủ"
        text={
          <>
            Đang liên hệ <strong>{hostOf(apiBaseUrl)}</strong>. Việc này thường
            chỉ mất vài giây.
          </>
        }
      />
    </StatusScreen>
  );
}

export function StartupErrorScreen({
  apiBaseUrl,
  message,
  onRetry,
  onOpenSettings,
}: {
  apiBaseUrl: string;
  message: string;
  onRetry: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <StatusScreen link="bad" note={SETTINGS_HINT}>
      <StatusText
        icon={Unplug}
        tone="bad"
        title="Không kết nối được máy chủ"
        text={message}
      >
        <p className="address">{apiBaseUrl}</p>
        <div className="btn-row">
          <button
            type="button"
            autoFocus
            className="btn btn-primary"
            onClick={onRetry}
          >
            <RefreshCw className="icon" />
            Thử lại
          </button>
          <button type="button" className="btn" onClick={onOpenSettings}>
            <Settings className="icon" />
            Mở cài đặt
          </button>
        </div>
      </StatusText>
    </StatusScreen>
  );
}

/** Bản cài không kèm địa chỉ máy chủ, người lắp đặt phải nhập trước khi ghép nối */
export function NoServerScreen({
  onOpenSettings,
}: {
  onOpenSettings: () => void;
}) {
  return (
    <StatusScreen note={SETTINGS_HINT}>
      <StatusText
        icon={Settings}
        title="Chưa có địa chỉ máy chủ"
        text="Mở cài đặt và nhập địa chỉ máy chủ Ledio của bạn. Sau đó màn hình sẽ hiện mã ghép nối."
      >
        <button
          type="button"
          autoFocus
          className="btn btn-primary"
          onClick={onOpenSettings}
        >
          <Settings className="icon" />
          Mở cài đặt
        </button>
      </StatusText>
    </StatusScreen>
  );
}

export function PendingApprovalScreen() {
  return (
    <StatusScreen link="ok">
      <div className="split">
        <StatusText
          icon={BadgeCheck}
          title="Đã ghép nối, đang chờ duyệt"
          text="Màn hình sẽ tự phát ngay khi quản trị viên duyệt, bạn không cần làm gì thêm."
        />
        <section className="card">
          <h2>Dành cho quản trị viên</h2>
          <Steps
            items={[
              <>
                Vào <strong>Chờ duyệt</strong> trong mục Thiết bị
              </>,
              "Tìm thiết bị vừa ghép nối",
              <>
                Bấm <strong>Duyệt</strong>
              </>,
            ]}
          />
        </section>
      </div>
    </StatusScreen>
  );
}

export function LoadingContentScreen({
  done,
  total,
}: {
  done?: number;
  total?: number;
}) {
  return (
    <StatusScreen link="ok">
      <StatusText
        title="Đang tải nội dung"
        text={
          total
            ? `Đã tải ${done} trên ${total} tệp. Tệp đã tải vẫn phát được khi mất mạng.`
            : "Đang nhận lịch phát từ máy chủ."
        }
      >
        <ProgressBar
          percent={total ? ((done ?? 0) / total) * 100 : undefined}
        />
      </StatusText>
    </StatusScreen>
  );
}

export function ContentErrorScreen({ message }: { message: string }) {
  return (
    <StatusScreen link="warn">
      <StatusText
        icon={CloudOff}
        tone="warn"
        title="Chưa tải được nội dung"
        text={`${message} Hệ thống đang tự thử lại, bạn không cần làm gì.`}
      >
        <ProgressBar />
      </StatusText>
    </StatusScreen>
  );
}

export function EmptyContentScreen() {
  return (
    <StatusScreen link="ok">
      <StatusText
        icon={CalendarOff}
        tone="muted"
        title="Chưa có nội dung để phát"
        text="Màn hình đã kết nối và sẵn sàng. Đặt lịch phát trên trang quản trị, nội dung sẽ tự xuất hiện ở đây."
      />
    </StatusScreen>
  );
}

export function UpdatingScreen({ version, percent }: AppUpdateProgress) {
  const current = getPlatform().getAppVersion();
  return (
    <StatusScreen link="ok">
      <StatusText
        icon={Download}
        title="Đang cập nhật Ledio Player"
        text={`Phiên bản ${current}${version ? ` lên ${version}` : ""}. Ứng dụng tự mở lại sau khi xong, đừng tắt máy.`}
      >
        <div className="bar-row">
          <ProgressBar percent={percent} />
          {Math.round(percent)}%
        </div>
      </StatusText>
    </StatusScreen>
  );
}
