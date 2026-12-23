/** The parts of a WebSocket this uses, so tests can pass a pretend one. */
export interface Socket {
  onopen: (() => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: (() => void) | null;
  send(data: string): void;
  close(): void;
}

/** The API's reasons for closing for good. Any other means "try again". */
const SIGNED_OUT = 4401;
const NO_ACCESS = 4404;

/** The server says something at least every 25 seconds, so this is two missed pings. */
const SILENCE_MS = 60_000;
/** How long to wait for the first update after connecting. */
const CONNECT_MS = 10_000;
const FIRST_RETRY_MS = 1_000;
const MAX_RETRY_MS = 15_000;

interface LiveConnectionOptions<Update> {
  createSocket: () => Socket;
  token: string;
  onUpdate: (update: Update) => void;
  /** Called when updates start or stop arriving. */
  onConnectedChange: (connected: boolean) => void;
  onSignedOut: () => void;
  onNoAccess: () => void;
  /** Between 0 and 1. */
  random?: () => number;
}

/** Listens for live updates, and reconnects whenever the connection is lost. */
export function createLiveConnection<Update>({
  createSocket,
  token,
  onUpdate,
  onConnectedChange,
  onSignedOut,
  onNoAccess,
  random = Math.random,
}: LiveConnectionOptions<Update>) {
  let socket: Socket | null = null;
  let running = false;
  let connected = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function setConnected(value: boolean) {
    if (connected !== value) {
      connected = value;
      onConnectedChange(value);
    }
  }

  /** Lets go of the socket at once. A dead one can take minutes to notice it's closed. */
  function drop() {
    clearTimeout(timer);

    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      socket.close();
      socket = null;
    }
  }

  function expectMessageWithin(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(reconnectLater, ms);
  }

  function reconnectLater() {
    drop();
    setConnected(false);
    const wait = Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** failures);
    failures += 1;
    // Partly random, so a restarted server doesn't get every phone back at once.
    timer = setTimeout(connect, wait * (0.5 + random() / 2));
  }

  function connect() {
    drop();
    const current = createSocket();
    socket = current;
    expectMessageWithin(CONNECT_MS);
    current.onopen = () => current.send(JSON.stringify({ type: "signIn", token }));
    current.onmessage = ({ data }) => {
      const message = JSON.parse(data) as { type: string; encounter: Update };

      // A ping before the first update doesn't mean we're signed in.
      if (message.type === "encounter") {
        failures = 0;
        setConnected(true);
        onUpdate(message.encounter);
      }

      if (connected) {
        expectMessageWithin(SILENCE_MS);
      }
    };
    current.onclose = ({ code }) => {
      if (code !== SIGNED_OUT && code !== NO_ACCESS) {
        reconnectLater();
        return;
      }

      stop();

      if (code === SIGNED_OUT) {
        onSignedOut();
      } else {
        onNoAccess();
      }
    };
    // "close" always follows, and does the work.
    current.onerror = () => {};
  }

  function stop() {
    running = false;
    drop();
    setConnected(false);
  }

  return {
    /** Does nothing if it's already running. */
    start() {
      if (!running) {
        running = true;
        failures = 0;
        connect();
      }
    },
    stop,
  };
}
