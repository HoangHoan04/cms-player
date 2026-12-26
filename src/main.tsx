import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { bindInstallIdentity } from "./core/auth/deviceAuth.ts";
import { loadRuntimeConfig } from "./core/config/runtimeConfig.ts";
import "./core/util/ensureCryptoRandomUUID.ts";
import "./styles/fonts.css";
import "./styles/player.css";
import { getPlatform } from "./platform";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

loadRuntimeConfig()
  .then((config) => {
    bindInstallIdentity(getPlatform().getInstallId?.());
    return getPlatform().setApiBaseUrl?.(config.apiBaseUrl);
  })
  .catch(() => undefined)
  .finally(() => {
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <ErrorBoundary>
          <QueryClientProvider client={queryClient}>
            <App />
          </QueryClientProvider>
        </ErrorBoundary>
      </StrictMode>,
    );
  });
