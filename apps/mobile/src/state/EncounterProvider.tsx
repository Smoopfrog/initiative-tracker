import {
  createContext,
  use,
  useEffect,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import {
  encounterReducer,
  type EncounterAction,
  type EncounterState,
} from "@initiative/shared";
import { colors } from "@/constants/theme";
import { asyncStorageEncounterStore } from "@/storage/asyncStorageEncounterStore";
import type { EncounterStore } from "@/storage/encounterStore";
import { createDemoEncounter } from "./demoEncounter";

interface EncounterContextValue {
  state: EncounterState;
  dispatch: Dispatch<EncounterAction>;
}

const EncounterContext = createContext<EncounterContextValue | null>(null);

interface EncounterProviderProps {
  children: ReactNode;
  /** Where the encounter is saved. Tests (and later the API) can pass their own. */
  store?: EncounterStore;
}

/**
 * Loads the saved encounter, then holds it. All changes go through the shared
 * reducer, and every change is saved.
 */
export function EncounterProvider({
  children,
  store = asyncStorageEncounterStore,
}: EncounterProviderProps) {
  const [loaded, setLoaded] = useState<EncounterState | null>(null);

  useEffect(() => {
    let cancelled = false;

    store
      .load()
      .catch((error: unknown) => {
        console.warn("Couldn't load the saved encounter. Starting fresh.", error);
        return null;
      })
      .then((saved) => {
        if (!cancelled) {
          setLoaded(saved ?? createDemoEncounter());
        }
      });

    return () => {
      cancelled = true;
    };
  }, [store]);

  if (!loaded) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading" />
      </View>
    );
  }

  return (
    <LoadedEncounterProvider initial={loaded} store={store}>
      {children}
    </LoadedEncounterProvider>
  );
}

interface LoadedEncounterProviderProps {
  initial: EncounterState;
  store: EncounterStore;
  children: ReactNode;
}

/** Runs once the saved encounter is loaded, so the reducer starts from it. */
function LoadedEncounterProvider({ initial, store, children }: LoadedEncounterProviderProps) {
  const [state, dispatch] = useReducer(encounterReducer, initial);
  const lastSaved = useRef(initial);
  /** Saves run one after another, so an older save can never finish after a newer one. */
  const saveQueue = useRef(Promise.resolve());

  useEffect(() => {
    // The reducer returns the same object when nothing changed, so this skips
    // the state that was just loaded and actions that didn't apply.
    if (state === lastSaved.current) {
      return;
    }

    lastSaved.current = state;
    saveQueue.current = saveQueue.current
      .then(() => store.save(state))
      .catch((error: unknown) => console.warn("Couldn't save the encounter.", error));
  }, [state, store]);

  return <EncounterContext value={{ state, dispatch }}>{children}</EncounterContext>;
}

export function useEncounter(): EncounterContextValue {
  const value = use(EncounterContext);

  if (!value) {
    throw new Error("useEncounter must be used inside <EncounterProvider>");
  }

  return value;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
});
