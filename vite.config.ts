import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig(({ mode }) => ({
  build: {
    outDir:
      mode === "android"
        ? "android-dist"
        : mode === "desktop"
          ? "desktop-dist"
          : "dist",
  },
  base: "./",
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/local-data/**",
        "**/private/**",
        "**/backups/**",
        "**/exports/**",
      ],
    },
  },
  plugins: [
    react(),
    tailwind(),
    mode !== "desktop" &&
      mode !== "android" &&
      VitePWA({
        registerType: "autoUpdate",
        manifest: {
          name: "SkillTree 技能树",
          short_name: "技能树",
          theme_color: "#137563",
          background_color: "#f6f8f8",
          display: "standalone",
          icons: [
            { src: "tree.svg", sizes: "any", type: "image/svg+xml" },
            ...[192, 512].map((n) => ({
              src: "icon" + n + ".png",
              sizes: n + "x" + n,
              type: "image/png",
            })),
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,html,css,svg,png,json}"],
          maximumFileSizeToCacheInBytes: 4500000,
        },
      }),
  ],
}));
