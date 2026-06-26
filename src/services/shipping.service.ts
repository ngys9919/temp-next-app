import { Address } from "../types";

// Types

export interface ShippingOption {
  id: string;
  name: string;
  estimatedDeliveryStart: string;
  estimatedDeliveryEnd: string;
  cost: number;
}

export type TrackingStatus =
  | "Processing"
  | "Shipped"
  | "In Transit"
  | "Out for Delivery"
  | "Delivered"
  | "Delayed";

export interface TrackingInfo {
  trackingNumber: string;
  carrier: string;
  status: TrackingStatus;
  estimatedDeliveryDate: string;
  lastUpdate: string;
}

/**
 * Custom error class for shipping-related errors (e.g., unserviceable addresses).
 */
export class ShippingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShippingError";
  }
}

/** Countries that are currently serviceable */
const SERVICEABLE_COUNTRIES = ["US", "CA", "GB", "AU"];

/**
 * Adds the specified number of business days to a date.
 * Skips weekends (Saturday and Sunday).
 */
export function addBusinessDays(startDate: Date, days: number): Date {
  const result = new Date(startDate);
  let added = 0;
  while (added < days) {
    result.setDate(result.getDate() + 1);
    const dayOfWeek = result.getDay();
    // Skip Saturday (6) and Sunday (0)
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      added++;
    }
  }
  return result;
}

/**
 * Returns available shipping options for the given address.
 *
 * Validates that the address country is serviceable. Currently supports:
 * US, CA, GB, AU.
 *
 * Returns at least two options:
 * - Standard Shipping: 5-8 business days, $5.99
 * - Expedited Shipping: 2-3 business days, $14.99
 *
 * @param address - The shipping address to calculate options for
 * @throws ShippingError if the address country is not serviceable
 */
export function getShippingOptions(
  address: Pick<Address, "country">,
): ShippingOption[] {
  const country = address.country.toUpperCase().trim();

  if (!SERVICEABLE_COUNTRIES.includes(country)) {
    throw new ShippingError(
      `Shipping is not available for the selected address. We currently ship to: ${SERVICEABLE_COUNTRIES.join(", ")}.`,
    );
  }

  const today = new Date();

  const standardStart = addBusinessDays(today, 5);
  const standardEnd = addBusinessDays(today, 8);
  const expeditedStart = addBusinessDays(today, 2);
  const expeditedEnd = addBusinessDays(today, 3);

  return [
    {
      id: "standard",
      name: "Standard Shipping",
      estimatedDeliveryStart: standardStart.toISOString().split("T")[0],
      estimatedDeliveryEnd: standardEnd.toISOString().split("T")[0],
      cost: 5.99,
    },
    {
      id: "expedited",
      name: "Expedited Shipping",
      estimatedDeliveryStart: expeditedStart.toISOString().split("T")[0],
      estimatedDeliveryEnd: expeditedEnd.toISOString().split("T")[0],
      cost: 14.99,
    },
  ];
}

// Carrier API adapter interface (for future production integration)
export interface CarrierApiAdapter {
  getTracking(trackingNumber: string): Promise<TrackingInfo>;
}

/**
 * Default carrier adapter that returns simulated tracking info.
 * In production, this would call the actual carrier API.
 */
class DefaultCarrierAdapter implements CarrierApiAdapter {
  async getTracking(trackingNumber: string): Promise<TrackingInfo> {
    // MVP: Return simulated tracking info
    const today = new Date();
    const estimatedDelivery = addBusinessDays(today, 3);

    return {
      trackingNumber,
      carrier: "BookShip Express",
      status: "In Transit",
      estimatedDeliveryDate: estimatedDelivery.toISOString().split("T")[0],
      lastUpdate: today.toISOString(),
    };
  }
}

// Default adapter instance (can be overridden for testing)
let _carrierAdapter: CarrierApiAdapter = new DefaultCarrierAdapter();

/**
 * Injects a custom carrier adapter (used for testing).
 */
export function _setCarrierAdapter(adapter: CarrierApiAdapter | null): void {
  _carrierAdapter = adapter || new DefaultCarrierAdapter();
}

/**
 * Fetches tracking information for a given tracking number.
 *
 * In the MVP, this returns simulated tracking data. In production, this calls
 * the carrier API via the adapter pattern.
 *
 * @param trackingNumber - The shipment tracking number
 * @returns TrackingInfo with current status and estimated delivery
 */
export async function getTrackingInfo(
  trackingNumber: string,
): Promise<TrackingInfo> {
  if (!trackingNumber || !trackingNumber.trim()) {
    throw new ShippingError("Tracking number is required.");
  }

  return _carrierAdapter.getTracking(trackingNumber);
}
