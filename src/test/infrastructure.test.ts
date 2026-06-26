import * as fc from "fast-check";
import {
  createBook,
  createCart,
  createOrder,
  createCustomer,
  createAddress,
} from "./factories";
import {
  bookArbitrary,
  cartArbitrary,
  orderArbitrary,
  customerArbitrary,
  addressArbitrary,
} from "./arbitraries";

describe("Test factories", () => {
  it("creates a book with default values", () => {
    const book = createBook();
    expect(book.title).toBeDefined();
    expect(book.price).toBe(19.99);
    expect(book.availabilityStatus).toBe("In Stock");
  });

  it("creates a book with overrides", () => {
    const book = createBook({ title: "Custom Title", price: 9.99 });
    expect(book.title).toBe("Custom Title");
    expect(book.price).toBe(9.99);
  });

  it("creates a cart with items", () => {
    const cart = createCart();
    expect(cart.items.length).toBeGreaterThan(0);
    expect(cart.customerId).toBeDefined();
  });

  it("creates an order with computed total", () => {
    const order = createOrder();
    expect(order.items.length).toBeGreaterThan(0);
    expect(order.orderNumber).toMatch(/^ORD-/);
    expect(order.status).toBe("processing");
  });

  it("creates a customer", () => {
    const customer = createCustomer();
    expect(customer.email).toContain("@");
    expect(customer.failedLoginAttempts).toBe(0);
  });

  it("creates an address", () => {
    const address = createAddress();
    expect(address.recipientName).toBeDefined();
    expect(address.country).toBe("US");
  });
});

describe("fast-check arbitraries", () => {
  it("generates valid books", () => {
    fc.assert(
      fc.property(bookArbitrary, (book) => {
        expect(book.id).toBeDefined();
        expect(book.price).toBeGreaterThan(0);
        expect(book.pageCount).toBeGreaterThanOrEqual(1);
        if (book.stockQuantity > 0) {
          expect(book.availabilityStatus).toBe("In Stock");
        } else {
          expect(book.availabilityStatus).toBe("Out of Stock");
        }
      }),
      { numRuns: 100 }
    );
  });

  it("generates valid carts", () => {
    fc.assert(
      fc.property(cartArbitrary, (cart) => {
        expect(cart.id).toBeDefined();
        expect(cart.items.length).toBeLessThanOrEqual(50);
        for (const item of cart.items) {
          expect(item.quantity).toBeGreaterThanOrEqual(1);
          expect(item.quantity).toBeLessThanOrEqual(99);
        }
      }),
      { numRuns: 100 }
    );
  });

  it("generates valid orders", () => {
    fc.assert(
      fc.property(orderArbitrary, (order) => {
        expect(order.id).toBeDefined();
        expect(order.orderNumber).toMatch(/^ORD-/);
        expect(order.items.length).toBeGreaterThanOrEqual(1);
        expect(order.total).toBeCloseTo(order.subtotal + order.shippingCost, 1);
      }),
      { numRuns: 100 }
    );
  });

  it("generates valid customers", () => {
    fc.assert(
      fc.property(customerArbitrary, (customer) => {
        expect(customer.id).toBeDefined();
        expect(customer.email).toContain("@");
        expect(customer.failedLoginAttempts).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 100 }
    );
  });

  it("generates valid addresses", () => {
    fc.assert(
      fc.property(addressArbitrary, (address) => {
        expect(address.id).toBeDefined();
        expect(address.recipientName).toBeDefined();
        expect(address.postalCode.length).toBeGreaterThanOrEqual(3);
      }),
      { numRuns: 100 }
    );
  });
});
