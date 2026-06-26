import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { Cart, CartItem, CartValidationResult, CartOperationResult } from "@/types";

const GUEST_CART_PREFIX = "guest_cart:";
const GUEST_CART_TTL_SECONDS = 30 * 60; // 30 minutes (session expiry)
const MAX_DISTINCT_ITEMS = 50;
const MIN_QUANTITY = 1;
const MAX_QUANTITY = 99;
const AUTHENTICATED_CART_RETENTION_DAYS = 30;

/**
 * Calculates the cart total as sum of (unit_price × quantity) for all items.
 */
function calculateCartTotal(items: CartItem[]): number {
  const total = items.reduce((sum, item) => {
    const price = item.book?.price ?? 0;
    return sum + price * item.quantity;
  }, 0);
  return Number(total.toFixed(2));
}

/**
 * Maps a Prisma cart record (with items and books) to the Cart type.
 */
function mapPrismaCartToCart(prismaCart: {
  id: string;
  customerId: string | null;
  sessionId: string | null;
  lastModified: Date;
  expiresAt: Date | null;
  items: Array<{
    id: string;
    cartId: string;
    bookId: string;
    quantity: number;
    book: {
      id: string;
      title: string;
      author: string;
      isbn: string;
      publisher: string | null;
      publicationDate: Date | null;
      pageCount: number | null;
      genre: string | null;
      description: string | null;
      coverImageUrl: string | null;
      price: { toString(): string } | number;
      stockQuantity: number;
      availabilityStatus: string;
      createdAt: Date;
      updatedAt: Date;
    };
  }>;
}): Cart {
  return {
    id: prismaCart.id,
    customerId: prismaCart.customerId,
    sessionId: prismaCart.sessionId,
    lastModified: prismaCart.lastModified.toISOString(),
    expiresAt: prismaCart.expiresAt?.toISOString() ?? null,
    items: prismaCart.items.map((item) => ({
      id: item.id,
      cartId: item.cartId,
      bookId: item.bookId,
      quantity: item.quantity,
      book: {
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
      },
    })),
  };
}

/**
 * Fetches the cart for a user. If userId is provided, fetches from PostgreSQL.
 * If only sessionId is provided, fetches from Redis (guest cart).
 */
export async function getCart(
  userId: string | null,
  sessionId: string
): Promise<Cart> {
  if (userId) {
    return getAuthenticatedCart(userId);
  }
  return getGuestCart(sessionId);
}

/**
 * Fetches authenticated user's cart from PostgreSQL.
 */
async function getAuthenticatedCart(userId: string): Promise<Cart> {
  let cart = await prisma.cart.findFirst({
    where: { customerId: userId },
    include: {
      items: {
        include: { book: true },
      },
    },
  });

  if (!cart) {
    cart = await prisma.cart.create({
      data: {
        customerId: userId,
        lastModified: new Date(),
        expiresAt: new Date(
          Date.now() + AUTHENTICATED_CART_RETENTION_DAYS * 24 * 60 * 60 * 1000
        ),
      },
      include: {
        items: {
          include: { book: true },
        },
      },
    });
  }

  return mapPrismaCartToCart(cart as Parameters<typeof mapPrismaCartToCart>[0]);
}

/**
 * Fetches guest cart from Redis.
 */
async function getGuestCart(sessionId: string): Promise<Cart> {
  const key = `${GUEST_CART_PREFIX}${sessionId}`;
  const data = await redis.get(key);

  if (!data) {
    const emptyCart: Cart = {
      id: `guest_${sessionId}`,
      customerId: null,
      sessionId,
      lastModified: new Date().toISOString(),
      expiresAt: null,
      items: [],
    };
    return emptyCart;
  }

  return JSON.parse(data) as Cart;
}

/**
 * Saves a guest cart to Redis with session TTL.
 */
async function saveGuestCart(sessionId: string, cart: Cart): Promise<void> {
  const key = `${GUEST_CART_PREFIX}${sessionId}`;
  cart.lastModified = new Date().toISOString();
  await redis.set(key, JSON.stringify(cart), "EX", GUEST_CART_TTL_SECONDS);
}

/**
 * Adds a book to the cart. If the book already exists, increments quantity by 1.
 * Enforces max 50 distinct items limit.
 */
