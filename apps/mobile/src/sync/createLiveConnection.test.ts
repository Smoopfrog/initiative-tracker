import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLiveConnection, type Socket } from "./createLiveConnection";

function setUp() {
  const sockets: (Socket & { sent: string[]; closed: boolean })[] = [];
  const events: string[] = [];
  const connection = createLiveConnection<string>({
    token: "t",
    random: () => 1, // always the longest wait
    createSocket: () => {
      const socket = {
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        sent: [] as string[],
        closed: false,
        send: (data: string) => void socket.sent.push(data),
        close: () => void (socket.closed = true),
      };
      sockets.push(socket);
      return socket;
    },
    onUpdate: (update) => events.push(update),
    onConnectedChange: (connected) => events.push(connected ? "connected" : "lost"),
    onSignedOut: () => events.push("signed out"),
    onNoAccess: () => events.push("no access"),
  });
  const latest = () => sockets[sockets.length - 1];
  const say = (message: object) => latest().onmessage?.({ data: JSON.stringify(message) });

  return {
    connection,
    sockets,
    events,
    latest,
    update: (encounter: string) => say({ type: "encounter", encounter }),
    ping: () => say({ type: "ping" }),
    close: (code: number) => latest().onclose?.({ code }),
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("createLiveConnection", () => {
  it("signs in once open, then passes updates on", () => {
    const { connection, latest, update, events } = setUp();
    connection.start();
    latest().onopen?.();
    update("a");
    update("b");

    expect(latest().sent).toEqual(['{"type":"signIn","token":"t"}']);
    expect(events).toEqual(["connected", "a", "b"]);
  });

  it("reconnects, waiting longer each time, and starts over once it works", () => {
    const { connection, sockets, update, close } = setUp();
    connection.start();

    for (const wait of [1000, 2000, 4000, 8000, 15000, 15000]) {
      const before = sockets.length;
      close(1006);
      vi.advanceTimersByTime(wait - 1);
      expect(sockets).toHaveLength(before);
      vi.advanceTimersByTime(1);
      expect(sockets).toHaveLength(before + 1);
    }

    update("a");
    const before = sockets.length;
    close(1006);
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(before + 1);
  });

  it("notices a connection that went silent, but not one that still pings", () => {
    const { connection, sockets, update, ping, events } = setUp();
    connection.start();
    update("a");

    for (let i = 0; i < 5; i += 1) {
      vi.advanceTimersByTime(25_000);
      ping();
    }

    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(61_000);
    expect(sockets).toHaveLength(2);
    expect(sockets[0].closed).toBe(true);
    expect(events).toEqual(["connected", "a", "lost"]);
  });

  it("gives up on a connection that never gets its first update, even if it pings", () => {
    const { connection, sockets, ping } = setUp();
    connection.start();
    vi.advanceTimersByTime(9_000);
    ping();
    vi.advanceTimersByTime(2_000);

    expect(sockets).toHaveLength(2);
  });

  it.each([
    [4401, "signed out"],
    [4404, "no access"],
  ])("stops for good on %i", (code, event) => {
    const { connection, sockets, update, close, events } = setUp();
    connection.start();
    update("a");
    close(code);
    vi.advanceTimersByTime(120_000);

    expect(sockets).toHaveLength(1);
    expect(events).toEqual(["connected", "a", "lost", event]);
  });

  it("stays quiet after being stopped, and can start again", () => {
    const { connection, sockets, close, latest } = setUp();
    connection.start();
    connection.start();
    expect(sockets).toHaveLength(1);

    close(1006); // waiting to retry
    connection.stop();
    vi.advanceTimersByTime(120_000);
    expect(sockets).toHaveLength(1);

    connection.start();
    expect(sockets).toHaveLength(2);
    connection.stop();
    expect(latest().closed).toBe(true);
  });
});
