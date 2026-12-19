import type { ComponentProps } from "react";
import type MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { DndConditionName } from "@initiative/shared";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

/** The same Material icons the original web app used. */
export const conditionIcons: Record<DndConditionName, IconName> = {
  Blinded: "visibility-off",
  Charmed: "favorite",
  Deafened: "hearing-disabled",
  Exhaustion: "battery-0-bar",
  Frightened: "run-circle",
  Grappled: "gps-fixed",
  Incapacitated: "block",
  Invisible: "visibility",
  Paralyzed: "ac-unit",
  Petrified: "landscape",
  Poisoned: "local-hospital",
  Prone: "accessibility-new",
  Restrained: "lock",
  Stunned: "star",
  Unconscious: "bedtime",
};
