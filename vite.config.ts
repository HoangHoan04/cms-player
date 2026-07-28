import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: "remove-crossorigin",
      transformIndexHtml: {
        order: "post",
        handler(html: string) {
          return html.replace(/ crossorigin(="[^"]*")?/g, "");
        },
      },
    },
  ],
  // Đường dẫn tương đối để bundle chạy được cả khi phục vụ qua custom protocol
  // của Electron và qua WebViewAssetLoader của Android, không chỉ ở web root.
  base: "./",
  server: {
    port: 3010,
    strictPort: true,
    open: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
