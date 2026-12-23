import { defineConfig } from "electron-vite";

// The main process only: the spike has no window.
export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        input: "src/electron-main.ts",
        output: { entryFileNames: "index.js" },
      },
    },
  },
});
