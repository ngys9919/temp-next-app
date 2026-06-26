import { prisma } from "@/lib/prisma";
import { refund, RefundResult } from "@/services/payment.service";
import {
  createEmailService,
  EmailService,
  OrderConfirmationParams,
} from "@/services/email.service";
import { ShippingOption } from "@/services/shipping.service";
import { Order, OrderStatus } from "@/types";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface AddressInput {
  recipientName: string;
  streetAddress: string;
  city: string;
  stateProvince: string;
  postalCode: string;
  country: string;
}

export interface CreateOrderParams {
  userId: string;
  cartId: string;
  shippingAddress: AddressInput;
  shippingOption: ShippingOption;
  paymentIntentId: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ─── Email Service Instance ────────────────────────────────────────────────────

let _emailService: EmailService | null = null;

function getEmailService(): EmailService {
  if (!_emailService) {
    _emailService = createEmailService();
  }
  return _emailService;
}

/**
 * Injects a custom email service (used for testing).
 */
export function _setEmailService(service: EmailService | null): void {
  _emailService = service;
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Generates a unique order number in the format "ORD-" + 8 random digits.
 */
export function generateOrderNumber(): string {
  const digits = Math.floor(10000000 + Math.random() * 90000000).toString();
  return `ORD-${digits}`;
}

/**
 * Maps a Prisma order record to the Order type.
 */
function mapPrismaOrderToOrder(prismaOrder: {
  id: string;
  customerId: string;
  orderNumber: string;
  status: string;
  subtotal: { toString(): string } | number;
  shippingCost: { toString(): string } | number;
  total: { toString(): string } | number;
  shippingOption: string | null;
  trackingNumber: string | null;
  carrierName: string | null;
  estimatedDeliveryStart: Date | null;
  estimatedDeliveryEnd: Date | null;
  paymentIntentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  items: Array<{
    id: string;
    orderId: string;
    bookId: string;
    title: string;
    author: string;
    price: { toString(): string } | number;
    quantity: number;
  }>;
  shippingAddress: {
    id: string;
    orderId: string;
    recipientName: string;
    streetAddress: string;
    city: string;
    stateProvince: string;
    postalCode: string;
    country: string;
  } | null;
}): Order {
  return {
    id: prismaOrder.id,
    customerId: prismaOrder.customerId,
    orderNumber: prismaOrder.orderNumber,
    status: prismaOrder.status as OrderStatus,
    subtotal: Number(prismaOrder.subtotal),
    shippingCost: Number(prismaOrder.shippingCost),
    total: Number(prismaOrder.total),
    shippingOption: prismaOrder.shippingOption ?? "",
    trackingNumber: prismaOrder.trackingNumber,
    carrierName: prismaOrder.carrierName,
    estimatedDeliveryStart: prismaOrder.estimatedDeliveryStart
      ? prismaOrder.estimatedDeliveryStart.toISOString().split("T")[0]
      : null,
    estimatedDeliveryEnd: prismaOrder.estimatedDeliveryEnd
      ? prismaOrder.estimatedDeliveryEnd.toISOString().split("T")[0]
      : null,
    paymentIntentId: prismaOrder.paymentIntentId ?? "",
    createdAt: prismaOrder.createdAt.toISOString(),
    updatedAt: prismaOrder.updatedAt.toISOString(),
    items: prismaOrder.items.map((item) => ({
      id: item.id,
      orderId: item.orderId,
      bookId: item.bookId,
      title: item.title,
      author: item.author,
      price: Number(item.price),
      quantity: item.quantity,
    })),
    shippingAddress: prismaOrder.shippingAddress
      ? {
          id: prismaOrder.shippingAddress.id,
          recipientName: prismaOrder.shippingAddress.recipientName,
          streetAddress: prismaOrder.shippingAddress.streetAddress,
          city: prismaOrder.shippingAddress.city,
          stateProvince: prismaOrder.shippingAddress.stateProvince,
          postalCode: prismaOrder.shippingAddress.postalCode,
          country: prismaOrder.shippingAddress.country,
        }
      : {
          id: "",
          recipientName: "",
          streetAddress: "",
          city: "",
          stateProvince: "",
          postalCode: "",
          country: "",
        },
  };
}

// ─── Order Service Functions ───────────────────────────────────────────────────

/**
 * Creates a new order from the customer's cart.
 *
 * - Generates a unique order number (format: "ORD-" + 8 digits)
 * - Fetches cart items with book data and creates denormalized OrderItems
 * - Creates a ShippingAddress record linked to the order
 * - Calculates subtotal from items, total = subtotal + shippingCost
 * - Clears the cart after successful order creation
 * - Sends confirmation email asynchronously (does not block order creation)
 *
 * @param params - Order creation parameters
 * @returns The created order
 * @throws Error if cart is empty or not found
 */
export async function createOrder(params: CreateOrderParams): Promise<Order> {
  const { userId, cartId, shippingAddress, shippingOption, paymentIntentId } =
    params;

  // Fetch cart with items
  const cart = await prisma.cart.findUnique({
    where: { id: cartId },
    include: {
      items: {
        include: { book: true },
      },
    },
  });

  if (!cart || cart.items.length === 0) {
    throw new Error("Cart is empty or not found.");
  }

  // Calculate subtotal from cart items
  const subtotal = cart.items.reduce((sum, item) => {
    return sum + Number(item.book.price) * item.quantity;
  }, 0);

  const shippingCost = shippingOption.cost;
  const total = subtotal + shippingCost;

  // Generate unique order number
  const orderNumber = generateOrderNumber();

  // Create order, order items, and shipping address in a transaction
  const order = await prisma.order.create({
    data: {
      customerId: userId,
      orderNumber,
      status: "processing",
      subtotal,
      shippingCost,
      total,
      shippingOption: shippingOption.name,
      paymentIntentId,
      estimatedDeliveryStart: new Date(shippingOption.estimatedDeliveryStart),
      estimatedDeliveryEnd: new Date(shippingOption.estimatedDeliveryEnd),
      items: {
        create: cart.items.map((cartItem) => ({
          bookId: cartItem.bookId,
          title: cartItem.book.title,
          author: cartItem.book.author,
          price: Number(cartItem.book.price),
          quantity: cartItem.quantity,
        })),
      },
      shippingAddress: {
        create: {
          recipientName: shippingAddress.recipientName,
          streetAddress: shippingAddress.streetAddress,
          city: shippingAddress.city,
          stateProvince: shippingAddress.stateProvince,
          postalCode: shippingAddress.postalCode,
          country: shippingAddress.country,
        },
      },
    },
    include: {
      items: true,
      shippingAddress: true,
    },
  });

  // Clear the cart after successful order creation
  await prisma.cartItem.deleteMany({ where: { cartId } });

  // Send confirmation email asynchronously (don't block order creation)
  sendOrderConfirmationEmail(userId, order as Parameters<typeof mapPrismaOrderToOrder>[0]).catch(
    (err) => {
      console.error("Failed to send order confirmation email:", err);
    }
  );

  return mapPrismaOrderToOrder(
    order as Parameters<typeof mapPrismaOrderToOrder>[0]
  );
}

/**
 * Sends an order confirmation email asynchronously.
 * Called after order creation - must complete within 60 seconds per requirement.
 */
async function sendOrderConfirmationEmail(
  userId: string,
  order: Parameters<typeof mapPrismaOrderToOrder>[0]
): Promise<void> {
  const customer = await prisma.customer.findUnique({
    where: { id: userId },
  });

  if (!customer) return;

  const emailService = getEmailService();

  const emailParams: OrderConfirmationParams = {
    email: customer.email,
    orderNumber: order.orderNumber,
    items: order.items.map((item) => ({
      title: item.title,
      quantity: item.quantity,
      price: Number(item.price),
    })),
    total: Number(order.total),
    estimatedDeliveryStart: order.estimatedDeliveryStart
      ? order.estimatedDeliveryStart.toISOString().split("T")[0]
      : "",
    estimatedDeliveryEnd: order.estimatedDeliveryEnd
      ? order.estimatedDeliveryEnd.toISOString().split("T")[0]
      : "",
  };

  await emailService.sendOrderConfirmation(emailParams);
}

/**
 * Fetches an order by ID with authorization check.
 * A customer can only see their own orders.
 *
 * @param orderId - The order ID to fetch
 * @param userId - The ID of the requesting user
 * @returns The order if found and authorized, null otherwise
 */
export async function getOrder(
  orderId: string,
  userId: string
): Promise<Order | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      shippingAddress: true,
    },
  });

  if (!order) {
    return null;
  }

  // Authorization check: customer can only see own orders
  if (order.customerId !== userId) {
    return null;
  }

  return mapPrismaOrderToOrder(
    order as Parameters<typeof mapPrismaOrderToOrder>[0]
  );
}

