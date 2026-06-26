"use server";

import { cookies } from "next/headers";
import { validateSession } from "@/lib/session";
import { cancelOrder } from "@/services/order.service";
import { revalidatePath } from "next/cache";

/**
 * Gets the authenticated user's ID from the session cookie.
 * Throws if user is not authenticated (middleware should prevent this).
 */
async function getAuthenticatedUserId(): Promise<string> {
  const cookieStore = cookies();
  const sessionToken = cookieStore.get("session_token")?.value;

  if (!sessionToken) {
    throw new Error("Not authenticated");
  }

  const userId = await validateSession(sessionToken);
  if (!userId) {
    throw new Error("Invalid session");
  }

  return userId;
}

export interface CancelOrderResult {
  success: boolean;
  error?: string;
}

/**
 * Server action to cancel an order.
 * Validates the user session and delegates to the order service.
 * Only orders with status "processing" can be cancelled.
 *
 * Requirements: 7.3, 7.4, 7.5
 */
export async function cancelOrderAction(orderId: string): Promise<CancelOrderResult> {
  try {
    const userId = await getAuthenticatedUserId();
    await cancelOrder(orderId, userId);
    revalidatePath("/account/orders");
    revalidatePath(`/account/orders/${orderId}`);
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to cancel order";
    return { success: false, error: message };
  }
}
