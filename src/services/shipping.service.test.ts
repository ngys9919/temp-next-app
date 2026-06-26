import {
  getShippingOptions,
  getTrackingInfo,
  addBusinessDays,
  ShippingError,
  _setCarrierAdapter,
  CarrierApiAdapter,
  TrackingInfo,
} from "./shipping.service";

describe("ShippingService", () => {
  afterEach(() => {
    _setCarrierAdapter(null); // Reset to default adapter
  });

  describe("getShippingOptions", () => {
    it("returns standard and expedited options for US address", () => {
      const options = getShippingOptions({ country: "US" });

      expect(options).toHaveLength(2);
      expect(options[0].id).toBe("standard");
      expect(options[0].name).toBe("Standard Shipping");
      expect(options[0].cost).toBe(5.99);
      expect(options[1].id).toBe("expedited");
      expect(options[1].name).toBe("Expedited Shipping");
      expect(options[1].cost).toBe(14.99);
    });

    it("returns options for CA address", () => {
      const options = getShippingOptions({ country: "CA" });

      expect(options).toHaveLength(2);
      expect(options[0].name).toBe("Standard Shipping");
      expect(options[1].name).toBe("Expedited Shipping");
    });

    it("returns options for GB address", () => {
      const options = getShippingOptions({ country: "GB" });

      expect(options).toHaveLength(2);
    });

    it("returns options for AU address", () => {
      const options = getShippingOptions({ country: "AU" });

      expect(options).toHaveLength(2);
    });

    it("handles lowercase country code", () => {
      const options = getShippingOptions({ country: "us" });

      expect(options).toHaveLength(2);
    });

    it("handles country code with whitespace", () => {
      const options = getShippingOptions({ country: " CA " });

      expect(options).toHaveLength(2);
    });

    it("throws ShippingError for unserviceable country", () => {
      expect(() => getShippingOptions({ country: "DE" })).toThrow(
        ShippingError,
      );
      expect(() => getShippingOptions({ country: "DE" })).toThrow(
        /not available/,
      );
    });

    it("throws ShippingError for unknown country code", () => {
      expect(() => getShippingOptions({ country: "XX" })).toThrow(
        ShippingError,
      );
    });

    it("throws ShippingError for empty country", () => {
      expect(() => getShippingOptions({ country: "" })).toThrow(ShippingError);
    });

    it("returns estimated delivery dates as ISO date strings", () => {
      const options = getShippingOptions({ country: "US" });

      // Dates should be in YYYY-MM-DD format
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      expect(options[0].estimatedDeliveryStart).toMatch(dateRegex);
      expect(options[0].estimatedDeliveryEnd).toMatch(dateRegex);
      expect(options[1].estimatedDeliveryStart).toMatch(dateRegex);
      expect(options[1].estimatedDeliveryEnd).toMatch(dateRegex);
    });

    it("standard delivery range is 5-8 business days from today", () => {
      const options = getShippingOptions({ country: "US" });

      const today = new Date();
      const expectedStart = addBusinessDays(today, 5)
        .toISOString()
        .split("T")[0];
      const expectedEnd = addBusinessDays(today, 8)
        .toISOString()
        .split("T")[0];

      expect(options[0].estimatedDeliveryStart).toBe(expectedStart);
      expect(options[0].estimatedDeliveryEnd).toBe(expectedEnd);
    });

    it("expedited delivery range is 2-3 business days from today", () => {
      const options = getShippingOptions({ country: "US" });

      const today = new Date();
      const expectedStart = addBusinessDays(today, 2)
        .toISOString()
        .split("T")[0];
      const expectedEnd = addBusinessDays(today, 3)
        .toISOString()
        .split("T")[0];

      expect(options[1].estimatedDeliveryStart).toBe(expectedStart);
      expect(options[1].estimatedDeliveryEnd).toBe(expectedEnd);
    });
  });

  describe("getTrackingInfo", () => {
    it("returns tracking info with default adapter (simulated)", async () => {
      const info = await getTrackingInfo("TRACK123456");

      expect(info.trackingNumber).toBe("TRACK123456");
      expect(info.carrier).toBe("BookShip Express");
      expect(info.status).toBe("In Transit");
      expect(info.estimatedDeliveryDate).toBeDefined();
      expect(info.lastUpdate).toBeDefined();
    });

    it("throws ShippingError for empty tracking number", async () => {
      await expect(getTrackingInfo("")).rejects.toThrow(ShippingError);
      await expect(getTrackingInfo("")).rejects.toThrow(
        /Tracking number is required/,
      );
    });

    it("throws ShippingError for whitespace-only tracking number", async () => {
      await expect(getTrackingInfo("   ")).rejects.toThrow(ShippingError);
    });

    it("uses injected carrier adapter", async () => {
      const mockAdapter: CarrierApiAdapter = {
        async getTracking(trackingNumber: string): Promise<TrackingInfo> {
          return {
            trackingNumber,
            carrier: "Test Carrier",
            status: "Delivered",
            estimatedDeliveryDate: "2025-01-15",
            lastUpdate: "2025-01-15T10:00:00Z",
          };
        },
      };

      _setCarrierAdapter(mockAdapter);

      const info = await getTrackingInfo("TEST789");

      expect(info.carrier).toBe("Test Carrier");
      expect(info.status).toBe("Delivered");
      expect(info.trackingNumber).toBe("TEST789");
    });
  });

  describe("addBusinessDays", () => {
    it("skips weekends when adding business days", () => {
      // Friday Jan 3, 2025
      const friday = new Date(2025, 0, 3);
      const result = addBusinessDays(friday, 1);

      // Should be Monday Jan 6, 2025
      expect(result.getDay()).toBe(1); // Monday
      expect(result.getDate()).toBe(6);
    });

    it("handles adding multiple days across a weekend", () => {
      // Thursday Jan 2, 2025
      const thursday = new Date(2025, 0, 2);
      const result = addBusinessDays(thursday, 3);

      // Thu + 1 = Fri, Fri + (skip weekend) + 1 = Mon, Mon + 1 = Tue
      expect(result.getDay()).toBe(2); // Tuesday
      expect(result.getDate()).toBe(7);
    });

    it("returns 0 days later for 0 business days", () => {
      const date = new Date(2025, 0, 6); // Monday
      const result = addBusinessDays(date, 0);

      expect(result.toISOString().split("T")[0]).toBe(
        date.toISOString().split("T")[0],
      );
    });

    it("correctly adds 5 business days", () => {
      // Monday Jan 6, 2025
      const monday = new Date(2025, 0, 6);
      const result = addBusinessDays(monday, 5);

      // Mon + 5 business days = Mon next week (Jan 13)
      expect(result.getDay()).toBe(1); // Monday
      expect(result.getDate()).toBe(13);
    });

    it("correctly adds 8 business days", () => {
      // Monday Jan 6, 2025
      const monday = new Date(2025, 0, 6);
      const result = addBusinessDays(monday, 8);

      // Mon + 8 business days = Thu next-next week (Jan 16)
      expect(result.getDay()).toBe(4); // Thursday
      expect(result.getDate()).toBe(16);
    });
  });
});
