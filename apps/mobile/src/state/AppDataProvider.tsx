import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ActivityIndicator, AppState } from "react-native";
import { randomUUID } from "expo-crypto";
import { router, useFocusEffect } from "expo-router";
import { isPlayedBy, type Combatant, type EncounterAction, type RosterAction } from "@initiative/shared";
import { ApiError } from "@/api/errors";
import { API_URL } from "@/api/apiUrl";
import { request as send } from "@/api/request";
import { useAuth } from "@/auth/AuthProvider";
import type { Session } from "@/auth/session";
import { Button } from "@/components/Button";
import { CenteredMessage } from "@/components/CenteredMessage";
import { colors } from "@/constants/theme";
import { archiveDeviceData, loadDeviceData, type DeviceData } from "@/storage/deviceData";
import { loadLastEncounter, saveLastEncounter } from "@/storage/lastEncounter";
import { createLiveConnection, type Socket } from "@/sync/createLiveConnection";
import { createSyncedStore, type SyncedStore } from "@/sync/createSyncedStore";
import {
  appReducer,
  encounterChange,
  withEncounter,
  type ApiEncounter,
  type AppAction,
  type AppData,
} from "./appData";
import {
  createAppRemote,
  importDeviceData,
  isEmpty,
  loadAppData,
  loadLiveEncounter,
  type ApiRequest,
} from "./appRemote";

type AppStore = SyncedStore<AppData, AppAction>;

const StoreContext = createContext<AppStore | null>(null);
interface EncounterSwitcher {
  encounterId: string;
  /** The campaign that encounter is in, which has the players and the join code. */
  campaignId: string;
  request: ApiRequest;
  /** Opens another encounter. Throws if it can't. */
  openEncounter: (id: string) => Promise<void>;
  /** Shows an encounter to its campaign's players. Throws if it can't. */
  goLive: (id: string) => Promise<void>;
  /** Leaves a campaign the user joined. Throws if it can't. */
  leaveCampaign: (id: string) => Promise<void>;
  /** Deletes one of the user's own campaigns. Throws if it can't. */
  deleteCampaign: (id: string) => Promise<void>;
}

const SwitcherContext = createContext<EncounterSwitcher | null>(null);
/** False once live updates have been missing for a while. */
const LiveContext = createContext(true);

/** Short drops are normal on a phone, so they aren't worth a warning. */
const NOT_LIVE_AFTER_MS = 5_000;

type Phase =
  | { name: "loading" }
  | { name: "failed"; message: string }
  /** The DM removed this user from the campaign. */
  | { name: "noAccess" }
  /** An empty account on a device with data from before accounts existed. */
  | { name: "offerImport"; deviceData: DeviceData; data: AppData; error?: string }
  /** `openId` is new each time an encounter is opened, even if it's the same one again. */
  | { name: "ready"; data: AppData; openId: string };

const ready = (data: AppData): Phase => ({ name: "ready", data, openId: randomUUID() });

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

/**
 * The encounter that was open last. If it's gone or hidden now, the one that
 * campaign's players see instead.
 */
async function loadLastOpened(request: ApiRequest, userId: string): Promise<AppData> {
  const last = await loadLastEncounter(userId).catch(() => null);

  try {
    return await loadAppData(request, last?.encounterId ?? undefined);
  } catch (error) {
    if (last?.encounterId && error instanceof ApiError && error.status === 404) {
      const live = last.campaignId && (await loadLiveEncounter(request, last.campaignId));
      return live || loadAppData(request);
    }

    throw error;
  }
}

async function loadPhase(request: ApiRequest, userId: string): Promise<Phase> {
  try {
    const data = await loadLastOpened(request, userId);
    const deviceData = isEmpty(data) ? await loadDeviceData() : null;
    return deviceData ? { name: "offerImport", deviceData, data } : ready(data);
  } catch (error) {
    return { name: "failed", message: messageOf(error) };
  }
}

