/**
 * @jest-environment node
 */
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import {
  createPaymentIntent,
  confirmPayment,
  refund,
  _setStripeClient,
  type StripeClient,
} from "./payment.service";

// Custom error class that mimics Stripe error structure
class StripeError extends Error {
  type: string;
  constructor(message: string, type: string = "StripeAPIError") {
    super(message);
    this.type = type;
    this.name = "StripeError";
  }
}

// Create mock client
function createMockClient() {
  return {
    paymentIntents: {
      create: jest.fn(),
      retrieve: jest.fn(),
    },
    refunds: {
      create: jest.fn(),
    },
  };
}

describe("Payment Service", () => {
  let mockClient: ReturnType<typeof createMockClient>;

  beforeEach(() => {
    mockClient = createMockClient();
    _setStripeClient(mockClient as unknown as StripeClient);
  });

  afterAll(() => {
    _setStripeClient(null);
  });

  describe("createPaymentIntent", () => {
    it("should create a payment intent with amount and currency", async () => {
      const mockIntent = {
        id: "pi_test123",
        amount: 2999,
        currency: "usd",
        client_secret: "pi_test123_secret_abc",
        status: "requires_payment_method",
      };
      mockClient.paymentIntents.create.mockResolvedValue(mockIntent);

      const result = await createPaymentIntent(2999, "usd");

      expect(mockClient.paymentIntents.create).toHaveBeenCalledWith({
        amount: 2999,
        currency: "usd",
        automatic_payment_methods: { enabled: true },
      });
      expect(result).toEqual(mockIntent);
      expect(result.client_secret).toBe("pi_test123_secret_abc");
    });

    it("should normalize currency to lowercase", async () => {
      mockClient.paymentIntents.create.mockResolvedValue({
        id: "pi_test456",
        amount: 1500,
        currency: "eur",
        client_secret: "pi_test456_secret",
      });

      await createPaymentIntent(1500, "EUR");

      expect(mockClient.paymentIntents.create).toHaveBeenCalledWith(
        expect.objectContaining({ currency: "eur" }),
      );
    });

    it("should throw an error on Stripe connection failure", async () => {
      mockClient.paymentIntents.create.mockRejectedValue(
        new StripeError("Connection error", "StripeConnectionError"),
      );

      await expect(createPaymentIntent(2999, "usd")).rejects.toThrow(
        "Payment service unavailable. Please try again later.",
      );
    });

    it("should throw on other Stripe errors", async () => {
      mockClient.paymentIntents.create.mockRejectedValue(
        new StripeError("Invalid amount", "StripeInvalidRequestError"),
      );

      await expect(createPaymentIntent(-100, "usd")).rejects.toThrow(
        "Payment creation failed: Invalid amount",
      );
    });
  });

  describe("confirmPayment", () => {
    it("should return succeeded status with card last4 on successful payment", async () => {
      mockClient.paymentIntents.retrieve.mockResolvedValue({
        id: "pi_test123",
        status: "succeeded",
        payment_method: {
          id: "pm_test",
          card: { last4: "4242" },
        },
        last_payment_error: null,
      });

      const result = await confirmPayment("pi_test123");

      expect(result).toEqual({
        status: "succeeded",
        cardLast4: "4242",
        error: null,
      });
    });

    it("should only store last 4 digits, never full card number", async () => {
      mockClient.paymentIntents.retrieve.mockResolvedValue({
        id: "pi_test123",
        status: "succeeded",
        payment_method: {
          id: "pm_test",
          card: { last4: "1234" },
        },
        last_payment_error: null,
      });

      const result = await confirmPayment("pi_test123");

      // Verify only last4 is stored - never full card number
      expect(result.cardLast4).toBe("1234");
      expect(result.cardLast4!.length).toBe(4);
    });

    it("should handle requires_action status", async () => {
      mockClient.paymentIntents.retrieve.mockResolvedValue({
        id: "pi_test123",
        status: "requires_action",
        payment_method: {
          id: "pm_test",
          card: { last4: "5555" },
        },
        last_payment_error: null,
      });

      const result = await confirmPayment("pi_test123");

      expect(result).toEqual({
        status: "requires_action",
        cardLast4: "5555",
        error: "Additional authentication required.",
      });
    });

    it("should handle canceled status", async () => {
      mockClient.paymentIntents.retrieve.mockResolvedValue({
        id: "pi_test123",
        status: "canceled",
        payment_method: null,
        last_payment_error: null,
      });

      const result = await confirmPayment("pi_test123");

      expect(result).toEqual({
        status: "canceled",
        cardLast4: null,
        error: "Payment was canceled.",
      });
    });

    it("should detect fraud flags and advise contacting support", async () => {
      mockClient.paymentIntents.retrieve.mockResolvedValue({
        id: "pi_test123",
        status: "requires_action",
        payment_method: {
          id: "pm_test",
          card: { last4: "0000" },
        },
        last_payment_error: {
          decline_code: "fraudulent",
          message: "Card flagged as fraudulent",
        },
      });

      const result = await confirmPayment("pi_test123");

      expect(result.status).toBe("failed");
      expect(result.error).toContain("contact support");
    });

    it("should detect stolen_card fraud flag", async () => {
      mockClient.paymentIntents.retrieve.mockResolvedValue({
        id: "pi_test123",
        status: "requires_action",
        payment_method: {
          id: "pm_test",
          card: { last4: "9999" },
        },
        last_payment_error: {
          decline_code: "stolen_card",
          message: "Stolen card",
        },
      });

      const result = await confirmPayment("pi_test123");

      expect(result.status).toBe("failed");
      expect(result.error).toContain("contact support");
    });

    it("should detect lost_card fraud flag", async () => {
      mockClient.paymentIntents.retrieve.mockResolvedValue({
        id: "pi_test123",
        status: "requires_action",
        payment_method: {
          id: "pm_test",
          card: { last4: "8888" },
        },
        last_payment_error: {
          decline_code: "lost_card",
          message: "Lost card",
        },
      });

      const result = await confirmPayment("pi_test123");

      expect(result.status).toBe("failed");
      expect(result.error).toContain("contact support");
    });

    it("should handle generic decline with error message", async () => {
      mockClient.paymentIntents.retrieve.mockResolvedValue({
        id: "pi_test123",
        status: "requires_payment_method",
        payment_method: null,
        last_payment_error: {
          decline_code: "insufficient_funds",
          message: "Your card has insufficient funds.",
        },
      });

      const result = await confirmPayment("pi_test123");

      expect(result.status).toBe("failed");
      expect(result.error).toBe("Your card has insufficient funds.");
    });

    it("should handle connection error (timeout) gracefully", async () => {
      mockClient.paymentIntents.retrieve.mockRejectedValue(
        new StripeError("Request timed out", "StripeConnectionError"),
      );

      const result = await confirmPayment("pi_test123");

      expect(result.status).toBe("failed");
      expect(result.error).toContain("try again later");
    });

    it("should handle other Stripe errors gracefully", async () => {
      mockClient.paymentIntents.retrieve.mockRejectedValue(
        new StripeError("Invalid ID", "StripeInvalidRequestError"),
      );

      const result = await confirmPayment("pi_invalid");

      expect(result.status).toBe("failed");
      expect(result.error).toBe("Payment was not successful.");
    });

    it("should handle null payment_method without crashing", async () => {
      mockClient.paymentIntents.retrieve.mockResolvedValue({
        id: "pi_test123",
        status: "succeeded",
        payment_method: null,
        last_payment_error: null,
      });

      const result = await confirmPayment("pi_test123");

      expect(result.status).toBe("succeeded");
      expect(result.cardLast4).toBeNull();
    });
  });

  describe("refund", () => {
    it("should issue a full refund for a payment intent", async () => {
      mockClient.refunds.create.mockResolvedValue({
        id: "re_test123",
        status: "succeeded",
        amount: 2999,
      });

      const result = await refund("pi_test123");

      expect(mockClient.refunds.create).toHaveBeenCalledWith({
        payment_intent: "pi_test123",
      });
      expect(result).toEqual({
        status: "succeeded",
        refundId: "re_test123",
        error: null,
      });
    });

    it("should issue a partial refund when amount is specified", async () => {
      mockClient.refunds.create.mockResolvedValue({
        id: "re_test456",
        status: "succeeded",
        amount: 1000,
      });

      const result = await refund("pi_test123", 1000);

      expect(mockClient.refunds.create).toHaveBeenCalledWith({
        payment_intent: "pi_test123",
        amount: 1000,
      });
      expect(result).toEqual({
        status: "succeeded",
        refundId: "re_test456",
        error: null,
      });
    });

    it("should return pending status for pending refunds", async () => {
      mockClient.refunds.create.mockResolvedValue({
        id: "re_test789",
        status: "pending",
        amount: 2999,
      });

      const result = await refund("pi_test123");

      expect(result).toEqual({
        status: "pending",
        refundId: "re_test789",
        error: null,
      });
    });

    it("should handle refund failure gracefully", async () => {
      mockClient.refunds.create.mockRejectedValue(
        new StripeError("Charge already refunded", "StripeInvalidRequestError"),
      );

      const result = await refund("pi_test123");

      expect(result).toEqual({
        status: "failed",
        refundId: null,
        error: "Refund could not be processed: Charge already refunded",
      });
    });

    it("should handle non-Stripe errors gracefully", async () => {
      mockClient.refunds.create.mockRejectedValue(new Error("Network error"));

      const result = await refund("pi_test123");

      expect(result).toEqual({
        status: "failed",
        refundId: null,
        error: "Refund could not be processed at this time.",
      });
    });
  });
});
