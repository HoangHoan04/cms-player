import { RotateCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { StatusScreen, StatusText } from "./ui/StatusScreen";

const RELOAD_MS = 5000;

/** Lỗi giao diện thì báo ngắn gọn rồi tự nạp lại, màn hình không bị đứng vì không ai trông */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info);
    setTimeout(() => window.location.reload(), RELOAD_MS);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <StatusScreen>
        <StatusText
          icon={RotateCw}
          tone="warn"
          title="Màn hình đang tự khởi động lại"
          text="Trình phát vừa gặp sự cố. Nội dung sẽ tiếp tục trong giây lát, bạn không cần làm gì."
        />
      </StatusScreen>
    );
  }
}
