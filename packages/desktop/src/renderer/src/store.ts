// The one place the screens read data from. Real providers replace what fills
// it, and the screens stay as they are.
import {
  type Account,
  type Answer,
  answerPermission,
  answerQuestion,
  approveTicketMap,
  type BuildChange,
  chooseBuildSettings,
  exampleAccounts,
  exampleModels,
  exampleMoment,
  examplePlanningModel,
  exampleReply,
  exampleRuns,
  isAsking,
  isUnderWay,
  type Model,
  type PermissionRequest,
  type Recording,
  type RecordingName,
  type Run,
  type Step,
  sendRound,
  skipTicket,
  startRun,
  stopRun,
  stopTicket,
  type Ticket,
  ticketOf,
  tryAgain,
  tryAgainWithModel,
} from "@fletcher/core";
import { create } from "zustand";
import { recordings } from "./recordings";
import { type ApprovableStep, stepFacts } from "./steps";

/** The part of a run whose details are open. */
export type Selection =
  { kind: "step"; name: Step["name"] } | { kind: "ticket"; number: number };

/** Its id on the canvas. */
export const selectionId = (selection: Selection) =>
  selection.kind === "step" ? selection.name : String(selection.number);

export const changeNoteKey = (runId: string, step: ApprovableStep) =>
  `${runId}/${step}`;

type AppState = {
  accounts: Account[];
  /** The models that can be chosen for a role. */
  models: Model[];
  /** The model that asks a new run's questions. */
  planningModel: Model;
  runs: Run[];
  recordings: Map<RecordingName, Recording>;
  /** When each replayed session was first looked at, by run and ticket. */
  replayStarts: Record<string, number>;
  startReplay: (key: string) => void;
  /**
   * How far the replay of a session had come when its ticket asked for a
   * permission. It waits there until answered.
   */
  replayHolds: Record<string, number>;
  /** How far the replay of a session had come when it was stopped. */
  replayStops: Record<string, number>;
  stopTicket: (runId: string, number: number) => void;
  stopRun: (runId: string) => void;
  /** What is being written for each ticket's next attempt. */
  attemptNotes: Record<string, string | undefined>;
  setAttemptNote: (runId: string, number: number, note: string) => void;
  tryAgain: (runId: string, number: number) => void;
  tryAgainWithModel: (runId: string, number: number, model: Model) => void;
  skipTicket: (runId: string, number: number) => void;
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
  approve: (runId: string, step: ApprovableStep) => void;
  /** What is being written about each review. Absent while nothing is. */
  changeNotes: Record<string, string | undefined>;
  setChangeNote: (
    runId: string,
    step: ApprovableStep,
    note: string | undefined,
  ) => void;
  sendChangeNote: (runId: string, step: ApprovableStep) => void;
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
  /** Opens it from the first screen, which goes with its button. */
  enterRepository: () => void;
  /** Set when the screen that opened the project is gone with its button. */
  focusCanvas: boolean;
  canvasFocused: () => void;
  selectRun: (id: string) => void;
  toggleSidebar: () => void;
};

/** Names one ticket of one run. */
export const ticketKey = (runId: string, number: number) =>
  `${runId}/${number}`;

/** Names one session on a ticket: one started over is replayed anew. */
export const replayKey = (runId: string, ticket: Ticket) =>
  `${ticketKey(runId, ticket.number)}/${ticket.work?.restarts ?? 0}`;

/** How many milliseconds of the replay of a session under way have passed. */
function replayed(replayStarts: Record<string, number>, key: string) {
  const start = replayStarts[key];
  return start === undefined ? undefined : Date.now() - start;
}

/** As far into its replay as the work on a ticket got. */
const workedFor = (ticket: Ticket) => (ticket.work?.seconds ?? 0) * 1000;

/**
 * Where the replay of a session that asks for a permission waits. One never
 * looked at got as far as the work on its ticket did.
 */
export const heldAt = (
  replayHolds: Record<string, number>,
  key: string,
  ticket: Ticket,
) => replayHolds[key] ?? workedFor(ticket);

/** Holds the replays of the sessions that have just asked for a permission. */
function holdReplays(
  { runs, replayStarts, replayHolds }: AppState,
  next: Run[],
) {
  const holds = { ...replayHolds };
  for (const run of next) {
    const before = runs.find((one) => one.id === run.id)?.tickets ?? [];
    for (const ticket of run.tickets.filter(isAsking)) {
      const was = ticketOf({ tickets: before }, ticket.number);
      if (was && isAsking(was)) continue;
      const key = replayKey(run.id, ticket);
      holds[key] = replayed(replayStarts, key) ?? workedFor(ticket);
    }
  }
  return holds;
}

