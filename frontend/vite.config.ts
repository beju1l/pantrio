import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  plugins: [
    vue(),
    tailwind(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Pantrio – Eure Küche",
        short_name: "Pantrio",
        lang: "de",
        display: "standalone",
        background_color: "#f8f7ef",
        theme_color: "#204b3a",
        icons: [192, 512].map((n) => ({
          src: "/" + n + ".png",
          sizes: n + "x" + n,
          type: "image/png",
        })),
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 6000000,
        globPatterns: ["**/*.{js,css,html,woff2,svg,png}"],
        navigateFallbackDenylist: [/^\/api\//, /^\/r\//],
      },
    }),
  ],
  server: {
    proxy: { "/api": "http://127.0.0.1:8788", "/r/": "http://127.0.0.1:8788" },
  },
});
