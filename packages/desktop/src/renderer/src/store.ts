// The one place the screens read data from. Real providers replace what fills
// it, and the screens stay as they are.
import {
  type Account,
  exampleAccounts,
  exampleRuns,
  type Recording,
  type RecordingName,
  type Run,
  type Step,
} from "@fletcher/core";
import { create } from "zustand";
import { recordings } from "./recordings";

/** The part of a run whose details are open. */
export type Selection =
  { kind: "step"; name: Step["name"] } | { kind: "ticket"; number: number };

/** Its id on the canvas. */
export const selectionId = (selection: Selection) =>
  selection.kind === "step" ? selection.name : String(selection.number);

/** These steps have much to read, so their details open expanded. */
const opensExpanded: Step["name"][] = ["Questions", "PRD", "Document"];

type AppState = {
  accounts: Account[];
  runs: Run[];
  recordings: Map<RecordingName, Recording>;
  /** When each replayed session was first looked at, by run and ticket. */
  replayStarts: Record<string, number>;
  startReplay: (key: string) => void;
  /** No run is selected until a project is open. */
  selectedRunId: string | null;
  sidebarCollapsed: boolean;
  /** No details are open when nothing is selected. */
  selection: Selection | null;
  detailsExpanded: boolean;
  select: (selection: Selection) => void;
  closeDetails: () => void;
  toggleDetailsExpanded: () => void;
  openRepository: () => void;
  selectRun: (id: string) => void;
  toggleSidebar: () => void;
};

export const useAppStore = create<AppState>()((set) => ({
  accounts: exampleAccounts,
  runs: exampleRuns,
  recordings,
  replayStarts: {},
  // A session goes on while it is not looked at, so it starts only once.
  startReplay: (key) =>
    set((state) =>
      key in state.replayStarts
        ? {}
        : { replayStarts: { ...state.replayStarts, [key]: Date.now() } },
    ),
  selectedRunId: null,
  sidebarCollapsed: false,
  selection: null,
  detailsExpanded: false,
  select: (selection) =>
    set((state) => {
      // Selecting what is already open leaves it as it is.
      const open = state.selection;
      if (open && selectionId(open) === selectionId(selection)) return {};
      const detailsExpanded =
        selection.kind === "step" && opensExpanded.includes(selection.name);
      return { selection, detailsExpanded };
    }),
  closeDetails: () => set({ selection: null, detailsExpanded: false }),
  toggleDetailsExpanded: () =>
    set((state) => ({ detailsExpanded: !state.detailsExpanded })),
  // Opens the example project: there are no real repositories yet.
  openRepository: () =>
    set((state) => ({
      selectedRunId: state.selectedRunId ?? state.runs[0].id,
    })),
  selectRun: (id) =>
    set((state) =>
      // What was open belongs to the run that is left.
      id === state.selectedRunId
        ? {}
        : { selectedRunId: id, selection: null, detailsExpanded: false },
    ),
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
}));
