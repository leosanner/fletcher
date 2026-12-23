import { app } from "electron";
import { runScenario } from "./run-scenario.ts";

// No window: one session, then quit. Errors are caught, or Electron would show
// them in a dialog and stay open. Not awaited at the top level, because the app
// only becomes ready once this module has been evaluated.
app.dock?.hide();
app
  .whenReady()
  .then(() => runScenario(process.argv.slice(2)))
  .then(
    (code) => app.exit(code),
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
