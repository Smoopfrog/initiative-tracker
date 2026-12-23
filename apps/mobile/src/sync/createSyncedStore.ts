import { ConnectionError } from "@/api/errors";

export interface Change<Action> {
  /** The same on every try, so the server can tell a retry from a new change. */
  id: string;
  action: Action;
}

export interface Remote<State, Action> {
  load(): Promise<State>;
  /**
   * Sends one change and returns the state after it. `isRetry` means an earlier
   * try got no answer, so the change may already have been made.
   */
  send(change: Change<Action>, confirmed: State, isRetry: boolean): Promise<State>;
}

export interface Snapshot<State> {
  state: State;
  /** True while changes are waiting because the server can't be reached. */
  offline: boolean;
  /** Set when the server refused a change, so it was undone. */
  problem: string | null;
}

interface SyncedStoreOptions<State, Action> {
  initial: State;
  reducer: (state: State, action: Action) => State;
  remote: Remote<State, Action>;
  /** Makes a unique id for each change. */
  createId: () => string;
  retryMs?: number;
}

/**
 * State that lives on the server but reacts instantly. What's shown is always
 * the last state the server confirmed, plus the changes it hasn't answered yet.
 * Those are sent one at a time, in the order they were made.
 */
export function createSyncedStore<State, Action>({
  initial,
  reducer,
  remote,
  createId,
  retryMs = 5_000,
}: SyncedStoreOptions<State, Action>) {
  let confirmed = initial;
  let pending: Change<Action>[] = [];
  let snapshot: Snapshot<State> = { state: initial, offline: false, problem: null };
  /** Puts the newest live update into a state that may be older. */
  let applyLive = (state: State) => state;
  let sending = false;
  let isRetry = false;
  let changeCount = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const listeners = new Set<() => void>();

  /** The confirmed state with the waiting changes on top. */
  const withPending = () =>
    pending.reduce((state, change) => reducer(state, change.action), confirmed);

  function show(changes: Partial<Snapshot<State>>) {
    if (!stopped) {
      snapshot = { ...snapshot, ...changes };
      listeners.forEach((listener) => listener());
    }
  }

  /** Every answer from the server goes through here, in case a live update overtook it. */
  function confirm(state: State) {
    confirmed = applyLive(state);
  }

  async function sendPending() {
    clearTimeout(retryTimer);

    if (sending || stopped) {
      return;
    }

    sending = true;

    while (pending.length > 0 && !stopped) {
      try {
        confirm(await remote.send(pending[0], confirmed, isRetry));
        isRetry = false;
        pending = pending.slice(1);
        show({ state: withPending(), offline: false });
      } catch (error) {
        if (error instanceof ConnectionError) {
          isRetry = true;
          show({ offline: true });

          if (!stopped) {
            retryTimer = setTimeout(sendPending, retryMs);
          }

          break;
        }

        await undoRefused(error);
      }
    }

    sending = false;
  }

  /** Drops only the refused change, and replays the later ones on what the server has now. */
  async function undoRefused(error: unknown) {
    isRetry = false;
    pending = pending.slice(1);

    try {
      confirm(await remote.load());
    } catch {
      // Carry on from the last confirmed state; the next answer will correct it.
      confirm(confirmed);
    }

    show({
      state: withPending(),
      problem: error instanceof Error ? error.message : "A change couldn't be saved",
    });
  }

  return {
    getSnapshot: () => snapshot,

    /** Whether some changes haven't been answered by the server yet. */
    hasPending: () => pending.length > 0,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    dispatch(action: Action) {
      const state = reducer(snapshot.state, action);

      // Reducers return the same object when an action doesn't apply.
      if (state === snapshot.state) {
        return;
      }

      changeCount += 1;
      pending = [...pending, { id: createId(), action }];
      show({ state });
      void sendPending();
    },

    /**
     * Takes in an update the server sent by itself. `apply` puts it into a state,
     * and must return that state unchanged if it's already as new.
     *
     * While a change is being sent, or got no answer, the update may or may not
     * include it. Showing both could count it twice, so the update waits for the answer.
     */
    receive(apply: (state: State) => State) {
      applyLive = apply;

      if (!sending && !isRetry) {
        confirm(confirmed);
        show({ state: withPending() });
      }
    },

    /** Tries waiting changes again now. */
    retry: () => void sendPending(),

    dismissProblem: () => show({ problem: null }),

    /** Picks up changes made on another device. */
    async refresh() {
      if (pending.length > 0) {
        return sendPending();
      }

      const countBefore = changeCount;

      try {
        const latest = await remote.load();

        // If something changed meanwhile, this answer is already out of date.
        if (countBefore === changeCount) {
          confirm(latest);
          show({ state: confirmed });
        }
      } catch {
        // Not urgent: the next change or refresh will notice.
      }
    },

    /** Only needed after stop(). React may stop and start it again in development. */
    start() {
      stopped = false;
      void sendPending();
    },

    stop() {
      stopped = true;
      clearTimeout(retryTimer);
    },
  };
}

export type SyncedStore<State, Action> = ReturnType<typeof createSyncedStore<State, Action>>;
