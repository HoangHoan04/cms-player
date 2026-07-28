import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";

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
  base: "./",
  build: {
    target: "chrome70",
    cssTarget: "chrome70",
  },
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
