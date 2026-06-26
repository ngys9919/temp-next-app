import {
  Book,
  Cart,
  CartItem,
  Order,
  OrderItem,
  Customer,
  Address,
  OrderStatus,
} from "@/types";

let counter = 0;
function nextId(): string {
  counter++;
  return `test-id-${counter}`;
}

export function createBook(overrides?: Partial<Book>): Book {
  const id = nextId();
  return {
    id,
    title: `Book Title ${id}`,
    author: `Author ${id}`,
    isbn: `978-0-${String(counter).padStart(6, "0")}-0-0`,
    publisher: "Test Publisher",
    publicationDate: "2024-01-15",
    pageCount: 320,
    genre: "Fiction",
    description: `A compelling story about ${id}.`,
    coverImageUrl: `https://example.com/covers/${id}.jpg`,
    price: 19.99,
    stockQuantity: 10,
    availabilityStatus: "In Stock",
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

export function createCartItem(overrides?: Partial<CartItem>): CartItem {
  const id = nextId();
  return {
    id,
    cartId: "cart-1",
    bookId: nextId(),
    quantity: 1,
    ...overrides,
  };
}

export function createCart(overrides?: Partial<Cart>): Cart {
  const id = nextId();
  const items = overrides?.items ?? [createCartItem(), createCartItem()];
  return {
    id,
    customerId: nextId(),
    sessionId: null,
    lastModified: "2024-01-15T10:00:00Z",
    expiresAt: null,
    items,
    ...overrides,
  };
}

export function createOrderItem(overrides?: Partial<OrderItem>): OrderItem {
  const id = nextId();
  return {
    id,
    orderId: "order-1",
    bookId: nextId(),
    title: `Book Title ${id}`,
    author: `Author ${id}`,
    price: 19.99,
    quantity: 1,
    ...overrides,
  };
}

export function createOrder(overrides?: Partial<Order>): Order {
  const id = nextId();
  const items = overrides?.items ?? [createOrderItem(), createOrderItem()];
  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const shippingCost = overrides?.shippingCost ?? 5.99;
  return {
    id,
    customerId: nextId(),
    orderNumber: `ORD-${String(counter).padStart(8, "0")}`,
    status: "processing" as OrderStatus,
    subtotal,
    shippingCost,
    total: subtotal + shippingCost,
    shippingOption: "standard",
    trackingNumber: null,
    carrierName: null,
    estimatedDeliveryStart: "2024-01-20",
    estimatedDeliveryEnd: "2024-01-25",
    paymentIntentId: `pi_${id}`,
    createdAt: "2024-01-15T10:00:00Z",
    updatedAt: "2024-01-15T10:00:00Z",
    items,
    shippingAddress: {
      id: nextId(),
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

export function createCustomer(overrides?: Partial<Customer>): Customer {
  const id = nextId();
  return {
    id,
    email: `customer-${counter}@example.com`,
    name: `Customer ${counter}`,
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
    failedLoginAttempts: 0,
    lockedUntil: null,
    ...overrides,
  };
}

export function createAddress(overrides?: Partial<Address>): Address {
  const id = nextId();
  return {
    id,
    customerId: nextId(),
    recipientName: "Jane Doe",
    streetAddress: "456 Oak Ave",
    city: "Portland",
    stateProvince: "OR",
    postalCode: "97201",
    country: "US",
    isDefault: false,
    ...overrides,
  };
}
