import {
  ListVideo,
  MonitorCog,
  PlugZap,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { getRuntimeConfig } from "../../core/config/runtimeConfig";
import { getPlatform } from "../../platform";
import type { ResolvedContent } from "../../types/domain";
import { Logo } from "../ui/Logo";
import { ComputerTab } from "./ComputerTab";
import { ConnectionTab } from "./ConnectionTab";
import { MaintenanceTab } from "./MaintenanceTab";
import { PinScreen } from "./PinScreen";
import { QueueTab } from "./QueueTab";

type TabKey = "connection" | "queue" | "maintenance" | "computer";

const TABS: { key: TabKey; name: string; icon: LucideIcon }[] = [
  { key: "connection", name: "Kết nối", icon: PlugZap },
  { key: "queue", name: "Hàng đợi phát", icon: ListVideo },
  { key: "maintenance", name: "Bảo trì", icon: Wrench },
  { key: "computer", name: "Máy tính này", icon: MonitorCog },
];

export function SettingsScreen({
  onClose,
  content,
  onRefresh,
}: {
  onClose: () => void;
  content: ResolvedContent | null;
  onRefresh?: () => Promise<void>;
}) {
  const platform = getPlatform();
  const [unlocked, setUnlocked] = useState(false);
  const [tab, setTab] = useState<TabKey>("connection");
  const unlock = useCallback(() => setUnlocked(true), []);

  // Bản máy tính giấu con trỏ khi phát, mở cài đặt thì phải hiện lại
  useEffect(() => {
    document.documentElement.dataset.cursor = "visible";
    return () => {
      delete document.documentElement.dataset.cursor;
    };
  }, []);

  if (!unlocked) return <PinScreen onUnlock={unlock} onClose={onClose} />;

  const tabs = TABS.filter(
    (t) => t.key !== "computer" || platform.getDesktopSettings,
  );

  return (
    <div className="settings">
      <div className="settings-side">
        <Logo />
        <nav className="nav">
          {tabs.map(({ key, name, icon: Icon }) => (
            <button
              key={key}
              type="button"
              aria-current={key === tab ? "page" : undefined}
              onClick={() => setTab(key)}
            >
              <Icon className="icon" />
              {name}
            </button>
          ))}
        </nav>
        <div className="settings-device">
          {getRuntimeConfig().deviceName && (
            <p>{getRuntimeConfig().deviceName}</p>
          )}
          <p>Phiên bản {platform.getAppVersion()}</p>
        </div>
      </div>
      <main className="settings-main">
        <header className="settings-head">
          <h1>{tabs.find((t) => t.key === tab)?.name}</h1>
          <button type="button" className="btn btn-small" onClick={onClose}>
            <X className="icon" />
            Đóng
          </button>
        </header>
        {tab === "connection" && <ConnectionTab />}
        {tab === "queue" && <QueueTab content={content} onRefresh={onRefresh} />}
        {tab === "maintenance" && <MaintenanceTab />}
        {tab === "computer" && <ComputerTab />}
      </main>
    </div>
  );
}
