import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify<string, Buffer, number, Buffer>(scrypt);
const KEY_LENGTH = 64;

/** scrypt is slow on purpose, so guessing passwords from a leaked database is slow too. */
export async function hashPassword(password: string): Promise<string> {
  // A random salt means two people with the same password get different hashes.
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEY_LENGTH);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":").map((part) => Buffer.from(part, "hex"));
  const actual = await scryptAsync(password, salt, KEY_LENGTH);
  // Always takes the same time, so timing doesn't reveal how much of it matched.
  return timingSafeEqual(actual, hash);
}
