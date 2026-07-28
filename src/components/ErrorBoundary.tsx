import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
}

// dnvbownv

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[ErrorBoundary]", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100vh",
              background: "#000",
              color: "#ff8a8a",
              fontSize: 16,
              textAlign: "center",
              padding: 32,
              fontFamily: "system-ui, sans-serif",
            }}
          >
            <div style={{ fontSize: 22, fontWeight: 600, marginBottom: 8 }}>
              Player gặp sự cố
            </div>
            <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 14 }}>
              Hệ thống sẽ tự động khôi phục...
            </div>
          </div>
        )
      );
    }

    return this.props.children;
  }
}
