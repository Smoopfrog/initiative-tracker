import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ActivityIndicator, AppState } from "react-native";
import { randomUUID } from "expo-crypto";
import type { EncounterAction, RosterAction } from "@initiative/shared";
import { ApiError } from "@/api/errors";
import { request as send } from "@/api/request";
import { useAuth } from "@/auth/AuthProvider";
import type { Session } from "@/auth/session";
import { Button } from "@/components/Button";
import { CenteredMessage } from "@/components/CenteredMessage";
import { colors } from "@/constants/theme";
import { archiveDeviceData, loadDeviceData, type DeviceData } from "@/storage/deviceData";
import { createSyncedStore, type SyncedStore } from "@/sync/createSyncedStore";
import { appReducer, encounterChange, type AppAction, type AppData } from "./appData";
import {
  createAppRemote,
  importDeviceData,
  isEmpty,
  loadAppData,
  type ApiRequest,
} from "./appRemote";

type AppStore = SyncedStore<AppData, AppAction>;

const StoreContext = createContext<AppStore | null>(null);

type Phase =
  | { name: "loading" }
  | { name: "failed"; message: string }
  /** An empty account on a device with data from before accounts existed. */
  | { name: "offerImport"; deviceData: DeviceData; data: AppData; error?: string }
  | { name: "ready"; data: AppData };

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

async function loadPhase(request: ApiRequest): Promise<Phase> {
  try {
    const data = await loadAppData(request);
    const deviceData = isEmpty(data) ? await loadDeviceData() : null;
    return deviceData ? { name: "offerImport", deviceData, data } : { name: "ready", data };
  } catch (error) {
    return { name: "failed", message: messageOf(error) };
  }
}

/** Loads the signed-in user's party and encounter, then keeps them in step with the API. */
export function AppDataProvider({ session, children }: { session: Session; children: ReactNode }) {
  const { dropSession, signOut } = useAuth();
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

    loadPhase(request).then((loaded) => {
      if (!cancelled) {
        setPhase(loaded);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [request]);

  const reload = async () => {
    setPhase({ name: "loading" });
    setPhase(await loadPhase(request));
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

    case "offerImport": {
      const { deviceData, data } = phase;
      const importIt = async () => {
        setPhase({ name: "loading" });

        try {
          await importDeviceData(request, deviceData.characters, deviceData.encounter);
          await archiveDeviceData();
          setPhase(await loadPhase(request));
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
            onPress={() => setPhase({ name: "ready", data })}
          />
        </CenteredMessage>
      );
    }

    case "ready":
      return (
        <ReadyProvider initial={phase.data} request={request}>
          {children}
        </ReadyProvider>
      );
  }
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

interface ReadyProviderProps {
  initial: AppData;
  request: ApiRequest;
  children: ReactNode;
}

function ReadyProvider({ initial, request, children }: ReadyProviderProps) {
  const [store] = useState(() =>
    createSyncedStore({
      initial,
      reducer: appReducer,
      remote: createAppRemote(request),
      createId: randomUUID,
    })
  );

  useEffect(() => {
    store.start();

    // Coming back to the app, pick up what changed on other devices.
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") {
        void store.refresh();
      }
    });

    return () => {
      subscription.remove();
      store.stop();
    };
  }, [store]);

  return <StoreContext value={store}>{children}</StoreContext>;
}

function useStore(): AppStore {
  const store = use(StoreContext);

  if (!store) {
    throw new Error("This must be used inside <AppDataProvider>");
  }

  return store;
}

/** The current encounter. Changes show at once and are sent to the API. */
export function useEncounter() {
  const store = useStore();
  const { state } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const dispatch = useCallback(
    (action: EncounterAction) =>
      store.dispatch(encounterChange(store.getSnapshot().state, action)),
    [store]
  );
  return { state: state.encounter, dispatch };
}

/** The saved party, kept separately from the encounter. */
export function useRoster() {
  const store = useStore();
  const { state } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const dispatch = useCallback(
    (action: RosterAction) => store.dispatch({ target: "roster", action }),
    [store]
  );
  return { state: state.roster, dispatch };
}

/** Whether changes are getting through to the API. */
export function useSyncStatus() {
  const store = useStore();
  const { offline, problem } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return useMemo(
    () => ({ offline, problem, retry: store.retry, dismissProblem: store.dismissProblem }),
    [offline, problem, store]
  );
}
