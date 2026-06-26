import crypto from "crypto";
import { redis } from "./redis";

const SESSION_PREFIX = "session:";
const SESSION_TTL_SECONDS = 30 * 60; // 30 minutes

/**
 * Creates a new session for the given user ID.
 * Generates a cryptographically secure random token and stores it in Redis
 * with a 30-minute TTL.
 *
 * @param userId - The user ID to associate with the session
 * @returns The generated session token
 */
export async function createSession(userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const key = `${SESSION_PREFIX}${token}`;

  await redis.set(key, userId, "EX", SESSION_TTL_SECONDS);

  return token;
}

/**
 * Validates a session token by checking if it exists in Redis.
 *
 * @param token - The session token to validate
 * @returns The user ID if the session is valid, or null if invalid/expired
 */
export async function validateSession(token: string): Promise<string | null> {
  const key = `${SESSION_PREFIX}${token}`;
  const userId = await redis.get(key);

  return userId;
}

/**
 * Refreshes the session TTL to implement a sliding window expiry.
 * Resets the session's time-to-live back to 30 minutes.
 *
 * @param token - The session token to refresh
 * @returns true if the session was refreshed, false if the session doesn't exist
 */
export async function refreshSession(token: string): Promise<boolean> {
  const key = `${SESSION_PREFIX}${token}`;
  const result = await redis.expire(key, SESSION_TTL_SECONDS);

  // expire returns 1 if the timeout was set, 0 if the key does not exist
  return result === 1;
}

/**
 * Destroys a session by deleting it from Redis.
 *
 * @param token - The session token to destroy
 */
export async function destroySession(token: string): Promise<void> {
  const key = `${SESSION_PREFIX}${token}`;
  await redis.del(key);
}
