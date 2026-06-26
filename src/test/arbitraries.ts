import * as fc from "fast-check";
import {
  Book,
  Cart,
  CartItem,
  Order,
  OrderItem,
  Customer,
  Address,
  AvailabilityStatus,
  OrderStatus,
} from "@/types";

const uuidArbitrary = fc.uuid();

const isoDateArbitrary = fc
  .integer({
    min: new Date("2000-01-01").getTime(),
    max: new Date("2030-12-31").getTime(),
  })
  .map((ts) => new Date(ts).toISOString());

const dateStringArbitrary = fc
  .integer({
    min: new Date("2000-01-01").getTime(),
    max: new Date("2030-12-31").getTime(),
  })
  .map((ts) => new Date(ts).toISOString().split("T")[0]);

const priceArbitrary = fc
  .integer({ min: 1, max: 99999 })
  .map((cents) => Number((cents / 100).toFixed(2)));

const availabilityStatusArbitrary: fc.Arbitrary<AvailabilityStatus> =
  fc.constantFrom("In Stock", "Out of Stock", "Pre-order");

const orderStatusArbitrary: fc.Arbitrary<OrderStatus> = fc.constantFrom(
  "processing",
  "shipped",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "cancellation_pending",
  "delayed"
);

export const addressArbitrary: fc.Arbitrary<Address> = fc.record({
  id: uuidArbitrary,
  customerId: uuidArbitrary,
  recipientName: fc.string({ minLength: 1, maxLength: 100 }),
  streetAddress: fc.string({ minLength: 1, maxLength: 200 }),
  city: fc.string({ minLength: 1, maxLength: 100 }),
  stateProvince: fc.string({ minLength: 1, maxLength: 100 }),
  postalCode: fc.stringMatching(/^[A-Z0-9]{3,10}$/),
  country: fc.constantFrom("US", "CA", "GB", "AU", "DE", "FR"),
  isDefault: fc.boolean(),
});

export const bookArbitrary: fc.Arbitrary<Book> = fc
  .record({
    id: uuidArbitrary,
    title: fc.string({ minLength: 1, maxLength: 200 }),
    author: fc.string({ minLength: 1, maxLength: 150 }),
    isbn: fc.stringMatching(/^978-[0-9]-[0-9]{6}-[0-9]-[0-9]$/),
    publisher: fc.string({ minLength: 1, maxLength: 100 }),
    publicationDate: dateStringArbitrary,
    pageCount: fc.integer({ min: 1, max: 2000 }),
    genre: fc.constantFrom(
      "Fiction",
      "Non-Fiction",
      "Science Fiction",
      "Mystery",
      "Romance",
      "Biography",
      "History",
      "Self-Help"
    ),
    description: fc.string({ minLength: 0, maxLength: 1000 }),
    coverImageUrl: fc.option(
      fc.webUrl().map((url) => `${url}/cover.jpg`),
      { nil: null }
    ),
    price: priceArbitrary,
    stockQuantity: fc.integer({ min: 0, max: 1000 }),
    availabilityStatus: availabilityStatusArbitrary,
    createdAt: isoDateArbitrary,
    updatedAt: isoDateArbitrary,
  })
  .map((book) => ({
    ...book,
    availabilityStatus:
      book.stockQuantity > 0
        ? ("In Stock" as AvailabilityStatus)
        : ("Out of Stock" as AvailabilityStatus),
  }));

const cartItemArbitrary: fc.Arbitrary<CartItem> = fc.record({
  id: uuidArbitrary,
  cartId: uuidArbitrary,
  bookId: uuidArbitrary,
  quantity: fc.integer({ min: 1, max: 99 }),
});

export const cartArbitrary: fc.Arbitrary<Cart> = fc.record({
  id: uuidArbitrary,
  customerId: fc.option(uuidArbitrary, { nil: null }),
  sessionId: fc.option(uuidArbitrary, { nil: null }),
  lastModified: isoDateArbitrary,
  expiresAt: fc.option(isoDateArbitrary, { nil: null }),
  items: fc.array(cartItemArbitrary, { minLength: 0, maxLength: 50 }),
});

const orderItemArbitrary: fc.Arbitrary<OrderItem> = fc.record({
  id: uuidArbitrary,
  orderId: uuidArbitrary,
  bookId: uuidArbitrary,
  title: fc.string({ minLength: 1, maxLength: 200 }),
  author: fc.string({ minLength: 1, maxLength: 150 }),
  price: priceArbitrary,
  quantity: fc.integer({ min: 1, max: 99 }),
});

export const orderArbitrary: fc.Arbitrary<Order> = fc
  .record({
    id: uuidArbitrary,
    customerId: uuidArbitrary,
    orderNumber: fc
      .integer({ min: 1, max: 99999999 })
      .map((n) => `ORD-${String(n).padStart(8, "0")}`),
    status: orderStatusArbitrary,
    shippingCost: priceArbitrary,
    shippingOption: fc.constantFrom("standard", "expedited"),
    trackingNumber: fc.option(
      fc.stringMatching(/^[0-9a-f]{10,20}$/),
      { nil: null }
    ),
    carrierName: fc.option(fc.constantFrom("UPS", "FedEx", "USPS", "DHL"), {
      nil: null,
    }),
    estimatedDeliveryStart: fc.option(dateStringArbitrary, { nil: null }),
    estimatedDeliveryEnd: fc.option(dateStringArbitrary, { nil: null }),
    paymentIntentId: fc
      .stringMatching(/^[0-9a-f]{20,30}$/)
      .map((s) => `pi_${s}`),
    createdAt: isoDateArbitrary,
    updatedAt: isoDateArbitrary,
    items: fc.array(orderItemArbitrary, { minLength: 1, maxLength: 20 }),
    shippingAddress: fc.record({
      id: uuidArbitrary,
      recipientName: fc.string({ minLength: 1, maxLength: 100 }),
      streetAddress: fc.string({ minLength: 1, maxLength: 200 }),
      city: fc.string({ minLength: 1, maxLength: 100 }),
      stateProvince: fc.string({ minLength: 1, maxLength: 100 }),
      postalCode: fc.stringMatching(/^[A-Z0-9]{3,10}$/),
      country: fc.constantFrom("US", "CA", "GB", "AU", "DE", "FR"),
    }),
  })
  .map((order) => {
    const subtotal = order.items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    return {
      ...order,
      subtotal: Number(subtotal.toFixed(2)),
      total: Number((subtotal + order.shippingCost).toFixed(2)),
    };
  });

export const customerArbitrary: fc.Arbitrary<Customer> = fc.record({
  id: uuidArbitrary,
  email: fc.emailAddress(),
  name: fc.string({ minLength: 1, maxLength: 100 }),
  createdAt: isoDateArbitrary,
  updatedAt: isoDateArbitrary,
  failedLoginAttempts: fc.integer({ min: 0, max: 5 }),
  lockedUntil: fc.option(isoDateArbitrary, { nil: null }),
});
