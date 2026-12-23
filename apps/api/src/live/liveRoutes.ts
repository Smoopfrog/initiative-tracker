import type { WebSocket } from "ws";
import { z } from "zod";
import type { App } from "../app";
import { idParams } from "../schemas";
import { CloseCode, type LiveEncounters } from "./liveEncounters";

const signInMessage = z.object({ type: z.literal("signIn"), token: z.string().min(1).max(200) });

function readToken(data: string): string | null {
  try {
    return signInMessage.parse(JSON.parse(data)).token;
  } catch {
    return null;
  }
}

/**
 * A WebSocket that sends an encounter when it's opened and each time it changes.
 * It only sends: changes still go through POST /encounters/:id/actions.
 *
 * The first message must be { type: "signIn", token }. Browsers can't add
 * headers to a WebSocket, and a token in the address would end up in logs.
 */
export function liveRoutes(app: App, live: LiveEncounters, signInMs: number) {
  app.get(
    "/encounters/:id/live",
    { websocket: true, schema: { params: idParams } },
    (socket: WebSocket, request) => {
      const { id } = request.params;
      const timer = setTimeout(() => socket.close(CloseCode.signInTimeout), signInMs);

      // An unhandled "error" event would crash the process. "close" always follows it.
      socket.on("error", (error) => request.log.info(error));
      socket.on("close", () => clearTimeout(timer));

      // Anything after the first message is ignored.
      socket.once("message", (data) => {
        clearTimeout(timer);
        const token = readToken(data.toString());

        if (!token) {
          socket.close(CloseCode.signedOut);
          return;
        }

        live.connect(socket, id, token).catch((error) => {
          request.log.error(error);
          socket.close(CloseCode.serverError);
        });
      });
    }
  );
}