export async function addItem(
  cartId: string,
  bookId: string,
  quantity: number = 1
): Promise<CartOperationResult> {
  // Check if this is a guest cart
  if (cartId.startsWith("guest_")) {
    return addItemToGuestCart(cartId, bookId, quantity);
  }

  return addItemToAuthenticatedCart(cartId, bookId, quantity);
}

async function addItemToAuthenticatedCart(
  cartId: string,
  bookId: string,
  quantity: number
): Promise<CartOperationResult> {
  // Check if item already exists in cart
  const existingItem = await prisma.cartItem.findUnique({
    where: { cartId_bookId: { cartId, bookId } },
  });

  if (existingItem) {
    // Increment quantity
    await prisma.cartItem.update({
      where: { id: existingItem.id },
      data: { quantity: existingItem.quantity + 1 },
    });
  } else {
    // Check distinct items limit
    const itemCount = await prisma.cartItem.count({ where: { cartId } });
    if (itemCount >= MAX_DISTINCT_ITEMS) {
      const cart = await fetchFullCart(cartId);
      return {
        cart,
        notification: `Cannot add item: cart is limited to ${MAX_DISTINCT_ITEMS} distinct items.`,
      };
    }

    await prisma.cartItem.create({
      data: { cartId, bookId, quantity },
    });
  }

  // Update last_modified and extend expiry
  await prisma.cart.update({
    where: { id: cartId },
    data: {
      lastModified: new Date(),
      expiresAt: new Date(
        Date.now() + AUTHENTICATED_CART_RETENTION_DAYS * 24 * 60 * 60 * 1000
      ),
    },
  });

  const cart = await fetchFullCart(cartId);
  return { cart };
}

async function addItemToGuestCart(
  cartId: string,
  bookId: string,
  quantity: number
): Promise<CartOperationResult> {
  const sessionId = cartId.replace("guest_", "");
  const cart = await getGuestCart(sessionId);

  const existingItem = cart.items.find((item) => item.bookId === bookId);

  if (existingItem) {
    existingItem.quantity += 1;
  } else {
    if (cart.items.length >= MAX_DISTINCT_ITEMS) {
      return {
        cart,
        notification: `Cannot add item: cart is limited to ${MAX_DISTINCT_ITEMS} distinct items.`,
      };
    }

    // Fetch book info for the guest cart item
    const book = await prisma.book.findUnique({ where: { id: bookId } });
    if (!book) {
      return { cart, notification: "Book not found." };
    }

    const newItem: CartItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      cartId: cart.id,
      bookId,
      quantity,
      book: {
        id: book.id,
        title: book.title,
        author: book.author,
        isbn: book.isbn,
        publisher: book.publisher ?? "",
        publicationDate: book.publicationDate?.toISOString().split("T")[0] ?? "",
        pageCount: book.pageCount ?? 0,
        genre: book.genre ?? "",
        description: book.description ?? "",
        coverImageUrl: book.coverImageUrl,
        price: Number(book.price),
        stockQuantity: book.stockQuantity,
        availabilityStatus: book.stockQuantity > 0 ? "In Stock" : "Out of Stock",
        createdAt: book.createdAt.toISOString(),
        updatedAt: book.updatedAt.toISOString(),
      },
    };
    cart.items.push(newItem);
  }

  await saveGuestCart(sessionId, cart);
  return { cart };
}

/**
 * Updates the quantity of a cart item. Validates quantity 1-99 and caps at
 * available stock if the requested quantity exceeds it.
 */
export async function updateItemQuantity(
  cartId: string,
  itemId: string,
  quantity: number
): Promise<CartOperationResult> {
  // Validate quantity bounds
  if (quantity < MIN_QUANTITY || quantity > MAX_QUANTITY) {
    const cart = cartId.startsWith("guest_")
      ? await getGuestCart(cartId.replace("guest_", ""))
      : await fetchFullCart(cartId);
    return {
      cart,
      notification: `Quantity must be between ${MIN_QUANTITY} and ${MAX_QUANTITY}.`,
    };
  }

  if (cartId.startsWith("guest_")) {
    return updateGuestCartItemQuantity(cartId, itemId, quantity);
  }

  return updateAuthenticatedCartItemQuantity(cartId, itemId, quantity);
}

