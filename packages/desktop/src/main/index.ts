import { join } from "node:path";
import { app, BrowserWindow } from "electron";

// Set by the window tests, so that they never get in the developer's way.
const hidden = process.env.FLETCHER_HIDDEN_WINDOW === "1";

// Before the app finishes launching, so that it never takes the focus or gets
// an icon in the Dock.
if (hidden && process.platform === "darwin") {
  app.setActivationPolicy("prohibited");
}

function createWindow() {
  const window = new BrowserWindow({
    show: !hidden,
    // The size of the design, without the window's frame.
    width: 1440,
    height: 900,
    useContentSize: true,
    webPreferences: {
      preload: join(import.meta.dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // A hidden window would otherwise slow its timers and animation frames.
      backgroundThrottling: !hidden,
    },
  });

  // Links, such as the canvas's attribution, must not open windows.
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  // Set by `electron-vite dev`; a build loads the page from disk.
  const devServerUrl = process.env.ELECTRON_RENDERER_URL;
  if (devServerUrl) {
    window.loadURL(devServerUrl);
  } else {
    window.loadFile(join(import.meta.dirname, "../renderer/index.html"));
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
