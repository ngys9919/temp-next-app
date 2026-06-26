import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { validateSession } from "@/lib/session";
import { getOrder } from "@/services/order.service";
import { getTrackingInfo } from "@/services/shipping.service";
import { OrderStatus } from "@/types";
import CancelOrderButton from "./CancelOrderButton";

/**
 * Order Detail page.
 * Displays full order information including items, shipping address,
 * tracking info, and cancel button for processing orders.
 *
 * Requirements: 7.2 — Complete order details with tracking info
 * Requirements: 7.3 — Cancel button for "processing" orders
 * Requirements: 6.3 — Display current shipping status
 */

function getStatusBadgeClasses(status: OrderStatus): string {
  switch (status) {
    case "processing":
      return "bg-yellow-100 text-yellow-800";
    case "shipped":
    case "in_transit":
      return "bg-blue-100 text-blue-800";
    case "out_for_delivery":
      return "bg-blue-100 text-blue-800";
    case "delivered":
      return "bg-green-100 text-green-800";
    case "cancelled":
      return "bg-red-100 text-red-800";
    case "cancellation_pending":
      return "bg-orange-100 text-orange-800";
    case "delayed":
      return "bg-red-100 text-red-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
}

function formatStatus(status: OrderStatus): string {
  switch (status) {
    case "processing":
      return "Processing";
    case "shipped":
      return "Shipped";
    case "in_transit":
      return "In Transit";
    case "out_for_delivery":
      return "Out for Delivery";
    case "delivered":
      return "Delivered";
    case "cancelled":
      return "Cancelled";
    case "cancellation_pending":
      return "Cancellation Pending";
    case "delayed":
      return "Delayed";
    default:
      return status;
  }
}

export default async function OrderDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const cookieStore = cookies();
  const sessionToken = cookieStore.get("session_token")?.value;

  if (!sessionToken) {
    return null;
  }

  const userId = await validateSession(sessionToken);
  if (!userId) {
    return null;
  }

  const order = await getOrder(params.id, userId);

  if (!order) {
    notFound();
  }

  // Fetch tracking info if tracking number is available
  let trackingInfo = null;
  if (order.trackingNumber) {
    try {
      trackingInfo = await getTrackingInfo(order.trackingNumber);
    } catch {
      // Tracking info unavailable — show fallback
      trackingInfo = null;
    }
  }

  const subtotal = order.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <Link
            href="/account/orders"
            className="mb-2 inline-block text-sm text-blue-600 hover:text-blue-800"
          >
            ← Back to Orders
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">
            Order {order.orderNumber}
          </h1>
        </div>
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${getStatusBadgeClasses(order.status)}`}
        >
          {formatStatus(order.status)}
        </span>
      </div>

      {/* Order metadata */}
      <div className="mb-6 rounded-lg border border-gray-200 p-4">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm font-medium text-gray-500">Order Date</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {new Date(order.createdAt).toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">
              Shipping Method
            </dt>
            <dd className="mt-1 text-sm text-gray-900">
              {order.shippingOption || "Standard"}
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">
              Estimated Delivery
            </dt>
            <dd className="mt-1 text-sm text-gray-900">
              {order.estimatedDeliveryStart && order.estimatedDeliveryEnd
                ? `${new Date(order.estimatedDeliveryStart).toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${new Date(order.estimatedDeliveryEnd).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                : "—"}
            </dd>
          </div>
        </dl>
      </div>

      {/* Items */}
      <section aria-labelledby="items-heading" className="mb-6">
        <h2 id="items-heading" className="mb-3 text-lg font-semibold text-gray-900">
          Items
        </h2>
        <div className="rounded-lg border border-gray-200 overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th
                  scope="col"
                  className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500"
                >
                  Item
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-right text-xs font-medium uppercase text-gray-500"
                >
                  Price
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-right text-xs font-medium uppercase text-gray-500"
                >
                  Qty
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-right text-xs font-medium uppercase text-gray-500"
                >
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3">
                    <div className="text-sm font-medium text-gray-900">
                      {item.title}
                    </div>
                    <div className="text-sm text-gray-500">by {item.author}</div>
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-gray-900">
                    ${item.price.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-gray-900">
                    {item.quantity}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-medium text-gray-900">
                    ${(item.price * item.quantity).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Order totals */}
        <div className="mt-4 flex flex-col items-end space-y-1">
          <div className="flex w-48 justify-between text-sm">
            <span className="text-gray-500">Subtotal</span>
            <span className="text-gray-900">${subtotal.toFixed(2)}</span>
          </div>
          <div className="flex w-48 justify-between text-sm">
            <span className="text-gray-500">Shipping</span>
            <span className="text-gray-900">
              ${order.shippingCost.toFixed(2)}
            </span>
          </div>
          <div className="flex w-48 justify-between border-t border-gray-200 pt-1 text-sm font-semibold">
            <span className="text-gray-900">Total</span>
            <span className="text-gray-900">${order.total.toFixed(2)}</span>
          </div>
        </div>
      </section>

      {/* Shipping Address */}
      <section aria-labelledby="shipping-heading" className="mb-6">
        <h2
          id="shipping-heading"
          className="mb-3 text-lg font-semibold text-gray-900"
        >
          Shipping Address
        </h2>
        <div className="rounded-lg border border-gray-200 p-4">
          <address className="not-italic text-sm text-gray-700">
            <p className="font-medium">
              {order.shippingAddress.recipientName}
            </p>
            <p>{order.shippingAddress.streetAddress}</p>
            <p>
              {order.shippingAddress.city},{" "}
              {order.shippingAddress.stateProvince}{" "}
              {order.shippingAddress.postalCode}
            </p>
            <p>{order.shippingAddress.country}</p>
          </address>
        </div>
      </section>

      {/* Tracking Information */}
      <section aria-labelledby="tracking-heading" className="mb-6">
        <h2
          id="tracking-heading"
          className="mb-3 text-lg font-semibold text-gray-900"
        >
          Tracking Information
        </h2>
        <div className="rounded-lg border border-gray-200 p-4">
          {order.trackingNumber && trackingInfo ? (
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm font-medium text-gray-500">
                  Tracking Number
                </dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {trackingInfo.trackingNumber}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Carrier</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {trackingInfo.carrier}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Status</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {trackingInfo.status}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">
                  Estimated Delivery
                </dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {new Date(
                    trackingInfo.estimatedDeliveryDate
                  ).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">
                  Last Updated
                </dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {new Date(trackingInfo.lastUpdate).toLocaleDateString(
                    "en-US",
                    {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  )}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-gray-500">
              Tracking not yet available. Tracking information will appear here
              once your order has been shipped.
            </p>
          )}
        </div>
      </section>

      {/* Cancel button — only shown for "processing" orders */}
      {order.status === "processing" && (
        <section aria-labelledby="cancel-heading">
          <h2 id="cancel-heading" className="sr-only">
            Cancel Order
          </h2>
          <CancelOrderButton orderId={order.id} />
        </section>
      )}
    </main>
  );
}
