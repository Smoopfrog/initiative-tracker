import type { Character } from "@initiative/shared";
import { useApiData } from "@/hooks/useApiData";

export interface MyCharacter extends Character {
  /** The names of the campaigns they're played in. */
  campaigns: string[];
}

/** The user's own characters, for one screen. Null until they've loaded. */
export function useMyCharacters() {
  const { data, error } = useApiData<{ characters: MyCharacter[] }>("/my-characters");
  return { characters: data?.characters ?? null, error };
}