async function updateAuthenticatedCartItemQuantity(
  cartId: string,
  itemId: string,
  quantity: number
): Promise<CartOperationResult> {
  const cartItem = await prisma.cartItem.findUnique({
    where: { id: itemId },
    include: { book: true },
  });

  if (!cartItem) {
    const cart = await fetchFullCart(cartId);
    return { cart, notification: "Item not found in cart." };
  }

  let finalQuantity = quantity;
  let notification: string | undefined;

  // Cap at available stock
  if (quantity > cartItem.book.stockQuantity) {
    finalQuantity = cartItem.book.stockQuantity;
    notification = `Quantity capped at ${finalQuantity} (maximum available stock).`;
  }

  await prisma.cartItem.update({
    where: { id: itemId },
    data: { quantity: finalQuantity },
  });

  await prisma.cart.update({
    where: { id: cartId },
    data: { lastModified: new Date() },
  });

  const cart = await fetchFullCart(cartId);
  return { cart, notification };
}

async function updateGuestCartItemQuantity(
  cartId: string,
  itemId: string,
  quantity: number
): Promise<CartOperationResult> {
  const sessionId = cartId.replace("guest_", "");
  const cart = await getGuestCart(sessionId);

  const item = cart.items.find((i) => i.id === itemId);
  if (!item) {
    return { cart, notification: "Item not found in cart." };
  }

  let finalQuantity = quantity;
  let notification: string | undefined;

  // Check stock for guest cart item
  const book = await prisma.book.findUnique({ where: { id: item.bookId } });
  if (book && quantity > book.stockQuantity) {
    finalQuantity = book.stockQuantity;
    notification = `Quantity capped at ${finalQuantity} (maximum available stock).`;
  }

  item.quantity = finalQuantity;
  await saveGuestCart(sessionId, cart);
  return { cart, notification };
}

/**
 * Removes an item from the cart and recalculates total.
 */
export async function removeItem(
  cartId: string,
  itemId: string
): Promise<Cart> {
  if (cartId.startsWith("guest_")) {
    return removeGuestCartItem(cartId, itemId);
  }

  return removeAuthenticatedCartItem(cartId, itemId);
}

async function removeAuthenticatedCartItem(
  cartId: string,
  itemId: string
): Promise<Cart> {
  await prisma.cartItem.delete({ where: { id: itemId } });

  await prisma.cart.update({
    where: { id: cartId },
    data: { lastModified: new Date() },
  });

  return fetchFullCart(cartId);
}

async function removeGuestCartItem(
  cartId: string,
  itemId: string
): Promise<Cart> {
  const sessionId = cartId.replace("guest_", "");
  const cart = await getGuestCart(sessionId);

  cart.items = cart.items.filter((item) => item.id !== itemId);
  await saveGuestCart(sessionId, cart);
  return cart;
}

/**
 * Validates cart availability: checks all items are still in stock,
 * removes any unavailable items (stockQuantity = 0).
 */
export async function validateCartAvailability(
  cartId: string
): Promise<CartValidationResult> {
  if (cartId.startsWith("guest_")) {
    return validateGuestCartAvailability(cartId);
  }

  return validateAuthenticatedCartAvailability(cartId);
}

async function validateAuthenticatedCartAvailability(
  cartId: string
): Promise<CartValidationResult> {
  const cartItems = await prisma.cartItem.findMany({
    where: { cartId },
    include: { book: true },
  });

  const unavailableItemIds: string[] = [];
  const removedItems: CartItem[] = [];

  for (const item of cartItems) {
    if (item.book.stockQuantity === 0) {
      unavailableItemIds.push(item.id);
      removedItems.push({
        id: item.id,
        cartId: item.cartId,
        bookId: item.bookId,
        quantity: item.quantity,
        book: {
          id: item.book.id,
          title: item.book.title,
          author: item.book.author,
          isbn: item.book.isbn,
          publisher: item.book.publisher ?? "",
          publicationDate:
            item.book.publicationDate?.toISOString().split("T")[0] ?? "",
          pageCount: item.book.pageCount ?? 0,
          genre: item.book.genre ?? "",
          description: item.book.description ?? "",
          coverImageUrl: item.book.coverImageUrl,
          price: Number(item.book.price),
          stockQuantity: 0,
          availabilityStatus: "Out of Stock",
          createdAt: item.book.createdAt.toISOString(),
          updatedAt: item.book.updatedAt.toISOString(),
        },
      });
    }
  }

  // Remove unavailable items
  if (unavailableItemIds.length > 0) {
    await prisma.cartItem.deleteMany({
      where: { id: { in: unavailableItemIds } },
    });
  }

  const cart = await fetchFullCart(cartId);
  return {
    valid: removedItems.length === 0,
    removedItems,
    cart,
  };
}