/** Loads the signed-in user's library and encounter, then keeps them in step with the API. */
export function AppDataProvider({ session, children }: { session: Session; children: ReactNode }) {
  const { dropSession, signOut } = useAuth();
  const userId = session.user.id;
  const [phase, setPhase] = useState<Phase>({ name: "loading" });

  const request = useCallback<ApiRequest>(
    async (path, options) => {
      try {
        return await send(path, { ...options, token: session.token });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          dropSession();
        }

        throw error;
      }
    },
    [session.token, dropSession]
  );

  useEffect(() => {
    let cancelled = false;

    loadPhase(request, userId).then((loaded) => {
      if (!cancelled) {
        setPhase(loaded);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [request, userId]);

  const openEncounterId = phase.name === "ready" ? phase.data.encounterId : null;
  const openCampaignId = phase.name === "ready" ? phase.data.campaignId : null;

  useEffect(() => {
    if (openEncounterId && openCampaignId) {
      saveLastEncounter(userId, openEncounterId, openCampaignId).catch((error: unknown) =>
        console.warn("Couldn't remember which encounter was open.", error)
      );
    }
  }, [userId, openEncounterId, openCampaignId]);

  const reload = async () => {
    setPhase({ name: "loading" });
    setPhase(await loadPhase(request, userId));
  };

  switch (phase.name) {
    case "loading":
      return (
        <CenteredMessage>
          <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading" />
        </CenteredMessage>
      );

    case "failed":
      return (
        <CenteredMessage
          title={phase.message}
          text="Check that the API is running (npm run api) and that this device is on the same Wi-Fi."
        >
          <Button label="Try again" onPress={reload} />
          <Button label="Sign out" variant="text" onPress={signOut} />
        </CenteredMessage>
      );

    case "noAccess":
      return (
        <CenteredMessage
          title="You're no longer in that campaign"
          text="The DM removed you from it. To join again, ask for the current code."
        >
          <Button label="Continue" onPress={reload} />
        </CenteredMessage>
      );

    case "offerImport": {
      const { deviceData, data } = phase;
      const importIt = async () => {
        setPhase({ name: "loading" });

        try {
          await importDeviceData(request, deviceData.characters, deviceData.encounter);
          await archiveDeviceData();
          setPhase(await loadPhase(request, userId));
        } catch (error) {
          setPhase({ name: "offerImport", deviceData, data, error: messageOf(error) });
        }
      };

      return (
        <CenteredMessage
          title="Bring your saved data?"
          text={`This device has ${count(deviceData.characters.length, "party member")} and ${count(deviceData.encounter.combatants.length, "combatant")} saved from before you had an account.`}
          error={phase.error}
        >
          <Button label={`Add to ${session.user.username}'s account`} onPress={importIt} />
          <Button
            label="Not now"
            variant="text"
            onPress={() => setPhase(ready(data))}
          />
        </CenteredMessage>
      );
    }

    case "ready":
      return (
        <ReadyProvider
          // Each encounter gets its own store and connection.
          key={phase.openId}
          initial={phase.data}
          request={request}
          userId={userId}
          token={session.token}
          onSignedOut={dropSession}
          onNoAccess={() => setPhase({ name: "noAccess" })}
          onFailed={(message) => setPhase({ name: "failed", message })}
          onOpened={(data) => setPhase(ready(data))}
        >
          {children}
        </ReadyProvider>
      );
  }
}

/** The characters in the DM's fight that aren't in their library. */
const unknownCharacters = (data: AppData): string[] =>
  data.role === "dm"
    ? data.encounter.combatants.flatMap(({ characterId }) =>
        characterId && !data.roster.characters.some((c) => c.id === characterId)
          ? [characterId]
          : []
      )
    : [];

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

interface ReadyProviderProps {
  initial: AppData;
  request: ApiRequest;
  userId: string;
  token: string;
  onSignedOut: () => void;
  /** The DM removed this user from the campaign. */
  onNoAccess: () => void;
  onFailed: (message: string) => void;
  onOpened: (data: AppData) => void;
  children: ReactNode;
}

function ReadyProvider({
  initial,
  request,
  userId,
  token,
  onSignedOut,
  onNoAccess,
  onFailed,
  onOpened,
  children,
}: ReadyProviderProps) {
  const { encounterId, campaignId } = initial;
  const [isLive, setIsLive] = useState(true);
  const signedOut = useEffectEvent(onSignedOut);
  /** Losing access is expected while leaving, so it isn't news then. */
  const isLeaving = useRef(false);
  /** False once something else is open, so a slow answer can't replace it. */
  const isOpen = useRef(true);
  /** Usually because the DM showed players another encounter, so go there too. */
  const followDm = useEffectEvent(async () => {
    const isStillHere = () => isOpen.current && !isLeaving.current;

    if (!isStillHere()) {
      return;
    }

    try {
      const data = await loadLiveEncounter(request, campaignId);

      if (!isStillHere()) {
        return;
      }

      if (data) {
        onOpened(data);
        // Screens like a combatant's belong to the encounter that closed.
        router.dismissTo("/");
      } else {
        onNoAccess();
      }
    } catch (error) {
      if (isStillHere()) {
        onFailed(messageOf(error));
      }
    }
  });
  const [store] = useState(() =>
    createSyncedStore({
      initial,
      reducer: appReducer,
      remote: createAppRemote(request, encounterId),
      createId: randomUUID,
    })
  );

  useEffect(() => {
    const lookedUp = new Set<string>();
    let notLiveTimer: ReturnType<typeof setTimeout>;
    const warnLater = () => {
      clearTimeout(notLiveTimer);
      notLiveTimer = setTimeout(() => setIsLive(false), NOT_LIVE_AFTER_MS);
    };
    const live = createLiveConnection<ApiEncounter>({
      token,
      // React Native and browsers have the same WebSocket, but their types differ.
      createSocket: () =>
        new WebSocket(
          `${API_URL.replace(/^http/, "ws")}/encounters/${encounterId}/live`
        ) as unknown as Socket,
      onUpdate(encounter) {
        store.receive(withEncounter(encounter));

        // A player brought a character. The library isn't live, so get it again. Once
        // each: one whose player has left the campaign never turns up.
        const unknown = unknownCharacters(store.getSnapshot().state);

        if (unknown.some((id) => !lookedUp.has(id))) {
          unknown.forEach((id) => lookedUp.add(id));
          void store.refresh();
        }
      },
      onConnectedChange(connected) {
        if (connected) {
          clearTimeout(notLiveTimer);
          setIsLive(true);
          // The server is back, so don't wait for the next try.
          store.retry();
        } else {
          warnLater();
        }
      },
      onSignedOut: () => signedOut(),
      onNoAccess: () => void followDm(),
    });

    isOpen.current = true;
    store.start();
    warnLater();
    live.start();

    // Phones cut connections of apps in the background, so close it properly
    // and open a new one on return. The library isn't live, so refresh that too.
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "background") {
        live.stop();
        clearTimeout(notLiveTimer);
      } else if (status === "active") {
        live.start();
        void store.refresh();
      }
    });

    return () => {
      isOpen.current = false;
      subscription.remove();
      live.stop();
      clearTimeout(notLiveTimer);
      store.stop();
    };
  }, [store, token, encounterId]);

  const openEncounter = async (id: string) => {
    // Opening another encounter drops this one's store, and any changes still in it.
    const checkAllSaved = () => {
      if (store.hasPending()) {
        throw new Error("Your last changes are still being saved. Try again in a moment");
      }
    };

    checkAllSaved();
    const data = await loadAppData(request, id);
    checkAllSaved();
    onOpened(data);
  };

  const goLive = (id: string) => request<void>(`/encounters/${id}/go-live`, { method: "POST" });

  /** Sends the request that gives up a campaign, then moves off it if it's open. */
  const giveUpCampaign = async (id: string, path: string) => {
    isLeaving.current = id === campaignId;

    try {
      await request(path, { method: "DELETE" });
    } catch (error) {
      isLeaving.current = false;
      throw error;
    }

    if (isLeaving.current) {
      // Nothing here can be saved anymore, so don't wait for it.
      await loadAppData(request).then(onOpened, (error) => onFailed(messageOf(error)));
    }
  };

  const leaveCampaign = (id: string) =>
    giveUpCampaign(id, `/campaigns/${id}/members/${userId}`);
  const deleteCampaign = (id: string) => giveUpCampaign(id, `/campaigns/${id}`);

  return (
    <StoreContext value={store}>
      <SwitcherContext 
        value={{
          encounterId,
          campaignId,
          request,
          openEncounter,
          goLive,
          leaveCampaign,
          deleteCampaign,
        }}
      >
        <LiveContext value={isLive}>{children}</LiveContext>
      </SwitcherContext>
    </StoreContext>
  );
}

