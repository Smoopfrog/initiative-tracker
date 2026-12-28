import { randomInt } from "node:crypto";
import { z } from "zod";

/** No 0/O or 1/I/L, which are easy to mix up when reading a code out loud. */
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** About 850 billion codes, too many to find one by guessing. */
const LENGTH = 8;

export const createJoinCode = () =>
  Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join("");

/** Accepts a code however it was typed: "abcd efgh" and "ABCD-EFGH" are the same. */
export const joinCodeSchema = z
  .string()
  .max(50)
  .transform((code) => code.replace(/[\s-]/g, "").toUpperCase())
  .refine((code) => code.length === LENGTH, `A join code has ${LENGTH} letters and numbers`);
