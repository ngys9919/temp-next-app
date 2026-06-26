import Stripe from "stripe";

// Types

export interface PaymentResult {
  status: "succeeded" | "requires_action" | "canceled" | "failed";
  cardLast4: string | null;
  error: string | null;
}

export interface RefundResult {
  status: "succeeded" | "pending" | "failed";
  refundId: string | null;
  error: string | null;
}

/** Minimal interface for the Stripe client methods we use */
export interface StripeClient {
  paymentIntents: {
    create(params: {
      amount: number;
      currency: string;
      automatic_payment_methods: { enabled: boolean };
    }): Promise<Stripe.PaymentIntent>;
    retrieve(
      id: string,
      params?: { expand?: string[] },
    ): Promise<Stripe.PaymentIntent>;
  };
  refunds: {
    create(params: Stripe.RefundCreateParams): Promise<Stripe.Refund>;
  };
}

/**
 * Creates a configured Stripe client with 10-second timeout.
 */
function createStripeClient(): StripeClient {
  return new Stripe(process.env.STRIPE_SECRET_KEY || "", {
    apiVersion: "2026-06-24.dahlia",
    timeout: 10000, // 10-second timeout on all gateway calls
  }) as unknown as StripeClient;
}

// Default client instance (lazy initialized)
let _client: StripeClient | null = null;

function getClient(): StripeClient {
  if (!_client) {
    _client = createStripeClient();
  }
  return _client;
}

/**
 * Injects a custom Stripe client (used for testing).
 */
export function _setStripeClient(client: StripeClient | null): void {
  _client = client;
}

/**
 * Type guard to check if an error is a Stripe-like error with a type property.
 */
function isStripeError(
  error: unknown,
): error is { type: string; message: string } {
  return (
    error instanceof Error &&
    "type" in error &&
    typeof (error as Record<string, unknown>).type === "string"
  );
}

/**
 * Creates a Stripe PaymentIntent for the given amount and currency.
 * Amount should be provided in the smallest currency unit (e.g., cents for USD).
 *
 * @param amount - Amount in smallest currency unit (e.g., cents)
 * @param currency - Three-letter ISO currency code (e.g., "usd")
 * @returns The created PaymentIntent with client_secret for frontend use
 */
export async function createPaymentIntent(
  amount: number,
  currency: string,
): Promise<Stripe.PaymentIntent> {
  const stripe = getClient();
  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount,
      currency: currency.toLowerCase(),
      automatic_payment_methods: { enabled: true },
    });
    return paymentIntent;
  } catch (error) {
    if (isStripeError(error)) {
      if (error.type === "StripeConnectionError") {
        throw new Error(
          "Payment service unavailable. Please try again later.",
        );
      }
      throw new Error(`Payment creation failed: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Confirms/retrieves the status of a Stripe PaymentIntent.
 * Handles success, decline, fraud flags, and timeout scenarios.
 *
 * IMPORTANT: Never stores full card numbers. Only extracts last 4 digits
 * from Stripe's payment method response.
 *
 * @param paymentIntentId - The Stripe PaymentIntent ID to confirm
 * @returns PaymentResult with status, last4 digits, and any error message
 */
export async function confirmPayment(
  paymentIntentId: string,
): Promise<PaymentResult> {
  const stripe = getClient();
  try {
    const paymentIntent = await stripe.paymentIntents.retrieve(
      paymentIntentId,
      { expand: ["payment_method"] },
    );

    // Extract last 4 digits from payment method (never store full card number)
    let cardLast4: string | null = null;
    if (
      paymentIntent.payment_method &&
      typeof paymentIntent.payment_method === "object"
    ) {
      const pm = paymentIntent.payment_method as Stripe.PaymentMethod;
      if (pm.card) {
        cardLast4 = pm.card.last4;
      }
    }

    switch (paymentIntent.status) {
      case "succeeded":
        return {
          status: "succeeded",
          cardLast4,
          error: null,
        };

      case "requires_action":
        // Check for fraud flags - if the last payment error has a fraud-related decline code
        if (paymentIntent.last_payment_error) {
          const declineCode = paymentIntent.last_payment_error.decline_code;
          if (
            declineCode === "fraudulent" ||
            declineCode === "stolen_card" ||
            declineCode === "lost_card"
          ) {
            return {
              status: "failed",
              cardLast4,
              error:
                "Transaction declined. Please contact support for assistance.",
            };
          }
        }
        return {
          status: "requires_action",
          cardLast4,
          error: "Additional authentication required.",
        };

      case "canceled":
        return {
          status: "canceled",
          cardLast4,
          error: "Payment was canceled.",
        };

      default:
        // Handle other decline scenarios
        if (paymentIntent.last_payment_error) {
          const declineCode = paymentIntent.last_payment_error.decline_code;

          // Fraud flag handling
          if (
            declineCode === "fraudulent" ||
            declineCode === "stolen_card" ||
            declineCode === "lost_card"
          ) {
            return {
              status: "failed",
              cardLast4,
              error:
                "Transaction declined. Please contact support for assistance.",
            };
          }

          return {
            status: "failed",
            cardLast4,
            error:
              paymentIntent.last_payment_error.message ||
              "Payment was not successful.",
          };
        }

        return {
          status: "failed",
          cardLast4,
          error: "Payment could not be processed at this time.",
        };
    }
  } catch (error) {
    if (isStripeError(error)) {
      if (error.type === "StripeConnectionError") {
        return {
          status: "failed",
          cardLast4: null,
          error:
            "Payment could not be processed at this time. Please try again later.",
        };
      }
      return {
        status: "failed",
        cardLast4: null,
        error: "Payment was not successful.",
      };
    }
    throw error;
  }
}

/**
 * Issues a refund for a payment intent, used when orders are cancelled.
 *
 * @param paymentIntentId - The Stripe PaymentIntent ID to refund
 * @param amount - Optional amount to refund in smallest currency unit. If omitted, full refund is issued.
 * @returns RefundResult with status and any error message
 */
export async function refund(
  paymentIntentId: string,
  amount?: number,
): Promise<RefundResult> {
  const stripe = getClient();
  try {
    const refundParams: Stripe.RefundCreateParams = {
      payment_intent: paymentIntentId,
    };

    if (amount !== undefined) {
      refundParams.amount = amount;
    }

    const stripeRefund = await stripe.refunds.create(refundParams);

    return {
      status: stripeRefund.status === "succeeded" ? "succeeded" : "pending",
      refundId: stripeRefund.id,
      error: null,
    };
  } catch (error) {
    if (isStripeError(error)) {
      return {
        status: "failed",
        refundId: null,
        error: `Refund could not be processed: ${error.message}`,
      };
    }
    return {
      status: "failed",
      refundId: null,
      error: "Refund could not be processed at this time.",
    };
  }
}