/** Notes where the replays of the sessions that are ended here stop. */
function stopReplays(
  { runs, replayStarts, replayHolds, replayStops }: AppState,
  runId: string,
  ends: (ticket: Ticket) => boolean,
) {
  const stops = { ...replayStops };
  const tickets = runs.find((run) => run.id === runId)?.tickets ?? [];
  // One that is over, or was stopped before, keeps what it has.
  for (const ticket of tickets.filter(isUnderWay).filter(ends)) {
    const key = replayKey(runId, ticket);
    // Never looked at, it got as far as the work on it did.
    stops[key] = isAsking(ticket)
      ? heldAt(replayHolds, key, ticket)
      : (replayed(replayStarts, key) ?? workedFor(ticket));
  }
  return stops;
}

/**
 * What an action on a ticket leaves behind: the run goes on, and the focus
 * moves to the result.
 */
function acted(state: AppState, runId: string, to: (run: Run) => Run) {
  return {
    runs: updateRun(state.runs, runId, (run) => exampleReply(to(run))),
    movingRuns: withMoving(state.movingRuns, runId),
    showResult: true,
  };
}

const withMoving = (movingRuns: string[], id: string) =>
  movingRuns.includes(id) ? movingRuns : [...movingRuns, id];

const updateRun = (runs: Run[], id: string, to: (run: Run) => Run) =>
  runs.map((run) => (run.id === id ? to(run) : run));

/** What opening a step's details, from anywhere, shows. */
const stepDetails = (name: Step["name"]) => ({
  selection: { kind: "step", name } satisfies Selection,
  detailsExpanded: stepFacts[name].opensExpanded,
});

export const useAppStore = create<AppState>()((set, get) => ({
  accounts: exampleAccounts,
  models: exampleModels,
  planningModel: examplePlanningModel,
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
  replayHolds: {},
  replayStops: {},
  stopTicket: (runId, number) =>
    set((state) => ({
      ...acted(state, runId, (run) => stopTicket(run, number)),
      replayStops: stopReplays(
        state,
        runId,
        (ticket) => ticket.number === number,
      ),
    })),
  stopRun: (runId) =>
    set((state) => ({
      runs: updateRun(state.runs, runId, stopRun),
      replayStops: stopReplays(state, runId, () => true),
      showResult: true,
    })),
  attemptNotes: {},
  setAttemptNote: (runId, number, note) =>
    set((state) => ({
      attemptNotes: {
        ...state.attemptNotes,
        [ticketKey(runId, number)]: note,
      },
    })),
  tryAgain: (runId, number) =>
    set((state) => {
      const key = ticketKey(runId, number);
      const note = state.attemptNotes[key] ?? "";
      return {
        ...acted(state, runId, (run) => tryAgain(run, number, note)),
        attemptNotes: { ...state.attemptNotes, [key]: undefined },
      };
    }),
  tryAgainWithModel: (runId, number, model) =>
    set((state) =>
      acted(state, runId, (run) => tryAgainWithModel(run, number, model)),
    ),
  skipTicket: (runId, number) =>
    set((state) => acted(state, runId, (run) => skipTicket(run, number))),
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
  enterRepository: () => {
    get().openRepository();
    set({ focusCanvas: true });
  },
  focusCanvas: false,
  canvasFocused: () => set({ focusCanvas: false }),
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
        model: state.planningModel,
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
  approve: (runId, step) =>
    set((state) => {
      const { approve, next, startsMoving } = stepFacts[step].approval;
      return {
        runs: updateRun(state.runs, runId, (run) => exampleReply(approve(run))),
        movingRuns: startsMoving
          ? withMoving(state.movingRuns, runId)
          : state.movingRuns,
        showResult: true,
        ...stepDetails(next),
      };
    }),
  changeNotes: {},
  setChangeNote: (runId, step, note) =>
    set((state) => ({
      changeNotes: {
        ...state.changeNotes,
        [changeNoteKey(runId, step)]: note,
      },
    })),
  sendChangeNote: (runId, step) =>
    set((state) => {
      const key = changeNoteKey(runId, step);
      const note = state.changeNotes[key] ?? "";
      return {
        runs: updateRun(state.runs, runId, (run) =>
          exampleReply(stepFacts[step].approval.sendBack(run, note)),
        ),
        changeNotes: { ...state.changeNotes, [key]: undefined },
        showResult: true,
      };
    }),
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
    set((state) => {
      const run = state.runs.find((one) => one.id === runId);
      const ticket = run && ticketOf(run, number);
      // The replay goes on from where it waited.
      let { replayStarts } = state;
      if (ticket && isAsking(ticket)) {
        const key = replayKey(runId, ticket);
        const held = heldAt(state.replayHolds, key, ticket);
        replayStarts = { ...replayStarts, [key]: Date.now() - held };
      }
      return {
        replayStarts,
        runs: updateRun(state.runs, runId, (run) =>
          exampleReply(answerPermission(run, number, chosen)),
        ),
        movingRuns: withMoving(state.movingRuns, runId),
        // The buttons go, so the focus needs somewhere to be.
        showResult: true,
      };
    }),
  movingRuns: [],
  tick: () =>
    set((state) => {
      const runs = state.runs.map((run) =>
        state.movingRuns.includes(run.id) ? exampleMoment(run) : run,
      );
      return runs.some((run, index) => run !== state.runs[index])
        ? { runs, replayHolds: holdReplays(state, runs) }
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
