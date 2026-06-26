import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CartPage from "./page";
import type { Cart } from "@/types";

// Mock the server actions
jest.mock("./actions", () => ({
  fetchCart: jest.fn(),
  updateQuantity: jest.fn(),
  removeCartItem: jest.fn(),
  validateCart: jest.fn(),
  checkAuthentication: jest.fn(),
}));

import {
  fetchCart,
  updateQuantity,
  removeCartItem,
  validateCart,
  checkAuthentication,
} from "./actions";

const mockFetchCart = fetchCart as jest.MockedFunction<typeof fetchCart>;
const mockUpdateQuantity = updateQuantity as jest.MockedFunction<
  typeof updateQuantity
>;
const mockRemoveCartItem = removeCartItem as jest.MockedFunction<
  typeof removeCartItem
>;
const mockValidateCart = validateCart as jest.MockedFunction<
  typeof validateCart
>;
const mockCheckAuthentication = checkAuthentication as jest.MockedFunction<
  typeof checkAuthentication
>;

function createMockCart(items: Cart["items"] = []): Cart {
  return {
    id: "cart-1",
    customerId: "user-1",
    sessionId: null,
    lastModified: new Date().toISOString(),
    expiresAt: null,
    items,
  };
}

function createMockCartItem(overrides: Partial<Cart["items"][0]> = {}) {
  return {
    id: "item-1",
    cartId: "cart-1",
    bookId: "book-1",
    quantity: 2,
    book: {
      id: "book-1",
      title: "Test Book",
      author: "Test Author",
      isbn: "978-0123456789",
      publisher: "Test Publisher",
      publicationDate: "2023-01-01",
      pageCount: 300,
      genre: "Fiction",
      description: "A test book",
      coverImageUrl: null,
      price: 19.99,
      stockQuantity: 10,
      availabilityStatus: "In Stock" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    ...overrides,
  };
}

describe("CartPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckAuthentication.mockResolvedValue(false);
  });

  it("shows loading state initially", () => {
    mockFetchCart.mockReturnValue(new Promise(() => {})); // never resolves
    mockCheckAuthentication.mockReturnValue(new Promise(() => {}));
    render(<CartPage />);
    expect(screen.getByText("Loading cart...")).toBeInTheDocument();
  });

  it("shows empty cart state when cart has no items", async () => {
    const emptyCart = createMockCart([]);
    mockFetchCart.mockResolvedValue(emptyCart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart: emptyCart,
    });

    render(<CartPage />);

    await waitFor(() => {
      expect(screen.getByText("Your cart is empty")).toBeInTheDocument();
    });
    expect(screen.getByText("Browse Books")).toBeInTheDocument();
  });

  it("displays cart items with title, author, price, quantity, and subtotal", async () => {
    const item = createMockCartItem({
      quantity: 3,
    });
    const cart = createMockCart([item]);
    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart,
    });

    render(<CartPage />);

    await waitFor(() => {
      expect(screen.getByText("Test Book")).toBeInTheDocument();
    });
    expect(screen.getByText("Test Author")).toBeInTheDocument();
    expect(screen.getByText("$19.99")).toBeInTheDocument();
    // Subtotal for 3 * 19.99 = 59.97 (appears as line subtotal and total)
    const subtotalElements = screen.getAllByText("$59.97");
    expect(subtotalElements.length).toBeGreaterThanOrEqual(1);
  });

  it("displays cart total correctly", async () => {
    const item1 = createMockCartItem({
      id: "item-1",
      bookId: "book-1",
      quantity: 2,
      book: {
        id: "book-1",
        title: "Book One",
        author: "Author One",
        isbn: "111",
        publisher: "",
        publicationDate: "",
        pageCount: 0,
        genre: "",
        description: "",
        coverImageUrl: null,
        price: 10.0,
        stockQuantity: 10,
        availabilityStatus: "In Stock" as const,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
    const item2 = createMockCartItem({
      id: "item-2",
      bookId: "book-2",
      quantity: 1,
      book: {
        id: "book-2",
        title: "Book Two",
        author: "Author Two",
        isbn: "222",
        publisher: "",
        publicationDate: "",
        pageCount: 0,
        genre: "",
        description: "",
        coverImageUrl: null,
        price: 25.0,
        stockQuantity: 5,
        availabilityStatus: "In Stock" as const,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
    const cart = createMockCart([item1, item2]);
    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart,
    });

    render(<CartPage />);

    await waitFor(() => {
      // Total = (2 * 10.00) + (1 * 25.00) = 45.00
      expect(screen.getByText("$45.00")).toBeInTheDocument();
    });
  });

  it("shows 'Sign in to Checkout' when user is not authenticated", async () => {
    const cart = createMockCart([createMockCartItem()]);
    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart,
    });
    mockCheckAuthentication.mockResolvedValue(false);

    render(<CartPage />);

    await waitFor(() => {
      expect(screen.getByText("Sign in to Checkout")).toBeInTheDocument();
    });
  });

  it("shows 'Proceed to Checkout' when user is authenticated", async () => {
    const cart = createMockCart([createMockCartItem()]);
    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart,
    });
    mockCheckAuthentication.mockResolvedValue(true);

    render(<CartPage />);

    await waitFor(() => {
      expect(screen.getByText("Proceed to Checkout")).toBeInTheDocument();
    });
  });

  it("shows notification when items are unavailable", async () => {
    const item = createMockCartItem();
    const cart = createMockCart([item]);
    const emptyCart = createMockCart([]);

    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: false,
      removedItems: [item],
      cart: emptyCart,
    });

    render(<CartPage />);

    await waitFor(() => {
      expect(
        screen.getByText(/removed because they are no longer available/)
      ).toBeInTheDocument();
    });
  });

  it("calls updateQuantity when + button is clicked", async () => {
    const item = createMockCartItem({ quantity: 2 });
    const cart = createMockCart([item]);
    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart,
    });

    const updatedItem = { ...item, quantity: 3 };
    const updatedCart = createMockCart([updatedItem]);
    mockUpdateQuantity.mockResolvedValue({ cart: updatedCart });

    render(<CartPage />);

    await waitFor(() => {
      expect(screen.getByText("Test Book")).toBeInTheDocument();
    });

    const increaseButton = screen.getByLabelText(
      "Increase quantity of Test Book"
    );
    fireEvent.click(increaseButton);

    await waitFor(() => {
      expect(mockUpdateQuantity).toHaveBeenCalledWith("cart-1", "item-1", 3);
    });
  });

  it("calls updateQuantity when - button is clicked", async () => {
    const item = createMockCartItem({ quantity: 3 });
    const cart = createMockCart([item]);
    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart,
    });

    const updatedItem = { ...item, quantity: 2 };
    const updatedCart = createMockCart([updatedItem]);
    mockUpdateQuantity.mockResolvedValue({ cart: updatedCart });

    render(<CartPage />);

    await waitFor(() => {
      expect(screen.getByText("Test Book")).toBeInTheDocument();
    });

    const decreaseButton = screen.getByLabelText(
      "Decrease quantity of Test Book"
    );
    fireEvent.click(decreaseButton);

    await waitFor(() => {
      expect(mockUpdateQuantity).toHaveBeenCalledWith("cart-1", "item-1", 2);
    });
  });

  it("disables - button when quantity is 1", async () => {
    const item = createMockCartItem({ quantity: 1 });
    const cart = createMockCart([item]);
    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart,
    });

    render(<CartPage />);

    await waitFor(() => {
      expect(screen.getByText("Test Book")).toBeInTheDocument();
    });

    const decreaseButton = screen.getByLabelText(
      "Decrease quantity of Test Book"
    );
    expect(decreaseButton).toBeDisabled();
  });

  it("disables + button when quantity is 99", async () => {
    const item = createMockCartItem({ quantity: 99 });
    const cart = createMockCart([item]);
    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart,
    });

    render(<CartPage />);

    await waitFor(() => {
      expect(screen.getByText("Test Book")).toBeInTheDocument();
    });

    const increaseButton = screen.getByLabelText(
      "Increase quantity of Test Book"
    );
    expect(increaseButton).toBeDisabled();
  });

  it("removes item when remove button is clicked", async () => {
    const item = createMockCartItem();
    const cart = createMockCart([item]);
    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart,
    });

    const emptyCart = createMockCart([]);
    mockRemoveCartItem.mockResolvedValue(emptyCart);

    render(<CartPage />);

    await waitFor(() => {
      expect(screen.getByText("Test Book")).toBeInTheDocument();
    });

    const removeButton = screen.getByLabelText("Remove Test Book from cart");
    fireEvent.click(removeButton);

    await waitFor(() => {
      expect(mockRemoveCartItem).toHaveBeenCalledWith("cart-1", "item-1");
    });
  });

  it("shows notification when quantity is capped", async () => {
    const item = createMockCartItem({ quantity: 5 });
    const cart = createMockCart([item]);
    mockFetchCart.mockResolvedValue(cart);
    mockValidateCart.mockResolvedValue({
      valid: true,
      removedItems: [],
      cart,
    });

    const cappedItem = { ...item, quantity: 8 };
    const cappedCart = createMockCart([cappedItem]);
    mockUpdateQuantity.mockResolvedValue({
      cart: cappedCart,
      notification: "Quantity capped at 8 (maximum available stock).",
    });

    render(<CartPage />);

    await waitFor(() => {
      expect(screen.getByText("Test Book")).toBeInTheDocument();
    });

    const increaseButton = screen.getByLabelText(
      "Increase quantity of Test Book"
    );
    fireEvent.click(increaseButton);

    await waitFor(() => {
      expect(
        screen.getByText("Quantity capped at 8 (maximum available stock).")
      ).toBeInTheDocument();
    });
  });
});
