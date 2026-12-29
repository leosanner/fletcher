// The one place the screens read data from. Real providers replace what fills
// it, and the screens stay as they are.
import {
  type Account,
  exampleAccounts,
  exampleRuns,
  type Run,
} from "@fletcher/core";
import { create } from "zustand";

type AppState = {
  accounts: Account[];
  runs: Run[];
  projectOpen: boolean;
  selectedRunId: string | null;
  sidebarCollapsed: boolean;
  openRepository: () => void;
  selectRun: (id: string) => void;
  toggleSidebar: () => void;
};

export const useAppStore = create<AppState>()((set) => ({
  accounts: exampleAccounts,
  runs: exampleRuns,
  projectOpen: false,
  selectedRunId: null,
  sidebarCollapsed: false,
  // Opens the example project: there are no real repositories yet.
  openRepository: () =>
    set((state) => ({
      projectOpen: true,
      selectedRunId: state.selectedRunId ?? state.runs[0].id,
    })),
  selectRun: (id) => set({ selectedRunId: id }),
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
}));
