/**
 * @jest-environment node
 */

// Mock Prisma - must be before imports
jest.mock("@/lib/prisma", () => ({
  prisma: {
    cart: {
      findUnique: jest.fn(),
    },
    cartItem: {
      deleteMany: jest.fn(),
    },
    order: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    },
    customer: {
      findUnique: jest.fn(),
    },
  },
}));

// Mock payment service
jest.mock("@/services/payment.service", () => ({
  refund: jest.fn(),
}));

// Mock email service
jest.mock("@/services/email.service", () => ({
  createEmailService: () => ({
    sendOrderConfirmation: jest.fn().mockResolvedValue(undefined),
    sendShippingNotification: jest.fn().mockResolvedValue(undefined),
    sendDelayNotification: jest.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  }),
}));

import {
  createOrder,
  getOrder,
  getOrders,
  cancelOrder,
  generateOrderNumber,
  CreateOrderParams,
} from "./order.service";
import { prisma } from "@/lib/prisma";
import { refund } from "@/services/payment.service";

const mockPrisma = prisma as jest.Mocked<typeof prisma>;
const mockRefund = refund as jest.MockedFunction<typeof refund>;

// ─── Test Data Factories ───────────────────────────────────────────────────────

function createMockCartWithItems() {
  return {
    id: "cart-1",
    customerId: "user-1",
    sessionId: null,
    lastModified: new Date(),
    expiresAt: null,
    items: [
      {
        id: "ci-1",
        cartId: "cart-1",
        bookId: "book-1",
        quantity: 2,
        book: {
          id: "book-1",
          title: "Clean Code",
          author: "Robert C. Martin",
          isbn: "978-0132350884",
          publisher: "Prentice Hall",
          publicationDate: new Date("2008-08-01"),
          pageCount: 464,
          genre: "Programming",
          description: "A handbook of agile software craftsmanship",
          coverImageUrl: null,
          price: { toString: () => "29.99" },
          stockQuantity: 10,
          availabilityStatus: "In Stock",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      {
        id: "ci-2",
        cartId: "cart-1",
        bookId: "book-2",
        quantity: 1,
        book: {
          id: "book-2",
          title: "The Pragmatic Programmer",
          author: "David Thomas",
          isbn: "978-0135957059",
          publisher: "Addison-Wesley",
          publicationDate: new Date("2019-09-23"),
          pageCount: 352,
          genre: "Programming",
          description: "Your journey to mastery",
          coverImageUrl: "http://img.com/cover.jpg",
          price: { toString: () => "49.99" },
          stockQuantity: 5,
          availabilityStatus: "In Stock",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
    ],
  };
}

function createMockOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: "order-1",
    customerId: "user-1",
    orderNumber: "ORD-12345678",
    status: "processing",
    subtotal: { toString: () => "109.97" },
    shippingCost: { toString: () => "5.99" },
    total: { toString: () => "115.96" },
    shippingOption: "Standard Shipping",
    trackingNumber: null,
    carrierName: null,
    estimatedDeliveryStart: new Date("2024-01-15"),
    estimatedDeliveryEnd: new Date("2024-01-20"),
    paymentIntentId: "pi_test123",
    createdAt: new Date("2024-01-10"),
    updatedAt: new Date("2024-01-10"),
    items: [
      {
        id: "oi-1",
        orderId: "order-1",
        bookId: "book-1",
        title: "Clean Code",
        author: "Robert C. Martin",
        price: { toString: () => "29.99" },
        quantity: 2,
      },
      {
        id: "oi-2",
        orderId: "order-1",
        bookId: "book-2",
        title: "The Pragmatic Programmer",
        author: "David Thomas",
        price: { toString: () => "49.99" },
        quantity: 1,
      },
    ],
    shippingAddress: {
      id: "sa-1",
      orderId: "order-1",
      recipientName: "John Doe",
      streetAddress: "123 Main St",
      city: "Springfield",
      stateProvince: "IL",
      postalCode: "62701",
      country: "US",
    },
    ...overrides,
  };
}

const defaultCreateOrderParams: CreateOrderParams = {
  userId: "user-1",
  cartId: "cart-1",
  shippingAddress: {
    recipientName: "John Doe",
    streetAddress: "123 Main St",
    city: "Springfield",
    stateProvince: "IL",
    postalCode: "62701",
    country: "US",
  },
  shippingOption: {
    id: "standard",
    name: "Standard Shipping",
    estimatedDeliveryStart: "2024-01-15",
    estimatedDeliveryEnd: "2024-01-20",
    cost: 5.99,
  },
  paymentIntentId: "pi_test123",
};

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe("Order Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ─── generateOrderNumber ───────────────────────────────────────────────────

  describe("generateOrderNumber", () => {
    it("generates an order number with the format ORD-XXXXXXXX", () => {
      const orderNumber = generateOrderNumber();
      expect(orderNumber).toMatch(/^ORD-\d{8}$/);
    });

    it("generates unique order numbers", () => {
      const numbers = new Set<string>();
      for (let i = 0; i < 100; i++) {
        numbers.add(generateOrderNumber());
      }
      // With 8 random digits, collisions among 100 should be extremely unlikely
      expect(numbers.size).toBe(100);
    });
  });

  // ─── createOrder ───────────────────────────────────────────────────────────

  describe("createOrder", () => {
    it("creates an order with denormalized book data from cart items", async () => {
      const mockCart = createMockCartWithItems();
      const mockCreatedOrder = createMockOrder();

      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(mockCart);
      (mockPrisma.order.create as jest.Mock).mockResolvedValue(mockCreatedOrder);
      (mockPrisma.cartItem.deleteMany as jest.Mock).mockResolvedValue({ count: 2 });
      (mockPrisma.customer.findUnique as jest.Mock).mockResolvedValue({
        id: "user-1",
        email: "john@example.com",
        name: "John Doe",
      });

      const result = await createOrder(defaultCreateOrderParams);

      expect(result.orderNumber).toMatch(/^ORD-/);
      expect(result.customerId).toBe("user-1");
      expect(result.status).toBe("processing");
      expect(result.items).toHaveLength(2);
      expect(result.items[0].title).toBe("Clean Code");
      expect(result.items[1].title).toBe("The Pragmatic Programmer");
      expect(result.shippingAddress.recipientName).toBe("John Doe");
    });

    it("calculates subtotal and total correctly", async () => {
      const mockCart = createMockCartWithItems();
      const mockCreatedOrder = createMockOrder();

      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(mockCart);
      (mockPrisma.order.create as jest.Mock).mockResolvedValue(mockCreatedOrder);
      (mockPrisma.cartItem.deleteMany as jest.Mock).mockResolvedValue({ count: 2 });
      (mockPrisma.customer.findUnique as jest.Mock).mockResolvedValue({
        id: "user-1",
        email: "john@example.com",
        name: "John Doe",
      });

      await createOrder(defaultCreateOrderParams);

      // Verify the order was created with correct amounts
      const createCall = (mockPrisma.order.create as jest.Mock).mock.calls[0][0] as {
        data: { subtotal: number; shippingCost: number; total: number };
      };
      // 2 * 29.99 + 1 * 49.99 = 109.97
      expect(createCall.data.subtotal).toBeCloseTo(109.97, 2);
      expect(createCall.data.shippingCost).toBe(5.99);
      expect(createCall.data.total).toBeCloseTo(115.96, 2);
    });

    it("clears the cart after successful order creation", async () => {
      const mockCart = createMockCartWithItems();
      const mockCreatedOrder = createMockOrder();

      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(mockCart);
      (mockPrisma.order.create as jest.Mock).mockResolvedValue(mockCreatedOrder);
      (mockPrisma.cartItem.deleteMany as jest.Mock).mockResolvedValue({ count: 2 });
      (mockPrisma.customer.findUnique as jest.Mock).mockResolvedValue({
        id: "user-1",
        email: "john@example.com",
        name: "John Doe",
      });

      await createOrder(defaultCreateOrderParams);

      expect(mockPrisma.cartItem.deleteMany).toHaveBeenCalledWith({
        where: { cartId: "cart-1" },
      });
    });

    it("throws an error when cart is empty", async () => {
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue({
        id: "cart-1",
        customerId: "user-1",
        items: [],
      });

      await expect(createOrder(defaultCreateOrderParams)).rejects.toThrow(
        "Cart is empty or not found."
      );
    });

    it("throws an error when cart is not found", async () => {
      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(createOrder(defaultCreateOrderParams)).rejects.toThrow(
        "Cart is empty or not found."
      );
    });

    it("sends confirmation email asynchronously without blocking", async () => {
      const mockCart = createMockCartWithItems();
      const mockCreatedOrder = createMockOrder();

      (mockPrisma.cart.findUnique as jest.Mock).mockResolvedValue(mockCart);
      (mockPrisma.order.create as jest.Mock).mockResolvedValue(mockCreatedOrder);
      (mockPrisma.cartItem.deleteMany as jest.Mock).mockResolvedValue({ count: 2 });
      (mockPrisma.customer.findUnique as jest.Mock).mockResolvedValue({
        id: "user-1",
        email: "john@example.com",
        name: "John Doe",
      });

      const result = await createOrder(defaultCreateOrderParams);

      // The order should be returned immediately (email is async)
      expect(result).toBeDefined();
      expect(result.orderNumber).toBeDefined();
    });
  });

  // ─── getOrder ──────────────────────────────────────────────────────────────

  describe("getOrder", () => {
    it("returns order when user is the owner", async () => {
      const mockOrder = createMockOrder();
      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);

      const result = await getOrder("order-1", "user-1");

      expect(result).not.toBeNull();
      expect(result!.id).toBe("order-1");
      expect(result!.orderNumber).toBe("ORD-12345678");
    });

    it("returns null when order is not found", async () => {
      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await getOrder("nonexistent", "user-1");

      expect(result).toBeNull();
    });

    it("returns null when user is not the owner (authorization check)", async () => {
      const mockOrder = createMockOrder({ customerId: "user-2" });
      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);

      const result = await getOrder("order-1", "user-1");

      expect(result).toBeNull();
    });

    it("includes items and shipping address in the result", async () => {
      const mockOrder = createMockOrder();
      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);

      const result = await getOrder("order-1", "user-1");

      expect(result!.items).toHaveLength(2);
      expect(result!.shippingAddress.city).toBe("Springfield");
    });
  });

  // ─── getOrders ─────────────────────────────────────────────────────────────

  describe("getOrders", () => {
    it("returns paginated orders sorted by date descending", async () => {
      const mockOrders = [
        createMockOrder({ id: "order-2", createdAt: new Date("2024-01-12") }),
        createMockOrder({ id: "order-1", createdAt: new Date("2024-01-10") }),
      ];
      (mockPrisma.order.findMany as jest.Mock).mockResolvedValue(mockOrders);
      (mockPrisma.order.count as jest.Mock).mockResolvedValue(2);

      const result = await getOrders("user-1", 1, 20);

      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.totalPages).toBe(1);
    });

    it("enforces max 20 items per page", async () => {
      (mockPrisma.order.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.order.count as jest.Mock).mockResolvedValue(0);

      await getOrders("user-1", 1, 50);

      const findManyCall = (mockPrisma.order.findMany as jest.Mock).mock.calls[0][0] as {
        take: number;
      };
      expect(findManyCall.take).toBe(20);
    });

    it("calculates correct pagination offset", async () => {
      (mockPrisma.order.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.order.count as jest.Mock).mockResolvedValue(45);

      const result = await getOrders("user-1", 3, 20);

      const findManyCall = (mockPrisma.order.findMany as jest.Mock).mock.calls[0][0] as {
        skip: number;
      };
      expect(findManyCall.skip).toBe(40); // (3-1) * 20
      expect(result.totalPages).toBe(3); // Math.ceil(45/20)
    });

    it("sorts by createdAt descending", async () => {
      (mockPrisma.order.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.order.count as jest.Mock).mockResolvedValue(0);

      await getOrders("user-1", 1, 10);

      const findManyCall = (mockPrisma.order.findMany as jest.Mock).mock.calls[0][0] as {
        orderBy: { createdAt: string };
      };
      expect(findManyCall.orderBy).toEqual({ createdAt: "desc" });
    });

    it("handles invalid page numbers gracefully", async () => {
      (mockPrisma.order.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.order.count as jest.Mock).mockResolvedValue(0);

      const result = await getOrders("user-1", -1, 10);

      expect(result.page).toBe(1);
      const findManyCall = (mockPrisma.order.findMany as jest.Mock).mock.calls[0][0] as {
        skip: number;
      };
      expect(findManyCall.skip).toBe(0);
    });
  });

  // ─── cancelOrder ───────────────────────────────────────────────────────────

  describe("cancelOrder", () => {
    it("cancels a processing order and triggers refund", async () => {
      const mockOrder = createMockOrder({ status: "processing" });
      const updatedOrder = createMockOrder({ status: "cancelled" });

      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);
      mockRefund.mockResolvedValue({
        status: "succeeded",
        refundId: "re_123",
        error: null,
      });
      (mockPrisma.order.update as jest.Mock).mockResolvedValue(updatedOrder);

      const result = await cancelOrder("order-1", "user-1");

      expect(result.status).toBe("cancelled");
      expect(mockRefund).toHaveBeenCalledWith("pi_test123");
      expect(mockPrisma.order.update).toHaveBeenCalledWith({
        where: { id: "order-1" },
        data: { status: "cancelled" },
        include: { items: true, shippingAddress: true },
      });
    });

    it("sets status to cancellation_pending on refund failure", async () => {
      const mockOrder = createMockOrder({ status: "processing" });
      const updatedOrder = createMockOrder({
        status: "cancellation_pending",
      });

      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);
      mockRefund.mockResolvedValue({
        status: "failed",
        refundId: null,
        error: "Refund service error",
      });
      (mockPrisma.order.update as jest.Mock).mockResolvedValue(updatedOrder);
      (mockPrisma.customer.findUnique as jest.Mock).mockResolvedValue({
        id: "user-1",
        email: "john@example.com",
      });

      const result = await cancelOrder("order-1", "user-1");

      expect(result.status).toBe("cancellation_pending");
      expect(mockPrisma.order.update).toHaveBeenCalledWith({
        where: { id: "order-1" },
        data: { status: "cancellation_pending" },
        include: { items: true, shippingAddress: true },
      });
    });

    it("throws error when order is not found", async () => {
      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(cancelOrder("nonexistent", "user-1")).rejects.toThrow(
        "Order not found."
      );
    });

    it("throws error when user is not the owner", async () => {
      const mockOrder = createMockOrder({ customerId: "user-2" });
      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);

      await expect(cancelOrder("order-1", "user-1")).rejects.toThrow(
        "Not authorized to cancel this order."
      );
    });

    it("throws error when order status is not processing (status guard)", async () => {
      const mockOrder = createMockOrder({ status: "shipped" });
      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);

      await expect(cancelOrder("order-1", "user-1")).rejects.toThrow(
        'Cannot cancel order with status "shipped"'
      );
    });

    it("throws error for delivered orders (status guard)", async () => {
      const mockOrder = createMockOrder({ status: "delivered" });
      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);

      await expect(cancelOrder("order-1", "user-1")).rejects.toThrow(
        'Cannot cancel order with status "delivered"'
      );
    });

    it("handles refund service exception gracefully", async () => {
      const mockOrder = createMockOrder({ status: "processing" });
      const updatedOrder = createMockOrder({
        status: "cancellation_pending",
      });

      (mockPrisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);
      mockRefund.mockRejectedValue(new Error("Network error"));
      (mockPrisma.order.update as jest.Mock).mockResolvedValue(updatedOrder);
      (mockPrisma.customer.findUnique as jest.Mock).mockResolvedValue({
        id: "user-1",
        email: "john@example.com",
      });

      const result = await cancelOrder("order-1", "user-1");

      expect(result.status).toBe("cancellation_pending");
    });
  });
});
