import { MAX_INITIATIVE } from "@initiative/shared";
import { z } from "zod";

// Limits are generous for D&D, and keep numbers well inside Postgres's integer range.
export const nameSchema = z.string().trim().min(1).max(100);
export const statSchema = z.int().min(0).max(100_000);
export const maxHpSchema = z.int().min(1).max(100_000);
/** Initiative and its bonus can be negative. */
export const signedSchema = z.int().min(-MAX_INITIATIVE).max(MAX_INITIATIVE);

export const idParams = z.object({ id: z.uuid() });
