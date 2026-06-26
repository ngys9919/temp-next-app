"use server";

import { cookies } from "next/headers";
import { validateSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import { getShippingOptions, ShippingError, ShippingOption } from "@/services/shipping.service";
import { createPaymentIntent } from "@/services/payment.service";
import { createOrder } from "@/services/order.service";
import type { Address, Cart, CartItem } from "@/types";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface CheckoutData {
  cart: Cart;
  addresses: Address[];
}

export interface ShippingOptionsResult {
  success: boolean;
  options?: ShippingOption[];
  error?: string;
}

export interface PaymentIntentResult {
  success: boolean;
  clientSecret?: string;
  paymentIntentId?: string;
  error?: string;
}

export interface PlaceOrderParams {
  shippingAddress: {
    recipientName: string;
    streetAddress: string;
    city: string;
    stateProvince: string;
    postalCode: string;
    country: string;
  };
  shippingOption: ShippingOption;
  paymentIntentId: string;
}

export interface PlaceOrderResult {
  success: boolean;
  orderNumber?: string;
  orderId?: string;
  error?: string;
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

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

// ─── Server Actions ────────────────────────────────────────────────────────────

/**
 * Fetches checkout data: current cart (with book details) and saved addresses.
 */
export async function getCheckoutData(): Promise<CheckoutData> {
  const userId = await getAuthenticatedUserId();

  // Fetch cart with items and book details
  const cart = await prisma.cart.findFirst({
    where: { customerId: userId },
    include: {
      items: {
        include: { book: true },
      },
    },
  });

  if (!cart || cart.items.length === 0) {
    return {
      cart: {
        id: "",
        customerId: userId,
        sessionId: null,
        lastModified: new Date().toISOString(),
        expiresAt: null,
        items: [],
      },
      addresses: [],
    };
  }

  // Fetch saved addresses
  const addresses = await prisma.address.findMany({
    where: { customerId: userId },
    orderBy: [{ isDefault: "desc" }, { recipientName: "asc" }],
  });

  const mappedCart: Cart = {
    id: cart.id,
    customerId: cart.customerId,
    sessionId: cart.sessionId,
    lastModified: cart.lastModified.toISOString(),
    expiresAt: cart.expiresAt?.toISOString() ?? null,
    items: cart.items.map((item): CartItem => ({
      id: item.id,
      cartId: item.cartId,
      bookId: item.bookId,
      quantity: item.quantity,
      book: item.book
        ? {
            id: item.book.id,
            title: item.book.title,
            author: item.book.author,
            isbn: item.book.isbn,
            publisher: item.book.publisher ?? "",
            publicationDate: item.book.publicationDate?.toISOString().split("T")[0] ?? "",
            pageCount: item.book.pageCount ?? 0,
            genre: item.book.genre ?? "",
            description: item.book.description ?? "",
            coverImageUrl: item.book.coverImageUrl,
            price: Number(item.book.price),
            stockQuantity: item.book.stockQuantity,
            availabilityStatus:
              item.book.stockQuantity > 0 ? "In Stock" : "Out of Stock",
            createdAt: item.book.createdAt.toISOString(),
            updatedAt: item.book.updatedAt.toISOString(),
          }
        : undefined,
    })),
  };

  const mappedAddresses: Address[] = addresses.map((addr) => ({
    id: addr.id,
    customerId: addr.customerId,
    recipientName: addr.recipientName,
    streetAddress: addr.streetAddress,
    city: addr.city,
    stateProvince: addr.stateProvince,
    postalCode: addr.postalCode,
    country: addr.country,
    isDefault: addr.isDefault,
  }));

  return { cart: mappedCart, addresses: mappedAddresses };
}

/**
 * Fetches shipping options for the given country.
 * Returns an error if the address is unserviceable.
 */
export async function getShippingOptionsAction(
  country: string
): Promise<ShippingOptionsResult> {
  try {
    const options = getShippingOptions({ country });
    return { success: true, options };
  } catch (error) {
    if (error instanceof ShippingError) {
      return { success: false, error: error.message };
    }
    return {
      success: false,
      error: "Unable to fetch shipping options. Please try again.",
    };
  }
}

/**
 * Creates a Stripe PaymentIntent for the given amount (in cents).
 */
export async function createPaymentIntentAction(
  amount: number
): Promise<PaymentIntentResult> {
  try {
    const paymentIntent = await createPaymentIntent(amount, "usd");
    return {
      success: true,
      clientSecret: paymentIntent.client_secret ?? undefined,
      paymentIntentId: paymentIntent.id,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Payment could not be initiated. Please try again.";
    return { success: false, error: message };
  }
}

/**
 * Places the order: creates order record linking cart items, shipping, and payment.
 */
export async function placeOrderAction(
  params: PlaceOrderParams
): Promise<PlaceOrderResult> {
  try {
    const userId = await getAuthenticatedUserId();

    // Get the user's cart
    const cart = await prisma.cart.findFirst({
      where: { customerId: userId },
    });

    if (!cart) {
      return { success: false, error: "Cart not found." };
    }

    const order = await createOrder({
      userId,
      cartId: cart.id,
      shippingAddress: params.shippingAddress,
      shippingOption: params.shippingOption,
      paymentIntentId: params.paymentIntentId,
    });

    return {
      success: true,
      orderNumber: order.orderNumber,
      orderId: order.id,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Order could not be placed. Please try again.";
    return { success: false, error: message };
  }
}
