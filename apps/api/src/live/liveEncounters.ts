import type { FastifyBaseLogger } from "fastify";
import type { WebSocket } from "ws";
import { findUserByToken } from "../auth/authRepository";
import { withTransaction, type Pool } from "../db";
import { findEveryAccess } from "../encounters/access";
import { readEncounter } from "../encounters/encounterRepository";
import { toResponse, type EncounterResponse } from "../encounters/encounterResponse";

export type LiveMessage =
  | { type: "encounter"; encounter: EncounterResponse }
  /** Sent now and then, so a client that hears nothing knows it lost the connection. */
  | { type: "ping" };

/** Why the server closed a connection. 4000 and up are for apps to define. */
export const CloseCode = {
  /** Reconnecting may help. */
  serverError: 1011,
  signedOut: 4401,
  /** No sign-in message came in time, maybe because of a bad connection. */
  signInTimeout: 4408,
  /** The encounter is gone, or this user was removed from it. */
  noAccess: 4404,
} as const;

interface Connection {
  socket: WebSocket;
  token: string;
  /** Null until the token has been checked. */
  userId: string | null;
  lastSent: string | null;
  /** Whether it has answered since the last ping. */
  isAlive: boolean;
}

/**
 * Keeps track of who has which encounter open, and sends it to them when it
 * changes. Connections are only known to this process: running several copies of
 * the API would need something like Postgres LISTEN/NOTIFY to pass changes on.
 */
export function createLiveEncounters(pool: Pool, log: FastifyBaseLogger, heartbeatMs: number) {
  const connectionsById = new Map<string, Set<Connection>>();
  /** Encounters being sent right now, and whether they changed again meanwhile. */
  const sending = new Map<string, { again: boolean }>();

  const allConnections = () => [...connectionsById.values()].flatMap((set) => [...set]);

  /**
   * Sends an encounter to everyone who has it open. Call it after a change is
   * committed. One send runs at a time per encounter, so an older state never
   * arrives after a newer one, and a burst of changes becomes a single send.
   */
  async function refresh(encounterId: string) {
    const running = sending.get(encounterId);

    if (running) {
      running.again = true;
      return;
    }

    const status = { again: true };
    sending.set(encounterId, status);

    while (status.again) {
      status.again = false;
      // Taken before loading: someone who connects later may have been given
      // access later too, so this load can't speak for them.
      const connections = [...(connectionsById.get(encounterId) ?? [])];

      try {
        await sendTo(connections, encounterId);
      } catch (error) {
        log.error(error);
        // They'd be out of date without knowing it. Reconnecting gets the latest.
        connections.forEach(({ socket }) => socket.close(CloseCode.serverError));
      }
    }

    sending.delete(encounterId);
  }

  /** Doesn't make the caller wait, so it handles its own errors. */
  function refreshWhere(condition: string, value: string) {
    pool
      .query<{ id: string }>(
        `SELECT e.id FROM encounters e JOIN campaigns p ON p.id = e.campaign_id
         WHERE ${condition} AND e.id = ANY ($2::uuid[])`,
        [value, [...connectionsById.keys()]]
      )
      .then(({ rows }) => rows.forEach((row) => void refresh(row.id)))
      .catch((error) => log.error(error));
  }

  async function sendTo(connections: Connection[], encounterId: string) {
    if (connections.length === 0) {
      return;
    }

    const { encounter, accessByUser } = await withTransaction(pool, async (client) => ({
      encounter: await readEncounter(client, encounterId, "SHARE"),
      accessByUser: await findEveryAccess(client, encounterId),
    }));

    for (const connection of connections) {
      if (connection.userId === null) {
        continue;
      }

      const access = accessByUser.get(connection.userId);

      if (!encounter || !access) {
        connection.socket.close(CloseCode.noAccess);
        continue;
      }

      const message = JSON.stringify({
        type: "encounter",
        encounter: toResponse(encounter, access),
      } satisfies LiveMessage);

      if (message !== connection.lastSent) {
        connection.lastSent = message;
        // Does nothing if the socket has closed.
        connection.socket.send(message, () => {});
      }
    }
  }

  function remove(encounterId: string, connection: Connection) {
    const connections = connectionsById.get(encounterId);
    connections?.delete(connection);

    if (connections?.size === 0) {
      connectionsById.delete(encounterId);
    }
  }

  const heartbeat = setInterval(() => {
    for (const connection of allConnections()) {
      if (!connection.isAlive) {
        // A phone that lost its signal never says goodbye.
        connection.socket.terminate();
        continue;
      }

      connection.isAlive = false;
      connection.socket.ping();
      // Web pages can't see the ping above, so they get one they can.
      connection.socket.send(JSON.stringify({ type: "ping" } satisfies LiveMessage), () => {});
    }
  }, heartbeatMs);

  return {
    refresh,

    /** Starts sending an encounter to a socket, if the token and its user allow it. */
    async connect(socket: WebSocket, encounterId: string, token: string) {
      const connection: Connection = {
        socket,
        token,
        userId: null,
        lastSent: null,
        isAlive: true,
      };
      const connections = connectionsById.get(encounterId) ?? new Set();
      // Added before checking the token, so signing out meanwhile still closes it.
      connectionsById.set(encounterId, connections.add(connection));
      socket.on("close", () => remove(encounterId, connection));
      socket.on("pong", () => {
        connection.isAlive = true;
      });

      const user = await findUserByToken(pool, token);

      if (!user) {
        socket.close(CloseCode.signedOut);
        return;
      }

      connection.userId = user.id;
      await refresh(encounterId);
    },

    /** Refreshes a campaign's open encounters, after its players or live encounter change. */
    refreshCampaign: (campaignId: string) => refreshWhere("p.id = $1", campaignId),

    /** Refreshes every open encounter of someone's campaigns, as the DM or a player. */
    refreshAllOf: (userId: string) =>
      refreshWhere(
        `(p.owner_id = $1 OR EXISTS (
           SELECT 1 FROM campaign_members m WHERE m.campaign_id = p.id AND m.user_id = $1
         ))`,
        userId
      ),

    /** Closes the connections of a device that signed out. */
    signOut(token: string) {
      allConnections()
        .filter((connection) => connection.token === token)
        .forEach(({ socket }) => socket.close(CloseCode.signedOut));
    },

    stop: () => clearInterval(heartbeat),
  };
}

export type LiveEncounters = ReturnType<typeof createLiveEncounters>;
