/**
 * @jest-environment node
 */
import {
  getCart,
  addItem,
  updateItemQuantity,
  removeItem,
  validateCartAvailability,
  mergeGuestCart,
  getCartTotal,
} from "./cart.service";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { Cart } from "@/types";

// Mock Prisma
jest.mock("@/lib/prisma", () => ({
  prisma: {
    cart: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    cartItem: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
      count: jest.fn(),
    },
    book: {
      findUnique: jest.fn(),
    },
  },
}));

// Mock Redis
jest.mock("@/lib/redis", () => ({
  redis: {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
  },
}));

const mockPrisma = prisma as jest.Mocked<typeof prisma>;
const mockRedis = redis as jest.Mocked<typeof redis>;

function createMockBook(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "book-1",
    title: "Test Book",
    author: "Test Author",
    isbn: "978-0-123456-7-8",
    publisher: "Test Publisher",
    publicationDate: new Date("2024-01-15"),
    pageCount: 320,
    genre: "Fiction",
    description: "A test book",
    coverImageUrl: null,
    price: { toString: () => "19.99" },
    stockQuantity: 10,
    availabilityStatus: "In Stock",
    createdAt: new Date("2024-01-01"),
    updatedAt: new Date("2024-01-01"),
    ...overrides,
  };
}

function createMockCartItem(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "item-1",
    cartId: "cart-1",
    bookId: "book-1",
    quantity: 1,
    book: createMockBook(),
    ...overrides,
  };
}

function createMockPrismaCart(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "cart-1",
    customerId: "user-1",
    sessionId: null,
    lastModified: new Date("2024-01-15T10:00:00Z"),
    expiresAt: new Date("2024-02-14T10:00:00Z"),
    items: [createMockCartItem()],
    ...overrides,
  };
}

