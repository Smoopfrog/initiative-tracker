import { z } from "zod";

// Limits are generous for D&D, and keep numbers well inside Postgres's integer range.
export const nameSchema = z.string().trim().min(1).max(100);
export const statSchema = z.int().min(0).max(100_000);
export const maxHpSchema = z.int().min(1).max(100_000);
/** Initiative and its bonus can be negative. */
export const signedSchema = z.int().min(-1_000).max(1_000);

export const idParams = z.object({ id: z.uuid() });
