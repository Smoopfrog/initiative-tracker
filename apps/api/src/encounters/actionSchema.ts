import { DND_CONDITION_NAMES, type EncounterAction } from "@initiative/shared";
import { z } from "zod";
import { maxHpSchema, nameSchema, signedSchema, statSchema } from "../schemas";

/** Combatant ids are made by the client and only need to be unique in their encounter. */
export const combatantId = z.string().min(1).max(100);

export const condition = z.union([
  // Lengths are capped again, more tightly, by the shared rules.
  z.object({ custom: z.literal(true), name: nameSchema, note: z.string().max(200).optional() }),
  z.object({
    custom: z.undefined().optional(),
    name: z.enum(DND_CONDITION_NAMES),
    level: z.int().min(1).max(6).optional(),
  }),
]);

export const combatantDetails = z
  .object({
    characterId: z.uuid(),
    name: nameSchema,
    kind: z.enum(["pc", "npc"]),
    initiative: signedSchema,
    initiativeBonus: signedSchema,
    ac: statSchema,
    hp: statSchema,
    maxHp: maxHpSchema,
    tempHp: statSchema,
  })
  .partial();

const target = { id: combatantId };
const targetAndAmount = { id: combatantId, amount: statSchema };

/** Checks an action from a client before it reaches the shared reducer. */
export const actionSchema = z.discriminatedUnion("type", [
  // New combatants start without conditions; those have their own action.
  z.object({
    type: z.literal("addCombatant"),
    combatant: combatantDetails.extend({ id: combatantId, name: nameSchema }),
  }),
  z.object({ type: z.literal("removeCombatant"), ...target }),
  z.object({ type: z.literal("updateCombatant"), ...target, changes: combatantDetails }),
  z.object({
    type: z.literal("setInitiatives"),
    initiatives: z.record(combatantId, signedSchema),
  }),
  z.object({ type: z.literal("applyDamage"), ...targetAndAmount }),
  z.object({ type: z.literal("heal"), ...targetAndAmount }),
  z.object({ type: z.literal("grantTempHp"), ...targetAndAmount }),
  z.object({ type: z.literal("addCondition"), ...target, condition }),
  z.object({ type: z.literal("removeCondition"), ...target, name: nameSchema }),
  z.object({ type: z.literal("startCombat") }),
  z.object({ type: z.literal("nextTurn") }),
  z.object({ type: z.literal("previousTurn") }),
  z.object({ type: z.literal("endCombat") }),
  z.object({ type: z.literal("clearNpcs") }),
  z.object({ type: z.literal("clearEncounter") }),
]) satisfies z.ZodType<EncounterAction>;

// A compile error here means the reducer has an action that isn't listed above.
type MissingAction = Exclude<EncounterAction["type"], z.infer<typeof actionSchema>["type"]>;
null as unknown as MissingAction satisfies never;