describe("Cart Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getCart", () => {
    it("should fetch authenticated cart from PostgreSQL when userId is provided", async () => {
      const mockCart = createMockPrismaCart();
      (mockPrisma.cart.findFirst as jest.Mock).mockResolvedValue(mockCart);

      const result = await getCart("user-1", "session-1");

      expect(mockPrisma.cart.findFirst).toHaveBeenCalledWith({
        where: { customerId: "user-1" },
        include: { items: { include: { book: true } } },
      });
      expect(result.id).toBe("cart-1");
      expect(result.customerId).toBe("user-1");
      expect(result.items).toHaveLength(1);
    });

    it("should create a new cart if authenticated user has no cart", async () => {
      (mockPrisma.cart.findFirst as jest.Mock).mockResolvedValue(null);
      const newCart = createMockPrismaCart({ items: [] });
      (mockPrisma.cart.create as jest.Mock).mockResolvedValue(newCart);

      const result = await getCart("user-1", "session-1");

      expect(mockPrisma.cart.create).toHaveBeenCalled();
      expect(result.customerId).toBe("user-1");
    });

    it("should fetch guest cart from Redis when no userId is provided", async () => {
      const guestCart: Cart = {
        id: "guest_session-1",
        customerId: null,
        sessionId: "session-1",
        lastModified: "2024-01-15T10:00:00Z",
        expiresAt: null,
        items: [],
      };
      (mockRedis.get as jest.Mock).mockResolvedValue(JSON.stringify(guestCart));

      const result = await getCart(null, "session-1");

      expect(mockRedis.get).toHaveBeenCalledWith("guest_cart:session-1");
      expect(result.id).toBe("guest_session-1");
      expect(result.sessionId).toBe("session-1");
    });

    it("should return empty guest cart when no data in Redis", async () => {
      (mockRedis.get as jest.Mock).mockResolvedValue(null);

      const result = await getCart(null, "session-1");

      expect(result.id).toBe("guest_session-1");
      expect(result.items).toHaveLength(0);
    });
  });

  describe("addItem", () => {
    it("should increment quantity when book already exists in authenticated cart", async () => {
      const existingItem = { id: "item-1", cartId: "cart-1", bookId: "book-1", quantity: 2 };
      (mockPrisma.cartItem.findUnique as jest.Mock).mockResolvedValue(existingItem);
      (mockPrisma.cartItem.update as jest.Mock).mockResolvedValue({ ...existingItem, quantity: 3 });
      (mockPrisma.cart.update as jest.Mock).mockResolvedValue({});
      const updatedCart = createMockPrismaCart({ items: [createMockCartItem({ quantity: 3 })] });
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(updatedCart);

      const result = await addItem("cart-1", "book-1", 1);

      expect(mockPrisma.cartItem.update).toHaveBeenCalledWith({
        where: { id: "item-1" },
        data: { quantity: 3 },
      });
      expect(result.notification).toBeUndefined();
    });

    it("should add new item when book not in cart", async () => {
      (mockPrisma.cartItem.findUnique as jest.Mock).mockResolvedValue(null);
      (mockPrisma.cartItem.count as jest.Mock).mockResolvedValue(5);
      (mockPrisma.cartItem.create as jest.Mock).mockResolvedValue({});
      (mockPrisma.cart.update as jest.Mock).mockResolvedValue({});
      const cart = createMockPrismaCart();
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(cart);

      const result = await addItem("cart-1", "book-2", 1);

      expect(mockPrisma.cartItem.create).toHaveBeenCalledWith({
        data: { cartId: "cart-1", bookId: "book-2", quantity: 1 },
      });
      expect(result.notification).toBeUndefined();
    });

    it("should reject addition when cart has 50 distinct items", async () => {
      (mockPrisma.cartItem.findUnique as jest.Mock).mockResolvedValue(null);
      (mockPrisma.cartItem.count as jest.Mock).mockResolvedValue(50);
      const cart = createMockPrismaCart();
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(cart);

      const result = await addItem("cart-1", "book-new", 1);

      expect(result.notification).toContain("50 distinct items");
      expect(mockPrisma.cartItem.create).not.toHaveBeenCalled();
    });

    it("should add item to guest cart in Redis", async () => {
      const guestCart: Cart = {
        id: "guest_session-1",
        customerId: null,
        sessionId: "session-1",
        lastModified: "2024-01-15T10:00:00Z",
        expiresAt: null,
        items: [],
      };
      (mockRedis.get as jest.Mock).mockResolvedValue(JSON.stringify(guestCart));
      const mockBook = createMockBook();
      (mockPrisma.book.findUnique as jest.Mock).mockResolvedValue(mockBook);
      (mockRedis.set as jest.Mock).mockResolvedValue("OK");

      const result = await addItem("guest_session-1", "book-1", 1);

      expect(result.cart.items).toHaveLength(1);
      expect(result.cart.items[0].bookId).toBe("book-1");
      expect(mockRedis.set).toHaveBeenCalled();
    });
  });

  describe("updateItemQuantity", () => {
    it("should reject quantity below 1", async () => {
      const cart = createMockPrismaCart();
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(cart);

      const result = await updateItemQuantity("cart-1", "item-1", 0);

      expect(result.notification).toContain("between 1 and 99");
    });

    it("should reject quantity above 99", async () => {
      const cart = createMockPrismaCart();
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(cart);

      const result = await updateItemQuantity("cart-1", "item-1", 100);

      expect(result.notification).toContain("between 1 and 99");
    });

    it("should cap quantity at available stock", async () => {
      const item = createMockCartItem({ quantity: 1 });
      item.book = createMockBook({ stockQuantity: 5 });
      (mockPrisma.cartItem.findUnique as jest.Mock).mockResolvedValue(item);
      (mockPrisma.cartItem.update as jest.Mock).mockResolvedValue({});
      (mockPrisma.cart.update as jest.Mock).mockResolvedValue({});
      const cart = createMockPrismaCart();
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(cart);

      const result = await updateItemQuantity("cart-1", "item-1", 10);

      expect(mockPrisma.cartItem.update).toHaveBeenCalledWith({
        where: { id: "item-1" },
        data: { quantity: 5 },
      });
      expect(result.notification).toContain("capped at 5");
    });

    it("should update quantity when within stock limits", async () => {
      const item = createMockCartItem({ quantity: 1 });
      item.book = createMockBook({ stockQuantity: 20 });
      (mockPrisma.cartItem.findUnique as jest.Mock).mockResolvedValue(item);
      (mockPrisma.cartItem.update as jest.Mock).mockResolvedValue({});
      (mockPrisma.cart.update as jest.Mock).mockResolvedValue({});
      const cart = createMockPrismaCart();
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(cart);

      const result = await updateItemQuantity("cart-1", "item-1", 5);

      expect(mockPrisma.cartItem.update).toHaveBeenCalledWith({
        where: { id: "item-1" },
        data: { quantity: 5 },
      });
      expect(result.notification).toBeUndefined();
    });
  });

  describe("removeItem", () => {
    it("should remove item from authenticated cart", async () => {
      (mockPrisma.cartItem.delete as jest.Mock).mockResolvedValue({});
      (mockPrisma.cart.update as jest.Mock).mockResolvedValue({});
      const cart = createMockPrismaCart({ items: [] });
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(cart);

      const result = await removeItem("cart-1", "item-1");

      expect(mockPrisma.cartItem.delete).toHaveBeenCalledWith({
        where: { id: "item-1" },
      });
      expect(result.items).toHaveLength(0);
    });

    it("should remove item from guest cart", async () => {
      const guestCart: Cart = {
        id: "guest_session-1",
        customerId: null,
        sessionId: "session-1",
        lastModified: "2024-01-15T10:00:00Z",
        expiresAt: null,
        items: [
          { id: "item-1", cartId: "guest_session-1", bookId: "book-1", quantity: 2 },
          { id: "item-2", cartId: "guest_session-1", bookId: "book-2", quantity: 1 },
        ],
      };
      (mockRedis.get as jest.Mock).mockResolvedValue(JSON.stringify(guestCart));
      (mockRedis.set as jest.Mock).mockResolvedValue("OK");

      const result = await removeItem("guest_session-1", "item-1");

      expect(result.items).toHaveLength(1);
      expect(result.items[0].id).toBe("item-2");
    });
  });

  describe("validateCartAvailability", () => {
    it("should remove unavailable items from authenticated cart", async () => {
      const items = [
        createMockCartItem({ id: "item-1", bookId: "book-1" }),
        { ...createMockCartItem({ id: "item-2", bookId: "book-2" }), book: createMockBook({ id: "book-2", stockQuantity: 0 }) },
      ];
      (mockPrisma.cartItem.findMany as jest.Mock).mockResolvedValue(items);
      (mockPrisma.cartItem.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });
      const cart = createMockPrismaCart({ items: [items[0]] });
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(cart);

      const result = await validateCartAvailability("cart-1");

      expect(result.valid).toBe(false);
      expect(result.removedItems).toHaveLength(1);
      expect(result.removedItems[0].bookId).toBe("book-2");
      expect(mockPrisma.cartItem.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ["item-2"] } },
      });
    });

    it("should return valid when all items are in stock", async () => {
      const items = [createMockCartItem()];
      (mockPrisma.cartItem.findMany as jest.Mock).mockResolvedValue(items);
      const cart = createMockPrismaCart();
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(cart);

      const result = await validateCartAvailability("cart-1");

      expect(result.valid).toBe(true);
      expect(result.removedItems).toHaveLength(0);
    });
  });

  describe("mergeGuestCart", () => {
    it("should merge guest cart items into authenticated cart", async () => {
      const guestCart: Cart = {
        id: "guest_session-1",
        customerId: null,
        sessionId: "session-1",
        lastModified: "2024-01-15T10:00:00Z",
        expiresAt: null,
        items: [
          { id: "g-item-1", cartId: "guest_session-1", bookId: "book-1", quantity: 2 },
          { id: "g-item-2", cartId: "guest_session-1", bookId: "book-3", quantity: 1 },
        ],
      };
      (mockRedis.get as jest.Mock).mockResolvedValue(JSON.stringify(guestCart));

      const userCart = {
        id: "cart-1",
        customerId: "user-1",
        sessionId: null,
        lastModified: new Date(),
        expiresAt: new Date(),
        items: [{ id: "item-1", cartId: "cart-1", bookId: "book-1", quantity: 1 }],
      };
      (mockPrisma.cart.findFirst as jest.Mock).mockResolvedValue(userCart);
      (mockPrisma.cartItem.update as jest.Mock).mockResolvedValue({});
      (mockPrisma.cartItem.count as jest.Mock).mockResolvedValue(1);
      (mockPrisma.cartItem.create as jest.Mock).mockResolvedValue({});
      (mockPrisma.cart.update as jest.Mock).mockResolvedValue({});
      (mockRedis.del as jest.Mock).mockResolvedValue(1);

      const mergedCart = createMockPrismaCart();
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(mergedCart);

      await mergeGuestCart("session-1", "user-1");

      // Should sum quantities for duplicate book-1 (1 + 2 = 3)
      expect(mockPrisma.cartItem.update).toHaveBeenCalledWith({
        where: { id: "item-1" },
        data: { quantity: 3 },
      });
      // Should add new item book-3
      expect(mockPrisma.cartItem.create).toHaveBeenCalledWith({
        data: { cartId: "cart-1", bookId: "book-3", quantity: 1 },
      });
      // Should clear Redis
      expect(mockRedis.del).toHaveBeenCalledWith("guest_cart:session-1");
    });

    it("should return authenticated cart when guest cart is empty", async () => {
      const emptyGuestCart: Cart = {
        id: "guest_session-1",
        customerId: null,
        sessionId: "session-1",
        lastModified: "2024-01-15T10:00:00Z",
        expiresAt: null,
        items: [],
      };
      (mockRedis.get as jest.Mock).mockResolvedValue(JSON.stringify(emptyGuestCart));
      const userCart = createMockPrismaCart();
      (mockPrisma.cart.findFirst as jest.Mock).mockResolvedValue(userCart);

      const result = await mergeGuestCart("session-1", "user-1");

      expect(result.id).toBe("cart-1");
      expect(mockPrisma.cartItem.create).not.toHaveBeenCalled();
    });
  });

  describe("getCartTotal", () => {
    it("should calculate total as sum of (price × quantity)", () => {
      const cart: Cart = {
        id: "cart-1",
        customerId: "user-1",
        sessionId: null,
        lastModified: "2024-01-15T10:00:00Z",
        expiresAt: null,
        items: [
          {
            id: "item-1",
            cartId: "cart-1",
            bookId: "book-1",
            quantity: 2,
            book: {
              id: "book-1",
              title: "Book 1",
              author: "Author 1",
              isbn: "123",
              publisher: "Pub",
              publicationDate: "2024-01-01",
              pageCount: 100,
              genre: "Fiction",
              description: "",
              coverImageUrl: null,
              price: 19.99,
              stockQuantity: 10,
              availabilityStatus: "In Stock",
              createdAt: "2024-01-01T00:00:00Z",
              updatedAt: "2024-01-01T00:00:00Z",
            },
          },
          {
            id: "item-2",
            cartId: "cart-1",
            bookId: "book-2",
            quantity: 3,
            book: {
              id: "book-2",
              title: "Book 2",
              author: "Author 2",
              isbn: "456",
              publisher: "Pub",
              publicationDate: "2024-01-01",
              pageCount: 200,
              genre: "Fiction",
              description: "",
              coverImageUrl: null,
              price: 9.99,
              stockQuantity: 5,
              availabilityStatus: "In Stock",
              createdAt: "2024-01-01T00:00:00Z",
              updatedAt: "2024-01-01T00:00:00Z",
            },
          },
        ],
      };

      const total = getCartTotal(cart);

      // 19.99 * 2 + 9.99 * 3 = 39.98 + 29.97 = 69.95
      expect(total).toBe(69.95);
    });

    it("should return 0 for empty cart", () => {
      const cart: Cart = {
        id: "cart-1",
        customerId: "user-1",
        sessionId: null,
        lastModified: "2024-01-15T10:00:00Z",
        expiresAt: null,
        items: [],
      };

      expect(getCartTotal(cart)).toBe(0);
    });
  });
});