function useStore(): AppStore {
  const store = use(StoreContext);

  if (!store) {
    throw new Error("This must be used inside <AppDataProvider>");
  }

  return store;
}

/** Opening, joining and leaving encounters. */
export function useSwitcher(): EncounterSwitcher {
  const switcher = use(SwitcherContext);

  if (!switcher) {
    throw new Error("useSwitcher must be used inside <AppDataProvider>");
  }

  return switcher;
}

/** The current encounter as this user sees it. Changes show at once and are sent to the API. */
export function useEncounter() {
  const store = useStore();
  const { state } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const dispatch = useCallback(
    (action: EncounterAction) =>
      store.dispatch(encounterChange(store.getSnapshot().state, action)),
    [store]
  );
  return { data: state, dispatch };
}

/** For the DM's screens and buttons, which players never see. */
export function useDmEncounter() {
  const { data, dispatch } = useEncounter();

  if (data.role !== "dm") {
    throw new Error("useDmEncounter is only for the DM");
  }

  return { state: data.encounter, isLive: data.isLive, dispatch };
}

/** A combatant this user may change: any of them for the DM, their own character for a player. */
export function useEditableCombatant(id: string): Combatant | undefined {
  const { data } = useEncounter();

  return data.role === "dm"
    ? data.encounter.combatants.find((c) => c.id === id)
    : data.encounter.combatants
        .filter((c) => isPlayedBy(c, data.characterId))
        .find((c) => c.id === id);
}

/** Gets the library again when a screen opens, since players can change their characters too. */
export function useFreshRoster() {
  const store = useStore();

  useFocusEffect(
    useCallback(() => {
      void store.refresh();
    }, [store])
  );
}

/** The DM's library, kept separately from the encounter. */
export function useRoster() {
  const store = useStore();
  const { state } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const dispatch = useCallback(
    (action: RosterAction) => store.dispatch({ target: "roster", action }),
    [store]
  );
  return { state: state.roster, dispatch };
}

/** Whether changes are getting through, in both directions. */
export function useSyncStatus() {
  const store = useStore();
  const isLive = use(LiveContext);
  const { offline, problem } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return useMemo(
    () => ({ isLive, offline, problem, retry: store.retry, dismissProblem: store.dismissProblem }),
    [isLive, offline, problem, store]
  );
}
