import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { loadRuntimeConfig } from "./core/config/runtimeConfig.ts";
import { getPlatform } from "./platform";
import "./index.css";

// Cấu hình phải sẵn sàng trước khi có request đầu tiên, nếu không lần gọi API
// đầu tiên sẽ bắn vào server mặc định lúc build thay vì server đang cấu hình.
loadRuntimeConfig()
  .then((config) => getPlatform().setApiBaseUrl?.(config.apiBaseUrl))
  .catch(() => undefined)
  .finally(() => {
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
