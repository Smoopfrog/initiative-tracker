import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { Monster } from "@initiative/shared";
import { useSwitcher } from "@/state/AppDataProvider";

/** The same for everyone and rarely changes, so one download lasts until the app closes. */
let downloaded: Monster[] | null = null;

/** The rulebook's monsters, or null until they've loaded. */
export function useMonsters() {
  const { request } = useSwitcher();
  const [monsters, setMonsters] = useState(downloaded);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await request<{ monsters: Monster[] }>("/monsters");
      downloaded = response.monsters;
      setMonsters(response.monsters);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong");
    }
  }, [request]);

  useFocusEffect(
    useCallback(() => {
      if (!downloaded) {
        void load();
      }
    }, [load])
  );

  return { monsters, error, reload: load };
}
