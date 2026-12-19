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
import { colors } from "@/constants/theme";
import type { Store } from "@/storage/store";

interface SavedStateOptions<State, Action> {
  /** Used in error messages, e.g. "Encounter". */
  name: string;
  reducer: (state: State, action: Action) => State;
  /** Used when nothing is saved yet. */
  initialState: State;
  store: Store<State>;
}

interface SavedStateValue<State, Action> {
  state: State;
  dispatch: Dispatch<Action>;
}

interface ProviderProps<State> {
  children: ReactNode;
  /** Overrides where the state is saved. Tests (and later the API) can pass their own. */
  store?: Store<State>;
}

/**
 * State held by a reducer and kept in a store: loaded at startup (with a
 * spinner until it's ready), and saved after every change.
 */
export function createSavedState<State, Action>({
  name,
  reducer,
  initialState,
  store: defaultStore,
}: SavedStateOptions<State, Action>) {
  const Context = createContext<SavedStateValue<State, Action> | null>(null);

  function Provider({ children, store = defaultStore }: ProviderProps<State>) {
    const [loaded, setLoaded] = useState<State | null>(null);

    useEffect(() => {
      let cancelled = false;

      store
        .load()
        .catch((error: unknown) => {
          console.warn(`Couldn't load the saved ${name.toLowerCase()}. Starting fresh.`, error);
          return null;
        })
        .then((saved) => {
          if (!cancelled) {
            setLoaded(saved ?? initialState);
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
      <LoadedProvider initial={loaded} store={store}>
        {children}
      </LoadedProvider>
    );
  }

  interface LoadedProviderProps {
    initial: State;
    store: Store<State>;
    children: ReactNode;
  }

  /** Runs once the saved state is loaded, so the reducer starts from it. */
  function LoadedProvider({ initial, store, children }: LoadedProviderProps) {
    const [state, dispatch] = useReducer(reducer, initial);
    const lastSaved = useRef(initial);
    /** Saves run one after another, so an older save can never finish after a newer one. */
    const saveQueue = useRef(Promise.resolve());

    useEffect(() => {
      // Reducers return the same object when nothing changed, so this skips
      // the state that was just loaded and actions that didn't apply.
      if (state === lastSaved.current) {
        return;
      }

      lastSaved.current = state;
      saveQueue.current = saveQueue.current
        .then(() => store.save(state))
        .catch((error: unknown) => console.warn(`Couldn't save the ${name.toLowerCase()}.`, error));
    }, [state, store]);

    return <Context value={{ state, dispatch }}>{children}</Context>;
  }

  function useSavedState(): SavedStateValue<State, Action> {
    const value = use(Context);

    if (!value) {
      throw new Error(`use${name} must be used inside <${name}Provider>`);
    }

    return value;
  }

  return { Provider, useSavedState };
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
});
