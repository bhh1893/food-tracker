import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Vite pastes files under 4 KB into the CSS. A font there would download on every
    // visit even when no character needs it, so fonts always stay files.
    assetsInlineLimit: (path) => (path.endsWith(".woff2") ? false : undefined),
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    // Tests must not depend on what an earlier test left mocked.
    restoreMocks: true,
    unstubGlobals: true,
    // Far from UTC, which is what CI runs in: a date bug that only shows away from
    // UTC would otherwise pass there.
    env: { TZ: "Pacific/Auckland" },
  },
});
