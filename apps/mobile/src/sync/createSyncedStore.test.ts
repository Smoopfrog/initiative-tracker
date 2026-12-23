import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, ConnectionError } from "@/api/errors";
import { createSyncedStore } from "./createSyncedStore";

/** A pretend server that keeps a list of words, and can be told to misbehave. */
function setUp() {
  const server = { words: [] as string[] };
  const sent: { id: string; word: string; isRetry: boolean }[] = [];
  let changes = 0;
  const failures: Error[] = [];
  const add = (words: string[], word: string) => (word ? [...words, word] : words);
  const store = createSyncedStore<string[], string>({
    initial: [],
    reducer: add,
    retryMs: 1000,
    createId: () => `change-${++changes}`,
    remote: {
      load: async () => server.words,
      async send({ id, action: word }, _, isRetry) {
        sent.push({ id, word, isRetry });
        await Promise.resolve(); // a real server never answers instantly
        const failure = failures.shift();
        if (failure) throw failure;
        server.words = add(server.words, word);
        return server.words;
      },
    },
  });
  return { server, sent, failures, store };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const settle = () => vi.advanceTimersByTimeAsync(0);

describe("createSyncedStore", () => {
  it("shows changes at once and sends them in order", async () => {
    const { server, store } = setUp();
    store.dispatch("a");
    store.dispatch("b");

    expect(store.getSnapshot().state).toEqual(["a", "b"]);
    expect(server.words).toEqual([]);

    await settle();
    expect(server.words).toEqual(["a", "b"]);
    expect(store.getSnapshot()).toEqual({ state: ["a", "b"], offline: false, problem: null });
  });

  it("doesn't send actions that change nothing", async () => {
    const { sent, store } = setUp();
    store.dispatch("");
    await settle();

    expect(sent).toEqual([]);
  });

  it("keeps changes while offline, then sends them in order, retrying with the same id", async () => {
    const { server, sent, failures, store } = setUp();
    failures.push(new ConnectionError());
    store.dispatch("a");
    await settle();
    expect(store.getSnapshot()).toMatchObject({ state: ["a"], offline: true });

    await vi.advanceTimersByTimeAsync(1000);
    store.dispatch("b");
    await settle();

    expect(server.words).toEqual(["a", "b"]);
    expect(sent).toEqual([
      { id: "change-1", word: "a", isRetry: false },
      { id: "change-1", word: "a", isRetry: true },
      { id: "change-2", word: "b", isRetry: false },
    ]);
    expect(store.getSnapshot().offline).toBe(false);
  });

  it("undoes only the refused change, and takes in what the server has", async () => {
    const { server, failures, store } = setUp();
    failures.push(new ApiError(409, "Changed elsewhere"));
    server.words = ["from another phone"];
    store.dispatch("refused");
    store.dispatch("fine");
    await settle();

    expect(server.words).toEqual(["from another phone", "fine"]);
    expect(store.getSnapshot()).toMatchObject({
      state: ["from another phone", "fine"],
      problem: "Changed elsewhere",
    });
  });

  it("refreshes, but not over a change made in the meantime", async () => {
    const { server, store } = setUp();
    server.words = ["x"];
    await store.refresh();
    expect(store.getSnapshot().state).toEqual(["x"]);

    const refreshing = store.refresh();
    store.dispatch("mine");
    await refreshing;
    await settle();
    expect(store.getSnapshot().state).toEqual(["x", "mine"]);
  });

  it("stops retrying once stopped", async () => {
    const { sent, failures, store } = setUp();
    failures.push(new ConnectionError());
    store.dispatch("a");
    await settle();
    store.stop();
    await vi.advanceTimersByTimeAsync(5000);

    expect(sent).toHaveLength(1);
  });
});
