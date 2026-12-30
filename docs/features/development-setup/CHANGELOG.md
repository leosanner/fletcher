# Changelog: Development setup

## 2026-12-30: UI design

- Spec: #18 (milestone "UI design")
- Tickets: #19, #20, #21, #22, #23, #24, #25, #26, #27
- The app now opens on the [run screens](../run-screens/README.md), at 1440 by 900.
- Smoke tests cover the screens and run without showing a window or taking the focus.
- CI gives the tests a 1920x1080 virtual screen.

## 2026-12-22: Project setup

- Spec: #2 (milestone "Project setup")
- Tickets: #3, #4, #5, #6
- Feature created: a pnpm workspace with a core package and an Electron desktop app.
- The app opens a window showing a React page styled with Tailwind CSS.
- One command each to run, build, typecheck, lint and test, including a smoke test of the built app.
- A GitHub Actions workflow runs the checks on pull requests.
