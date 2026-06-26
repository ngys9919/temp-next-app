"use server";

import { cookies } from "next/headers";
import {
  updateItemQuantity as updateItemQuantityService,
  removeItem as removeItemService,
  validateCartAvailability as validateCartAvailabilityService,
  getCart,
} from "@/services/cart.service";
import { validateSession } from "@/lib/session";
import type { Cart, CartOperationResult, CartValidationResult } from "@/types";

/**
 * Gets the current user's session info (userId or sessionId for guests).
 */
async function getSessionInfo(): Promise<{
  userId: string | null;
  sessionId: string;
}> {
  const cookieStore = cookies();
  const sessionToken = cookieStore.get("session_token")?.value;
  const sessionId =
    cookieStore.get("session_id")?.value ?? "anonymous_" + Date.now();

  let userId: string | null = null;
  if (sessionToken) {
    userId = await validateSession(sessionToken);
  }

  return { userId, sessionId };
}

/**
 * Fetches the current user's cart.
 */
export async function fetchCart(): Promise<Cart> {
  const { userId, sessionId } = await getSessionInfo();
  return getCart(userId, sessionId);
}

/**
 * Updates the quantity of a cart item.
 * Returns the updated cart and optional notification.
 */
export async function updateQuantity(
  cartId: string,
  itemId: string,
  quantity: number
): Promise<CartOperationResult> {
  return updateItemQuantityService(cartId, itemId, quantity);
}

/**
 * Removes an item from the cart.
 */
export async function removeCartItem(
  cartId: string,
  itemId: string
): Promise<Cart> {
  return removeItemService(cartId, itemId);
}

/**
 * Validates cart availability — checks all items are still in stock.
 * Removes unavailable items and returns info about what was removed.
 */
export async function validateCart(
  cartId: string
): Promise<CartValidationResult> {
  return validateCartAvailabilityService(cartId);
}

/**
 * Checks if the current user is authenticated.
 */
export async function checkAuthentication(): Promise<boolean> {
  const cookieStore = cookies();
  const sessionToken = cookieStore.get("session_token")?.value;

  if (!sessionToken) return false;

  const userId = await validateSession(sessionToken);
  return userId !== null;
}
