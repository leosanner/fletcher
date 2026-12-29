// The one place the screens read data from. Real providers replace what fills
// it, and the screens stay as they are.
import {
  type Account,
  type Answer,
  answerQuestion,
  approvePrd,
  approveTicketMap,
  askForChanges,
  exampleAccounts,
  exampleReply,
  exampleRuns,
  type Model,
  type Plan,
  planImplementation,
  type Recording,
  type RecordingName,
  type Run,
  type Step,
  sendRound,
  startRun,
} from "@fletcher/core";
import { create } from "zustand";
import { recordings } from "./recordings";

/** The part of a run whose details are open. */
export type Selection =
  { kind: "step"; name: Step["name"] } | { kind: "ticket"; number: number };

/** Its id on the canvas. */
export const selectionId = (selection: Selection) =>
  selection.kind === "step" ? selection.name : String(selection.number);

export const planningModel: Model = { provider: "Claude", name: "Opus" };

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
  /** The form for a new run takes the place of the run. */
  newRunOpen: boolean;
  openNewRun: () => void;
  /** The idea written in the form, kept until a run starts from it. */
  idea: string;
  setIdea: (idea: string) => void;
  startRun: (project: string, idea: string) => void;
  answer: (runId: string, number: number, answer?: Answer) => void;
  sendRound: (runId: string) => void;
  approvePrd: (runId: string) => void;
  /** What is being written about each PRD. Absent while nothing is. */
  changeNotes: Record<string, string | undefined>;
  setChangeNote: (runId: string, note: string | undefined) => void;
  sendChangeNote: (runId: string) => void;
  planImplementation: (
    runId: string,
    change: { orchestrator?: Model } & Partial<Plan>,
  ) => void;
  approveTicketMap: (runId: string) => void;
  /** Set when an action has moved on, for the details' title to take focus. */
  focusTitle: boolean;
  titleFocused: () => void;
  openRepository: () => void;
  selectRun: (id: string) => void;
  toggleSidebar: () => void;
};

const updateRun = (runs: Run[], id: string, to: (run: Run) => Run) =>
  runs.map((run) => (run.id === id ? to(run) : run));

/** What opening a step's details, from anywhere, shows. */
const stepDetails = (name: Step["name"]) => ({
  selection: { kind: "step", name } satisfies Selection,
  detailsExpanded: opensExpanded.includes(name),
});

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
      if (selection.kind === "step") return stepDetails(selection.name);
      return { selection, detailsExpanded: false };
    }),
  closeDetails: () => set({ selection: null, detailsExpanded: false }),
  toggleDetailsExpanded: () =>
    set((state) => ({ detailsExpanded: !state.detailsExpanded })),
  // Opens the example project: there are no real repositories yet.
  openRepository: () =>
    set((state) => ({
      selectedRunId: state.selectedRunId ?? state.runs[0].id,
      newRunOpen: false,
    })),
  selectRun: (id) =>
    set((state) =>
      // What was open belongs to the run that is left.
      id === state.selectedRunId
        ? { newRunOpen: false }
        : {
            selectedRunId: id,
            newRunOpen: false,
            selection: null,
            detailsExpanded: false,
          },
    ),
  newRunOpen: false,
  idea: "",
  setIdea: (idea) => set({ idea }),
  openNewRun: () =>
    set({ newRunOpen: true, selection: null, detailsExpanded: false }),
  // The invented agent answers at once: there is nothing to wait for.
  startRun: (project, idea) =>
    set((state) => {
      const run = startRun({
        id: `run-${state.runs.length + 1}`,
        project,
        idea,
        model: planningModel,
      });
      if (!run) return {};
      return {
        runs: [...state.runs, exampleReply(run)],
        selectedRunId: run.id,
        newRunOpen: false,
        idea: "",
        focusTitle: true,
        ...stepDetails("Questions"),
      };
    }),
  answer: (runId, number, answer) =>
    set((state) => ({
      runs: updateRun(state.runs, runId, (run) =>
        answerQuestion(run, number, answer),
      ),
    })),
  sendRound: (runId) =>
    set((state) => {
      const runs = updateRun(state.runs, runId, (run) =>
        exampleReply(sendRound(run)),
      );
      // Without a next round, the PRD is what there is to see.
      const nextRound = runs.find((run) => run.id === runId)?.questions?.open;
      return {
        runs,
        focusTitle: true,
        ...(nextRound ? {} : stepDetails("PRD")),
      };
    }),
  approvePrd: (runId) =>
    set((state) => ({
      runs: updateRun(state.runs, runId, (run) =>
        exampleReply(approvePrd(run)),
      ),
      focusTitle: true,
      // The map is what there is to see next.
      ...stepDetails("Tickets"),
    })),
  changeNotes: {},
  setChangeNote: (runId, note) =>
    set((state) => ({
      changeNotes: { ...state.changeNotes, [runId]: note },
    })),
  sendChangeNote: (runId) =>
    set((state) => ({
      runs: updateRun(state.runs, runId, (run) =>
        exampleReply(askForChanges(run, state.changeNotes[runId] ?? "")),
      ),
      changeNotes: { ...state.changeNotes, [runId]: undefined },
      focusTitle: true,
    })),
  planImplementation: (runId, change) =>
    set((state) => ({
      runs: updateRun(state.runs, runId, (run) =>
        planImplementation(run, change),
      ),
    })),
  approveTicketMap: (runId) =>
    set((state) => ({
      runs: updateRun(state.runs, runId, (run) =>
        exampleReply(approveTicketMap(run)),
      ),
      focusTitle: true,
    })),
  focusTitle: false,
  titleFocused: () => set({ focusTitle: false }),
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
}));
