export type AvailabilityStatus = "In Stock" | "Out of Stock" | "Pre-order";

export type OrderStatus =
  | "processing"
  | "shipped"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "cancellation_pending"
  | "delayed";

export interface Book {
  id: string;
  title: string;
  author: string;
  isbn: string;
  publisher: string;
  publicationDate: string;
  pageCount: number;
  genre: string;
  description: string;
  coverImageUrl: string | null;
  price: number;
  stockQuantity: number;
  availabilityStatus: AvailabilityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface Address {
  id: string;
  customerId: string;
  recipientName: string;
  streetAddress: string;
  city: string;
  stateProvince: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface Customer {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  failedLoginAttempts: number;
  lockedUntil: string | null;
}

export interface CartItem {
  id: string;
  cartId: string;
  bookId: string;
  quantity: number;
  book?: Book;
}

export interface Cart {
  id: string;
  customerId: string | null;
  sessionId: string | null;
  lastModified: string;
  expiresAt: string | null;
  items: CartItem[];
}

export interface CartValidationResult {
  valid: boolean;
  removedItems: CartItem[];
  cart: Cart;
}

export interface CartOperationResult {
  cart: Cart;
  notification?: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  bookId: string;
  title: string;
  author: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  customerId: string;
  orderNumber: string;
  status: OrderStatus;
  subtotal: number;
  shippingCost: number;
  total: number;
  shippingOption: string;
  trackingNumber: string | null;
  carrierName: string | null;
  estimatedDeliveryStart: string | null;
  estimatedDeliveryEnd: string | null;
  paymentIntentId: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
  shippingAddress: Omit<Address, "customerId" | "isDefault">;
}
