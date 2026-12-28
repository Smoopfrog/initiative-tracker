import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { EncounterAction } from "@initiative/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import WebSocket, { type ClientOptions } from "ws";
import { buildApp } from "../app";
import { findEveryAccess } from "../encounters/access";
import type { EncounterResponse } from "../encounters/encounterResponse";
import { createTestPool, emptyTables } from "../test/testDatabase";
import { signUpTestUser, type TestUser } from "../test/testUser";
import { CloseCode, type LiveMessage } from "./liveEncounters";

// The real thing, except that a test can make it fail.
vi.mock(import("../encounters/access"), async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, findEveryAccess: vi.fn(original.findEveryAccess) };
});

const HEARTBEAT_MS = 100;
const pool = createTestPool();
const app = buildApp({ pool, heartbeatMs: HEARTBEAT_MS, liveSignInMs: 200 });
const id = randomUUID();
const campaignId = randomUUID();
const pipId = randomUUID();
const sockets: WebSocket[] = [];
let port: number;
let dm: TestUser;
let player: TestUser;

/** Opens a socket and records what arrives. */
function open(options?: ClientOptions, encounterId = id) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/encounters/${encounterId}/live`, options);
  const received: EncounterResponse[] = [];
  let pings = 0;
  sockets.push(socket);
  socket.on("error", () => {}); // "close" follows, which is what the tests look at
  socket.on("message", (data) => {
    const message = JSON.parse(data.toString()) as LiveMessage;
    if (message.type === "encounter") received.push(message.encounter);
    else pings += 1;
  });

  return {
    socket,
    received,
    pings: () => pings,
    latest: () => received.at(-1),
    send: (message: string) => socket.on("open", () => socket.send(message)),
    closed: new Promise<number>((resolve) => socket.on("close", resolve)),
  };
}

function watch(token: string, options?: ClientOptions, encounterId = id) {
  const client = open(options, encounterId);
  client.send(JSON.stringify({ type: "signIn", token }));
  return client;
}

/** Watches, and waits for the first state. */
async function watching(user: TestUser) {
  const client = watch(user.token);
  await vi.waitFor(() => expect(client.received).toHaveLength(1));
  return client;
}

const act = (user: TestUser, action: EncounterAction) =>
  user.inject({
    method: "POST",
    url: `/encounters/${id}/actions`,
    body: { actionId: randomUUID(), action },
  });
const damage = (target: string, amount = 1): EncounterAction => ({
  type: "applyDamage",
  id: target,
  amount,
});
const pick = (characterId: string | null) =>
  player.inject({
    method: "PUT",
    url: `/campaigns/${campaignId}/my-character`,
    body: { characterId },
  });
const hpOf = (encounter: EncounterResponse | undefined, target: string) => {
  const combatant = encounter?.state.combatants.find((c) => c.id === target);
  return combatant && "hp" in combatant ? combatant.hp : undefined;
};

beforeAll(async () => {
  await app.listen({ host: "127.0.0.1", port: 0 });
  port = (app.server.address() as AddressInfo).port;
});

beforeEach(async () => {
  await emptyTables(pool);
  dm = await signUpTestUser(app, "dungeon-master");
  player = await signUpTestUser(app, "player");
  await dm.inject({ method: "POST", url: "/campaigns", body: { id: campaignId, name: "Strahd" } });
  await dm.inject({ method: "POST", url: "/encounters", body: { id, campaignId, name: "Ambush" } });
  await dm.inject({ method: "POST", url: `/encounters/${id}/go-live` });
  await dm.inject({
    method: "POST",
    url: "/characters",
    body: { id: pipId, name: "Pip", ac: 15, maxHp: 27 },
  });
  await act(dm, {
    type: "addCombatant",
    combatant: { id: "pip", characterId: pipId, name: "Pip", kind: "pc", maxHp: 27 },
  });
  await act(dm, { type: "addCombatant", combatant: { id: "ogre", name: "Ogre", maxHp: 59 } });
  const code = (await dm.inject({ method: "POST", url: `/campaigns/${campaignId}/join-code` })).json();
  await player.inject({ method: "POST", url: "/join", body: { code: code.joinCode } });
});

afterEach(() => sockets.splice(0).forEach((socket) => socket.terminate()));

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("live updates", () => {
  it("sends the encounter on opening, then after each change, to everyone", async () => {
    const [dmLive, playerLive] = [await watching(dm), await watching(player)];
    expect(dmLive.latest()).toEqual((await dm.inject(`/encounters/${id}`)).json());

    await act(dm, damage("pip", 7));

    await vi.waitFor(() => {
      expect(hpOf(dmLive.latest(), "pip")).toBe(20);
      expect(hpOf(playerLive.latest(), "pip")).toBe(20);
    });
  });

  it("never sends a monster's numbers to a player", async () => {
    const live = await watching(player);
    await act(dm, damage("ogre", 40));
    await vi.waitFor(() => expect(live.received).toHaveLength(2));

    expect(live.latest()?.state.combatants).toContainEqual({
      hidden: true,
      id: "ogre",
      name: "Ogre",
      kind: "npc",
      initiative: 0,
      hpStatus: "bloodied",
      conditions: [],
    });
  });

  it("ends on the final state after a burst", async () => {
    const live = await watching(dm);
    await Promise.all(Array.from({ length: 30 }, () => act(dm, damage("ogre"))));
    await vi.waitFor(() => expect(hpOf(live.latest(), "ogre")).toBe(29));
  });

  it("merges changes made during a send into one more, which has the latest", async () => {
    const live = await watching(player);
    const load = vi.mocked(findEveryAccess);
    const { findEveryAccess: realLoad } =
      await vi.importActual<typeof import("../encounters/access")>("../encounters/access");
    let finishFirstLoad = () => {};
    const held = new Promise<void>((resolve) => {
      finishFirstLoad = resolve;
    });
    load.mockClear();
    // Reads the data, then is slow to hand it over, so it is out of date by then.
    load.mockImplementationOnce(async (...args) => {
      const access = await realLoad(...args);
      await held;
      return access;
    });

    await pick(null);
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    await pick(pipId);
    await pick(null);
    await pick(pipId);
    // Long enough for more loads to start, if they were going to.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(load).toHaveBeenCalledTimes(1);
    finishFirstLoad();

    await vi.waitFor(() => expect(live.latest()).toMatchObject({ characterId: pipId }));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("sends nothing when nothing changed, or when a change is refused", async () => {
    const live = await watching(dm);
    await act(dm, { type: "nextTurn" }); // combat hasn't started
    await act(player, damage("ogre")); // not theirs
    await act(dm, damage("ogre"));
    await vi.waitFor(() => expect(hpOf(live.latest(), "ogre")).toBe(58));

    expect(live.received).toHaveLength(2);
  });

  it("tells a player when their character changes, or is deleted", async () => {
    const live = await watching(player);
    await pick(pipId);
    await vi.waitFor(() => expect(live.latest()).toMatchObject({ characterId: pipId }));

    await dm.inject({ method: "DELETE", url: `/characters/${pipId}` });
    await vi.waitFor(() => expect(live.latest()).toMatchObject({ characterId: null }));
  });
});

it("sends a new name", async () => {
  const live = await watching(player);
  await dm.inject({ method: "PATCH", url: `/encounters/${id}`, body: { name: "Goblin ambush" } });
  await vi.waitFor(() => expect(live.latest()).toMatchObject({ name: "Goblin ambush" }));
});

describe("who may connect", () => {
  it("closes on a wrong token, a message that isn't a sign-in, or a huge one", async () => {
    const wrong = watch("not-a-token");
    const nonsense = open();
    nonsense.send("hello");
    const huge = open();
    huge.send("x".repeat(5000));

    expect(await wrong.closed).toBe(CloseCode.signedOut);
    expect(await nonsense.closed).toBe(CloseCode.signedOut);
    expect(await huge.closed).toBe(1009); // the standard code for "too big"
  });

  it("closes if nobody signs in", async () => {
    expect(await open().closed).toBe(CloseCode.signInTimeout);
  });

  it("closes for strangers and unknown encounters, without sending anything", async () => {
    const stranger = await signUpTestUser(app, "stranger");
    const uninvited = watch(stranger.token);
    const unknown = watch(dm.token, undefined, randomUUID());

    expect(await uninvited.closed).toBe(CloseCode.noAccess);
    expect(await unknown.closed).toBe(CloseCode.noAccess);
    expect([...uninvited.received, ...unknown.received]).toEqual([]);
  });
});

describe("losing access", () => {
  it("closes when the DM removes the player, but not for others", async () => {
    const [dmLive, playerLive] = [await watching(dm), await watching(player)];
    const { user } = (await player.inject("/auth/me")).json();
    await dm.inject({ method: "DELETE", url: `/campaigns/${campaignId}/members/${user.id}` });

    expect(await playerLive.closed).toBe(CloseCode.noAccess);
    await act(dm, damage("ogre"));
    await vi.waitFor(() => expect(hpOf(dmLive.latest(), "ogre")).toBe(58));
    expect(playerLive.received).toHaveLength(1);
  });

  it("closes for everyone when the campaign is deleted", async () => {
    const [dmLive, playerLive] = [await watching(dm), await watching(player)];
    await dm.inject({ method: "DELETE", url: `/campaigns/${campaignId}` });

    expect(await dmLive.closed).toBe(CloseCode.noAccess);
    expect(await playerLive.closed).toBe(CloseCode.noAccess);
  });

  it("closes only the device that signed out", async () => {
    const [dmLive, playerLive] = [await watching(dm), await watching(player)];
    await player.inject({ method: "POST", url: "/auth/sign-out" });

    expect(await playerLive.closed).toBe(CloseCode.signedOut);
    expect(dmLive.socket.readyState).toBe(WebSocket.OPEN);
  });

  it("closes for players, but not the DM, when another encounter goes live, then for the DM when it's deleted", async () => {
    const [dmLive, playerLive] = [await watching(dm), await watching(player)];
    const other = randomUUID();
    await dm.inject({ method: "POST", url: "/encounters", body: { id: other, campaignId, name: "B" } });
    await dm.inject({ method: "POST", url: `/encounters/${other}/go-live` });

    expect(await playerLive.closed).toBe(CloseCode.noAccess);
    await vi.waitFor(() => expect(dmLive.latest()).toMatchObject({ isLive: false }));

    await dm.inject({ method: "DELETE", url: `/encounters/${id}` });
    expect(await dmLive.closed).toBe(CloseCode.noAccess);
  });
});

describe("heartbeat", () => {
  it("drops a connection that stops answering, and keeps one that does", async () => {
    const alive = await watching(dm);
    const dead = watch(player.token, { autoPong: false });

    expect(await dead.closed).toBe(1006); // cut off, not closed politely
    await vi.waitFor(() => expect(alive.pings()).toBeGreaterThan(2));
    expect(alive.socket.readyState).toBe(WebSocket.OPEN);
  });
});

it("asks clients to reconnect if the encounter can't be loaded", async () => {
  const live = await watching(dm);
  vi.mocked(findEveryAccess).mockRejectedValueOnce(new Error("Database is down"));
  await act(dm, damage("ogre"));

  expect(await live.closed).toBe(CloseCode.serverError);
  expect(hpOf((await watching(dm)).latest(), "ogre")).toBe(58);
});
