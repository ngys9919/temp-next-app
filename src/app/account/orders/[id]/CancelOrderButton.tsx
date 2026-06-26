"use client";

import { useState } from "react";
import { cancelOrderAction } from "../actions";

interface CancelOrderButtonProps {
  orderId: string;
}

/**
 * Client component for the cancel order button with confirmation dialog.
 * Only rendered for orders with status "processing".
 *
 * Requirements: 7.3 — Confirmation prompt before executing cancellation
 */
export default function CancelOrderButton({ orderId }: CancelOrderButtonProps) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCancel() {
    setIsLoading(true);
    setError(null);

    const result = await cancelOrderAction(orderId);

    if (!result.success) {
      setError(result.error || "Failed to cancel order");
      setIsLoading(false);
      setShowConfirm(false);
    }
    // On success, the page will revalidate and re-render with updated status
  }

  if (showConfirm) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="mb-3 text-sm text-red-800">
          Are you sure you want to cancel this order? This action cannot be undone.
          A full refund will be issued to your original payment method.
        </p>
        {error && (
          <p className="mb-3 text-sm font-medium text-red-600" role="alert">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <button
            onClick={handleCancel}
            disabled={isLoading}
            className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            aria-label="Confirm cancellation"
          >
            {isLoading ? "Cancelling..." : "Yes, Cancel Order"}
          </button>
          <button
            onClick={() => {
              setShowConfirm(false);
              setError(null);
            }}
            disabled={isLoading}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            aria-label="Keep order"
          >
            No, Keep Order
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      onClick={() => setShowConfirm(true)}
      className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
      aria-label="Cancel order"
    >
      Cancel Order
    </button>
  );
}