async function validateGuestCartAvailability(
  cartId: string
): Promise<CartValidationResult> {
  const sessionId = cartId.replace("guest_", "");
  const cart = await getGuestCart(sessionId);

  const removedItems: CartItem[] = [];
  const validItems: CartItem[] = [];

  for (const item of cart.items) {
    const book = await prisma.book.findUnique({ where: { id: item.bookId } });
    if (!book || book.stockQuantity === 0) {
      removedItems.push(item);
    } else {
      validItems.push(item);
    }
  }

  cart.items = validItems;
  await saveGuestCart(sessionId, cart);

  return {
    valid: removedItems.length === 0,
    removedItems,
    cart,
  };
}

/**
 * Merges a guest cart (from Redis) into an authenticated user's cart (PostgreSQL).
 * Handles duplicates by summing quantities (capped at MAX_QUANTITY).
 */
export async function mergeGuestCart(
  sessionId: string,
  userId: string
): Promise<Cart> {
  const guestCart = await getGuestCart(sessionId);

  if (guestCart.items.length === 0) {
    return getAuthenticatedCart(userId);
  }

  // Ensure user has an authenticated cart
  let userCart = await prisma.cart.findFirst({
    where: { customerId: userId },
    include: { items: true },
  });

  if (!userCart) {
    userCart = await prisma.cart.create({
      data: {
        customerId: userId,
        lastModified: new Date(),
        expiresAt: new Date(
          Date.now() + AUTHENTICATED_CART_RETENTION_DAYS * 24 * 60 * 60 * 1000
        ),
      },
      include: { items: true },
    });
  }

  // Merge items
  for (const guestItem of guestCart.items) {
    const existingItem = userCart.items.find(
      (item) => item.bookId === guestItem.bookId
    );

    if (existingItem) {
      // Sum quantities, capped at MAX_QUANTITY
      const newQuantity = Math.min(
        existingItem.quantity + guestItem.quantity,
        MAX_QUANTITY
      );
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: newQuantity },
      });
    } else {
      // Check distinct items limit
      const currentCount = await prisma.cartItem.count({
        where: { cartId: userCart.id },
      });
      if (currentCount < MAX_DISTINCT_ITEMS) {
        await prisma.cartItem.create({
          data: {
            cartId: userCart.id,
            bookId: guestItem.bookId,
            quantity: Math.min(guestItem.quantity, MAX_QUANTITY),
          },
        });
      }
    }
  }

  // Update cart modification timestamp
  await prisma.cart.update({
    where: { id: userCart.id },
    data: {
      lastModified: new Date(),
      expiresAt: new Date(
        Date.now() + AUTHENTICATED_CART_RETENTION_DAYS * 24 * 60 * 60 * 1000
      ),
    },
  });

  // Clear guest cart from Redis
  const key = `${GUEST_CART_PREFIX}${sessionId}`;
  await redis.del(key);

  return fetchFullCart(userCart.id);
}

/**
 * Helper to fetch a full cart from PostgreSQL with items and book data.
 */
async function fetchFullCart(cartId: string): Promise<Cart> {
  const cart = await prisma.cart.findUnique({
    where: { id: cartId },
    include: {
      items: {
        include: { book: true },
      },
    },
  });

  if (!cart) {
    throw new Error(`Cart not found: ${cartId}`);
  }

  return mapPrismaCartToCart(cart as Parameters<typeof mapPrismaCartToCart>[0]);
}

/**
 * Gets the computed total for a cart (sum of unit_price × quantity).
 */
export function getCartTotal(cart: Cart): number {
  return calculateCartTotal(cart.items);
}
