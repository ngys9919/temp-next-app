"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  fetchCart,
  updateQuantity,
  removeCartItem,
  validateCart,
  checkAuthentication,
} from "./actions";
import type { Cart, CartItem } from "@/types";

export default function CartPage() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [updatingItems, setUpdatingItems] = useState<Set<string>>(new Set());

  const loadCart = useCallback(async () => {
    try {
      const fetchedCart = await fetchCart();
      setCart(fetchedCart);

      // Validate availability on load
      const validation = await validateCart(fetchedCart.id);
      if (!validation.valid) {
        const removedTitles = validation.removedItems
          .map((item) => item.book?.title ?? "Unknown item")
          .join(", ");
        setNotification(
          `The following items were removed because they are no longer available: ${removedTitles}`
        );
        setCart(validation.cart);
      }
    } catch {
      setNotification("Failed to load cart. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCart();
    checkAuthentication().then(setIsAuthenticated);
  }, [loadCart]);

  const dismissNotification = () => setNotification(null);

  const handleQuantityChange = async (item: CartItem, newQuantity: number) => {
    if (!cart) return;

    // Constrain to 1-99
    const quantity = Math.max(1, Math.min(99, newQuantity));

    setUpdatingItems((prev) => new Set(prev).add(item.id));
    try {
      const result = await updateQuantity(cart.id, item.id, quantity);
      setCart(result.cart);
      if (result.notification) {
        setNotification(result.notification);
      }
    } catch {
      setNotification("Failed to update quantity. Please try again.");
    } finally {
      setUpdatingItems((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const handleRemoveItem = async (item: CartItem) => {
    if (!cart) return;

    setUpdatingItems((prev) => new Set(prev).add(item.id));
    try {
      const updatedCart = await removeCartItem(cart.id, item.id);
      setCart(updatedCart);
    } catch {
      setNotification("Failed to remove item. Please try again.");
    } finally {
      setUpdatingItems((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const calculateLineSubtotal = (item: CartItem): number => {
    const price = item.book?.price ?? 0;
    return Number((price * item.quantity).toFixed(2));
  };

  const calculateTotal = (): number => {
    if (!cart) return 0;
    const total = cart.items.reduce(
      (sum, item) => sum + calculateLineSubtotal(item),
      0
    );
    return Number(total.toFixed(2));
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-2xl font-bold text-gray-900">Shopping Cart</h1>
        <div className="mt-8 flex items-center justify-center">
          <p className="text-gray-500">Loading cart...</p>
        </div>
      </main>
    );
  }

  // Empty cart state
  if (!cart || cart.items.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-2xl font-bold text-gray-900">Shopping Cart</h1>
        {notification && (
          <Notification
            message={notification}
            onDismiss={dismissNotification}
          />
        )}
        <div className="mt-12 text-center">
          <svg
            className="mx-auto h-16 w-16 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
            />
          </svg>
          <h2 className="mt-4 text-lg font-medium text-gray-900">
            Your cart is empty
          </h2>
          <p className="mt-2 text-gray-500">
            Browse our catalog to find books you&apos;ll love.
          </p>
          <Link
            href="/books"
            className="mt-6 inline-block rounded-md bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            Browse Books
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900">Shopping Cart</h1>

      {notification && (
        <Notification message={notification} onDismiss={dismissNotification} />
      )}

      {/* Cart items table */}
      <div className="mt-8">
        <table className="w-full" role="table">
          <thead>
            <tr className="border-b border-gray-200 text-left text-sm font-medium text-gray-500">
              <th scope="col" className="pb-3 pr-4">
                Product
              </th>
              <th scope="col" className="pb-3 px-4 text-right">
                Unit Price
              </th>
              <th scope="col" className="pb-3 px-4 text-center">
                Quantity
              </th>
              <th scope="col" className="pb-3 px-4 text-right">
                Subtotal
              </th>
              <th scope="col" className="pb-3 pl-4">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {cart.items.map((item) => (
              <CartItemRow
                key={item.id}
                item={item}
                isUpdating={updatingItems.has(item.id)}
                onQuantityChange={handleQuantityChange}
                onRemove={handleRemoveItem}
                lineSubtotal={calculateLineSubtotal(item)}
              />
            ))}
          </tbody>
        </table>
      </div>

      {/* Cart total and checkout */}
      <div className="mt-8 border-t border-gray-200 pt-6">
        <div className="flex items-center justify-between">
          <span className="text-lg font-medium text-gray-900">Total</span>
          <span className="text-2xl font-bold text-gray-900">
            ${calculateTotal().toFixed(2)}
          </span>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Link
            href="/books"
            className="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            Continue Shopping
          </Link>

          {isAuthenticated ? (
            <Link
              href="/checkout"
              className="inline-flex items-center justify-center rounded-md bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              Proceed to Checkout
            </Link>
          ) : (
            <Link
              href="/auth/login?redirect=/checkout"
              className="inline-flex items-center justify-center rounded-md bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              Sign in to Checkout
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}

/** Notification banner component */
function Notification({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div
      role="alert"
      className="mt-4 flex items-center justify-between rounded-md border border-yellow-200 bg-yellow-50 px-4 py-3"
    >
      <div className="flex items-center gap-2">
        <svg
          className="h-5 w-5 flex-shrink-0 text-yellow-600"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"
          />
        </svg>
        <p className="text-sm text-yellow-800">{message}</p>
      </div>
      <button
        onClick={onDismiss}
        className="ml-4 flex-shrink-0 text-yellow-600 hover:text-yellow-800 focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:ring-offset-2 rounded"
        aria-label="Dismiss notification"
      >
        <svg
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
    </div>
  );
}

/** Individual cart item row */
function CartItemRow({
  item,
  isUpdating,
  onQuantityChange,
  onRemove,
  lineSubtotal,
}: {
  item: CartItem;
  isUpdating: boolean;
  onQuantityChange: (item: CartItem, quantity: number) => void;
  onRemove: (item: CartItem) => void;
  lineSubtotal: number;
}) {
  const title = item.book?.title ?? "Unknown Book";
  const author = item.book?.author ?? "Unknown Author";
  const unitPrice = item.book?.price ?? 0;

  return (
    <tr className={isUpdating ? "opacity-50" : ""}>
      <td className="py-4 pr-4">
        <div>
          <p className="font-medium text-gray-900">{title}</p>
          <p className="mt-0.5 text-sm text-gray-500">{author}</p>
        </div>
      </td>
      <td className="py-4 px-4 text-right text-sm text-gray-700">
        ${unitPrice.toFixed(2)}
      </td>
      <td className="py-4 px-4">
        <div className="flex items-center justify-center gap-1">
          <button
            onClick={() => onQuantityChange(item, item.quantity - 1)}
            disabled={isUpdating || item.quantity <= 1}
            className="flex h-8 w-8 items-center justify-center rounded border border-gray-300 text-gray-600 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={`Decrease quantity of ${title}`}
          >
            −
          </button>
          <input
            type="number"
            min={1}
            max={99}
            value={item.quantity}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              if (!isNaN(val)) {
                onQuantityChange(item, val);
              }
            }}
            disabled={isUpdating}
            className="h-8 w-14 rounded border border-gray-300 text-center text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            aria-label={`Quantity of ${title}`}
          />
          <button
            onClick={() => onQuantityChange(item, item.quantity + 1)}
            disabled={isUpdating || item.quantity >= 99}
            className="flex h-8 w-8 items-center justify-center rounded border border-gray-300 text-gray-600 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={`Increase quantity of ${title}`}
          >
            +
          </button>
        </div>
      </td>
      <td className="py-4 px-4 text-right text-sm font-medium text-gray-900">
        ${lineSubtotal.toFixed(2)}
      </td>
      <td className="py-4 pl-4">
        <button
          onClick={() => onRemove(item)}
          disabled={isUpdating}
          className="text-red-500 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 rounded disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={`Remove ${title} from cart`}
        >
          <svg
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
            />
          </svg>
        </button>
      </td>
    </tr>
  );
}
