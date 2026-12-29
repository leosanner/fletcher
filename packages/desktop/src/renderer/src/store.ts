// The one place the screens read data from. Real providers replace what fills
// it, and the screens stay as they are.
import {
  type Account,
  type Answer,
  answerPermission,
  answerQuestion,
  approvePrd,
  approveTicketMap,
  askForChanges,
  type BuildChange,
  chooseBuildSettings,
  exampleAccounts,
  exampleMoment,
  exampleReply,
  exampleRuns,
  type Model,
  type PermissionRequest,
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
  chooseBuildSettings: (runId: string, change: BuildChange) => void;
  approveTicketMap: (runId: string) => void;
  answerPermission: (
    runId: string,
    number: number,
    chosen: NonNullable<PermissionRequest["chosen"]>,
  ) => void;
  /**
   * The runs whose invented work goes on: those the developer has let go on.
   * The others stay as the design draws them.
   */
  movingRuns: string[];
  /** A second passes for the moving runs. */
  tick: () => void;
  /** How often something was jumped to: each time, it is brought into view. */
  jumps: number;
  /** Opens something that waits for the developer. */
  jumpTo: (item: Selection) => void;
  /**
   * Set when an action has moved on, for the details to show the result and
   * its title to take focus.
   */
  showResult: boolean;
  resultShown: () => void;
  openRepository: () => void;
  selectRun: (id: string) => void;
  toggleSidebar: () => void;
};

const withMoving = (movingRuns: string[], id: string) =>
  movingRuns.includes(id) ? movingRuns : [...movingRuns, id];

const updateRun = (runs: Run[], id: string, to: (run: Run) => Run) =>
  runs.map((run) => (run.id === id ? to(run) : run));

/** What opening a step's details, from anywhere, shows. */
const stepDetails = (name: Step["name"]) => ({
  selection: { kind: "step", name } satisfies Selection,
  detailsExpanded: opensExpanded.includes(name),
});

export const useAppStore = create<AppState>()((set, get) => ({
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
        showResult: true,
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
        exampleReply(sendRound(run), state.runs),
      );
      // Without a next round, the PRD is what there is to see.
      const nextRound = runs.find((run) => run.id === runId)?.questions?.open;
      return {
        runs,
        showResult: true,
        ...(nextRound ? {} : stepDetails("PRD")),
      };
    }),
  approvePrd: (runId) =>
    set((state) => ({
      runs: updateRun(state.runs, runId, (run) =>
        exampleReply(approvePrd(run)),
      ),
      showResult: true,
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
      showResult: true,
    })),
  chooseBuildSettings: (runId, change) =>
    set((state) => ({
      runs: updateRun(state.runs, runId, (run) =>
        chooseBuildSettings(run, change),
      ),
    })),
  approveTicketMap: (runId) =>
    set((state) => ({
      runs: updateRun(state.runs, runId, (run) =>
        exampleReply(approveTicketMap(run)),
      ),
      movingRuns: withMoving(state.movingRuns, runId),
      showResult: true,
    })),
  answerPermission: (runId, number, chosen) =>
    set((state) => ({
      runs: updateRun(state.runs, runId, (run) =>
        exampleReply(answerPermission(run, number, chosen)),
      ),
      movingRuns: withMoving(state.movingRuns, runId),
      // The buttons go, so the focus needs somewhere to be.
      showResult: true,
    })),
  movingRuns: [],
  tick: () =>
    set((state) => {
      const runs = state.runs.map((run) =>
        state.movingRuns.includes(run.id) ? exampleMoment(run) : run,
      );
      return runs.some((run, index) => run !== state.runs[index])
        ? { runs }
        : {};
    }),
  jumps: 0,
  jumpTo: (item) => {
    get().select(item);
    set((state) => ({ showResult: true, jumps: state.jumps + 1 }));
  },
  showResult: false,
  resultShown: () => set({ showResult: false }),
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
}));