/**
 * Fetches paginated order list for a customer, sorted by date descending.
 * Maximum 20 orders per page.
 *
 * @param userId - The customer's ID
 * @param page - Page number (1-based)
 * @param limit - Items per page (max 20)
 * @returns Paginated result with orders
 */
export async function getOrders(
  userId: string,
  page: number = 1,
  limit: number = 20
): Promise<PaginatedResult<Order>> {
  // Enforce max 20 per page
  const effectiveLimit = Math.min(Math.max(1, limit), 20);
  const effectivePage = Math.max(1, page);
  const skip = (effectivePage - 1) * effectiveLimit;

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where: { customerId: userId },
      include: {
        items: true,
        shippingAddress: true,
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: effectiveLimit,
    }),
    prisma.order.count({ where: { customerId: userId } }),
  ]);

  const totalPages = Math.ceil(total / effectiveLimit);

  return {
    data: orders.map((order) =>
      mapPrismaOrderToOrder(
        order as Parameters<typeof mapPrismaOrderToOrder>[0]
      )
    ),
    total,
    page: effectivePage,
    limit: effectiveLimit,
    totalPages,
  };
}

/**
 * Cancels an order.
 *
 * - Verifies ownership (customerId === userId)
 * - Verifies status is "processing" (rejects otherwise)
 * - Calls refund from payment service
 * - On refund success: updates status to "cancelled"
 * - On refund failure: updates status to "cancellation_pending", notifies customer
 *
 * @param orderId - The order ID to cancel
 * @param userId - The requesting user's ID
 * @returns The updated order
 * @throws Error if order not found, not authorized, or not in cancellable status
 */
