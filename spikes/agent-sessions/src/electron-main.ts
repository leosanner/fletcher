import { app } from "electron";

// No window: one session, then quit. Errors are caught, or Electron would show
// them in a dialog and stay open. The runners are imported only then, because
// they look for the providers' executables as they load. Not awaited at the top level, because the app
// only becomes ready once this module has been evaluated.
app.dock?.hide();
app
  .whenReady()
  .then(() => import("./run-scenario.ts"))
  .then(({ runScenario }) => runScenario(process.argv.slice(2)))
  .then(
    (code) => app.exit(code),
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
