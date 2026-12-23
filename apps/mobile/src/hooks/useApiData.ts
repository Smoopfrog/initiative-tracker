import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useSwitcher } from "@/state/AppDataProvider";

/** Loads something for one screen, and keeps it fresh while that screen is showing. */
export function useApiData<Data>(path: string, refreshMs = 5_000) {
  const { request } = useSwitcher();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await request<Data>(path));
      setError(null);
    } catch (caught) {
      setError(messageOf(caught));
    }
  }, [request, path]);

  useFocusEffect(
    useCallback(() => {
      void reload();
      const timer = setInterval(reload, refreshMs);
      return () => clearInterval(timer);
    }, [reload, refreshMs])
  );

  return { data, error, reload };
}

/** Runs one request at a time for a button, keeping the error to show if it's refused. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<unknown>) => {
    if (busy) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await work();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, run };
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";
