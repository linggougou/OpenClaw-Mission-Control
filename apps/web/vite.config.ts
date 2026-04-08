import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:4311",
        changeOrigin: true
      },
      "/healthz": {
        target: "http://127.0.0.1:4311",
        changeOrigin: true
      }
    },
    allowedHosts: [
      "myopenclaw.xn--fcs56x77n.xn--6qq986b3xl"
    ]
  },
  preview: {
    host: "127.0.0.1",
    port: 4173
  }
});
