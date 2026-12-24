import type { CombatantKind } from "@initiative/shared";

/** The two halves of the library, as options for a SegmentedControl. */
export const characterKindOptions = [
  { value: "pc", label: "Party" },
  { value: "npc", label: "NPCs" },
] as const satisfies readonly { value: CombatantKind; label: string }[];
