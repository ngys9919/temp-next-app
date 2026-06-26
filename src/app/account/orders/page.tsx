import { cookies } from "next/headers";
import Link from "next/link";
import { validateSession } from "@/lib/session";
import { getOrders } from "@/services/order.service";
import Pagination from "@/components/Pagination";
import { OrderStatus } from "@/types";

/**
 * Order History page.
 * Displays a paginated list of the customer's orders sorted by date descending.
 * Maximum 20 orders per page.
 *
 * Requirements: 7.1 — Paginated order history sorted by date descending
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

export default async function OrderHistoryPage({
  searchParams,
}: {
  searchParams: { page?: string };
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

  const page = Math.max(1, parseInt(searchParams.page || "1", 10) || 1);
  const result = await getOrders(userId, page, 20);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Order History</h1>
        <Link
          href="/account"
          className="text-sm text-blue-600 hover:text-blue-800"
        >
          ← Back to Account
        </Link>
      </div>

      {result.data.length === 0 ? (
        <div className="rounded-lg border border-gray-200 p-8 text-center">
          <p className="text-gray-500">You have no orders yet.</p>
          <Link
            href="/books"
            className="mt-4 inline-block text-blue-600 hover:text-blue-800"
          >
            Browse books
          </Link>
        </div>
      ) : (
        <>
          <div className="space-y-4">
            {result.data.map((order) => (
              <Link
                key={order.id}
                href={`/account/orders/${order.id}`}
                className="block rounded-lg border border-gray-200 p-4 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-semibold text-gray-900">
                      {order.orderNumber}
                    </span>
                    <span className="text-sm text-gray-500">
                      {new Date(order.createdAt).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusBadgeClasses(order.status)}`}
                    >
                      {formatStatus(order.status)}
                    </span>
                    <span className="text-sm font-medium text-gray-900">
                      ${order.total.toFixed(2)}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          <Pagination
            currentPage={result.page}
            totalPages={result.totalPages}
            baseUrl="/account/orders"
          />
        </>
      )}
    </main>
  );
}