export async function cancelOrder(
  orderId: string,
  userId: string
): Promise<Order> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      shippingAddress: true,
    },
  });

  if (!order) {
    throw new Error("Order not found.");
  }

  // Authorization check
  if (order.customerId !== userId) {
    throw new Error("Not authorized to cancel this order.");
  }

  // Status guard: only "processing" orders can be cancelled
  if (order.status !== "processing") {
    throw new Error(
      `Cannot cancel order with status "${order.status}". Only orders with status "processing" can be cancelled.`
    );
  }

  // Attempt refund
  let refundResult: RefundResult;
  try {
    refundResult = await refund(order.paymentIntentId ?? "");
  } catch {
    // Refund call threw an exception - treat as failure
    refundResult = {
      status: "failed",
      refundId: null,
      error: "Refund service unavailable.",
    };
  }

  let newStatus: OrderStatus;

  if (refundResult.status === "succeeded") {
    newStatus = "cancelled";
  } else {
    // Refund failed or pending - set to cancellation_pending
    newStatus = "cancellation_pending";

    // Notify customer about refund failure asynchronously
    notifyRefundFailure(userId, order.orderNumber).catch((err) => {
      console.error("Failed to send refund failure notification:", err);
    });
  }

  // Update order status
  const updatedOrder = await prisma.order.update({
    where: { id: orderId },
    data: { status: newStatus },
    include: {
      items: true,
      shippingAddress: true,
    },
  });

  return mapPrismaOrderToOrder(
    updatedOrder as Parameters<typeof mapPrismaOrderToOrder>[0]
  );
}

/**
 * Notifies the customer that a refund could not be processed.
 */
async function notifyRefundFailure(
  userId: string,
  orderNumber: string
): Promise<void> {
  const customer = await prisma.customer.findUnique({
    where: { id: userId },
  });

  if (!customer) return;

  const emailService = getEmailService();

  // Use delay notification as a general notification mechanism
  await emailService.sendDelayNotification({
    email: customer.email,
    orderNumber,
    newEstimatedDeliveryDate:
      "Refund could not be processed. Please contact support.",
  });
}

/**
 * Sends a shipping notification email when an order is shipped.
 * Must be sent within 30 minutes of shipment confirmation per requirement.
 *
 * @param orderId - The order ID that was shipped
 * @param trackingNumber - The shipment tracking number
 * @param carrier - The shipping carrier name
 * @param estimatedDeliveryDate - Estimated delivery date string
 */
export async function sendShippingNotification(
  orderId: string,
  trackingNumber: string,
  carrier: string,
  estimatedDeliveryDate: string
): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { customer: true },
  });

  if (!order || !order.customer) return;

  const emailService = getEmailService();

  await emailService.sendShippingNotification({
    email: order.customer.email,
    orderNumber: order.orderNumber,
    trackingNumber,
    carrier,
    estimatedDeliveryDate,
  });
}
