"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, CardElement, useStripe, useElements } from "@stripe/react-stripe-js";
import {
  getCheckoutData,
  getShippingOptionsAction,
  createPaymentIntentAction,
  placeOrderAction,
} from "./actions";
import { validateAddress } from "@/utils/address-validation";
import type { Address, Cart, CartItem } from "@/types";
import type { ShippingOption } from "@/services/shipping.service";

// Initialize Stripe
const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || ""
);

type CheckoutStep = "address" | "shipping" | "payment" | "confirmation";

interface AddressFormData {
  recipientName: string;
  streetAddress: string;
  city: string;
  stateProvince: string;
  postalCode: string;
  country: string;
}

const EMPTY_ADDRESS: AddressFormData = {
  recipientName: "",
  streetAddress: "",
  city: "",
  stateProvince: "",
  postalCode: "",
  country: "",
};

export default function CheckoutPage() {
  return (
    <Elements stripe={stripePromise}>
      <CheckoutFlow />
    </Elements>
  );
}

function CheckoutFlow() {
  const [step, setStep] = useState<CheckoutStep>("address");
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<Cart | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);

  // Address step state
  const [selectedAddressId, setSelectedAddressId] = useState<string | "new">("new");
  const [newAddress, setNewAddress] = useState<AddressFormData>(EMPTY_ADDRESS);
  const [addressErrors, setAddressErrors] = useState<Record<string, string>>({});

  // Shipping step state
  const [shippingOptions, setShippingOptions] = useState<ShippingOption[]>([]);
  const [selectedShipping, setSelectedShipping] = useState<ShippingOption | null>(null);
  const [shippingError, setShippingError] = useState<string | null>(null);
  const [shippingLoading, setShippingLoading] = useState(false);

  // Payment step state
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null);

  // Confirmation state
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);

  const stripe = useStripe();
  const elements = useElements();

  // Load checkout data on mount
  useEffect(() => {
    async function load() {
      try {
        const data = await getCheckoutData();
        setCart(data.cart);
        setAddresses(data.addresses);

        // Pre-select default address if available
        const defaultAddr = data.addresses.find((a) => a.isDefault);
        if (defaultAddr) {
          setSelectedAddressId(defaultAddr.id);
        } else if (data.addresses.length > 0) {
          setSelectedAddressId(data.addresses[0].id);
        }
      } catch {
        // If not authenticated, middleware should redirect
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const getSelectedAddress = useCallback((): AddressFormData => {
    if (selectedAddressId === "new") {
      return newAddress;
    }
    const addr = addresses.find((a) => a.id === selectedAddressId);
    if (!addr) return newAddress;
    return {
      recipientName: addr.recipientName,
      streetAddress: addr.streetAddress,
      city: addr.city,
      stateProvince: addr.stateProvince,
      postalCode: addr.postalCode,
      country: addr.country,
    };
  }, [selectedAddressId, addresses, newAddress]);

  // Step 1: Handle address validation and move to shipping
  const handleAddressContinue = async () => {
    const address = getSelectedAddress();
    const validation = validateAddress(address);

    if (!validation.valid) {
      setAddressErrors(validation.errors);
      return;
    }
    setAddressErrors({});
    setShippingLoading(true);
    setShippingError(null);

    const result = await getShippingOptionsAction(address.country);

    if (!result.success) {
      setShippingError(result.error || "Unable to get shipping options.");
      setShippingLoading(false);
      return;
    }

    setShippingOptions(result.options || []);
    if (result.options && result.options.length > 0) {
      setSelectedShipping(result.options[0]);
    }
    setShippingLoading(false);
    setStep("shipping");
  };

  // Step 2: Move to payment
  const handleShippingContinue = async () => {
    if (!selectedShipping || !cart) return;

    setPaymentLoading(true);
    setPaymentError(null);

    // Calculate total in cents
    const subtotal = cart.items.reduce(
      (sum, item) => sum + (item.book?.price ?? 0) * item.quantity,
      0
    );
    const total = subtotal + selectedShipping.cost;
    const amountInCents = Math.round(total * 100);

    const result = await createPaymentIntentAction(amountInCents);

    if (!result.success) {
      setPaymentError(result.error || "Payment could not be initiated.");
      setPaymentLoading(false);
      return;
    }

    setClientSecret(result.clientSecret || null);
    setPaymentIntentId(result.paymentIntentId || null);
    setPaymentLoading(false);
    setStep("payment");
  };

  // Step 3: Handle payment submission
  const handlePlaceOrder = async () => {
    if (!stripe || !elements || !clientSecret || !paymentIntentId || !selectedShipping) {
      return;
    }

    setPaymentLoading(true);
    setPaymentError(null);

    const cardElement = elements.getElement(CardElement);
    if (!cardElement) {
      setPaymentError("Card element not found. Please refresh and try again.");
      setPaymentLoading(false);
      return;
    }

    // Confirm payment with Stripe
    const { error: stripeError } = await stripe.confirmCardPayment(clientSecret, {
      payment_method: { card: cardElement },
    });

    if (stripeError) {
      setPaymentError(
        stripeError.message || "Payment was not successful. Please try again."
      );
      setPaymentLoading(false);
      return;
    }

    // Payment succeeded — place the order
    const address = getSelectedAddress();
    const result = await placeOrderAction({
      shippingAddress: address,
      shippingOption: selectedShipping,
      paymentIntentId,
    });

    if (!result.success) {
      setPaymentError(result.error || "Order could not be placed.");
      setPaymentLoading(false);
      return;
    }

    setOrderNumber(result.orderNumber || null);
    setOrderId(result.orderId || null);
    setPaymentLoading(false);
    setStep("confirmation");
  };

  // ─── Computed Values ──────────────────────────────────────────────────────────

  const subtotal = cart
    ? cart.items.reduce(
        (sum, item) => sum + (item.book?.price ?? 0) * item.quantity,
        0
      )
    : 0;
  const shippingCost = selectedShipping?.cost ?? 0;
  const total = subtotal + shippingCost;

  // ─── Render ───────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-2xl font-bold text-gray-900">Checkout</h1>
        <div className="mt-8 flex items-center justify-center">
          <p className="text-gray-500">Loading checkout...</p>
        </div>
      </main>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-2xl font-bold text-gray-900">Checkout</h1>
        <div className="mt-8 text-center">
          <p className="text-gray-600">Your cart is empty.</p>
          <Link
            href="/books"
            className="mt-4 inline-block rounded-md bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            Browse Books
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-gray-900">Checkout</h1>

      {/* Progress Indicator */}
      <ProgressIndicator currentStep={step} />

      {step === "address" && (
        <AddressStep
          addresses={addresses}
          selectedAddressId={selectedAddressId}
          onSelectAddress={setSelectedAddressId}
          newAddress={newAddress}
          onUpdateNewAddress={setNewAddress}
          errors={addressErrors}
          shippingError={shippingError}
          loading={shippingLoading}
          onContinue={handleAddressContinue}
        />
      )}

      {step === "shipping" && (
        <ShippingStep
          options={shippingOptions}
          selectedOption={selectedShipping}
          onSelectOption={setSelectedShipping}
          loading={paymentLoading}
          onContinue={handleShippingContinue}
          onBack={() => setStep("address")}
        />
      )}

      {step === "payment" && (
        <PaymentStep
          cart={cart}
          subtotal={subtotal}
          shippingCost={shippingCost}
          total={total}
          shippingOption={selectedShipping}
          error={paymentError}
          loading={paymentLoading}
          onPlaceOrder={handlePlaceOrder}
          onBack={() => setStep("shipping")}
        />
      )}

      {step === "confirmation" && (
        <ConfirmationStep orderNumber={orderNumber} orderId={orderId} />
      )}
    </main>
  );
}

// ─── Progress Indicator ─────────────────────────────────────────────────────────

const STEPS: { key: CheckoutStep; label: string }[] = [
  { key: "address", label: "Address" },
  { key: "shipping", label: "Shipping" },
  { key: "payment", label: "Payment" },
  { key: "confirmation", label: "Confirmation" },
];

function ProgressIndicator({ currentStep }: { currentStep: CheckoutStep }) {
  const currentIndex = STEPS.findIndex((s) => s.key === currentStep);

  return (
    <nav aria-label="Checkout progress" className="mt-6 mb-8">
      <ol className="flex items-center justify-between" role="list">
        {STEPS.map((s, idx) => {
          const isCompleted = idx < currentIndex;
          const isCurrent = idx === currentIndex;

          return (
            <li key={s.key} className="flex items-center">
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium ${
                    isCompleted
                      ? "bg-blue-600 text-white"
                      : isCurrent
                        ? "border-2 border-blue-600 text-blue-600"
                        : "border-2 border-gray-300 text-gray-400"
                  }`}
                  aria-current={isCurrent ? "step" : undefined}
                >
                  {isCompleted ? "✓" : idx + 1}
                </div>
                <span
                  className={`mt-1 text-xs ${
                    isCurrent ? "font-medium text-blue-600" : "text-gray-500"
                  }`}
                >
                  {s.label}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <div
                  className={`mx-2 h-0.5 w-12 sm:w-20 ${
                    idx < currentIndex ? "bg-blue-600" : "bg-gray-300"
                  }`}
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// ─── Step 1: Address ────────────────────────────────────────────────────────────

function AddressStep({
  addresses,
  selectedAddressId,
  onSelectAddress,
  newAddress,
  onUpdateNewAddress,
  errors,
  shippingError,
  loading,
  onContinue,
}: {
  addresses: Address[];
  selectedAddressId: string | "new";
  onSelectAddress: (id: string | "new") => void;
  newAddress: AddressFormData;
  onUpdateNewAddress: (data: AddressFormData) => void;
  errors: Record<string, string>;
  shippingError: string | null;
  loading: boolean;
  onContinue: () => void;
}) {
  return (
    <section aria-labelledby="address-heading">
      <h2 id="address-heading" className="text-xl font-semibold text-gray-900 mb-4">
        Shipping Address
      </h2>

      {/* Saved addresses */}
      {addresses.length > 0 && (
        <fieldset className="mb-6">
          <legend className="text-sm font-medium text-gray-700 mb-2">
            Saved Addresses
          </legend>
          <div className="space-y-3">
            {addresses.map((addr) => (
              <label
                key={addr.id}
                className={`flex items-start gap-3 rounded-lg border p-4 cursor-pointer ${
                  selectedAddressId === addr.id
                    ? "border-blue-600 bg-blue-50"
                    : "border-gray-200 hover:border-gray-300"
                }`}
              >
                <input
                  type="radio"
                  name="saved-address"
                  value={addr.id}
                  checked={selectedAddressId === addr.id}
                  onChange={() => onSelectAddress(addr.id)}
                  className="mt-1"
                />
                <div>
                  <p className="font-medium text-gray-900">
                    {addr.recipientName}
                    {addr.isDefault && (
                      <span className="ml-2 text-xs text-blue-600">(Default)</span>
                    )}
                  </p>
                  <p className="text-sm text-gray-600">
                    {addr.streetAddress}, {addr.city}, {addr.stateProvince}{" "}
                    {addr.postalCode}, {addr.country}
                  </p>
                </div>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {/* New address option */}
      <div className="mb-6">
        <label
          className={`flex items-start gap-3 rounded-lg border p-4 cursor-pointer ${
            selectedAddressId === "new"
              ? "border-blue-600 bg-blue-50"
              : "border-gray-200 hover:border-gray-300"
          }`}
        >
          <input
            type="radio"
            name="saved-address"
            value="new"
            checked={selectedAddressId === "new"}
            onChange={() => onSelectAddress("new")}
            className="mt-1"
          />
          <span className="font-medium text-gray-900">Add new address</span>
        </label>
      </div>

      {/* New address form */}
      {selectedAddressId === "new" && (
        <AddressForm
          data={newAddress}
          onChange={onUpdateNewAddress}
          errors={errors}
        />
      )}

      {/* Shipping error (unserviceable) */}
      {shippingError && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-4"
        >
          <p className="text-sm text-red-800">{shippingError}</p>
        </div>
      )}

      <button
        onClick={onContinue}
        disabled={loading}
        className="mt-6 w-full rounded-md bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? "Checking address..." : "Continue to Shipping"}
      </button>
    </section>
  );
}

// ─── Address Form ───────────────────────────────────────────────────────────────

function AddressForm({
  data,
  onChange,
  errors,
}: {
  data: AddressFormData;
  onChange: (data: AddressFormData) => void;
  errors: Record<string, string>;
}) {
  const update = (field: keyof AddressFormData, value: string) => {
    onChange({ ...data, [field]: value });
  };

  const fields: { key: keyof AddressFormData; label: string; placeholder: string }[] = [
    { key: "recipientName", label: "Recipient Name", placeholder: "John Doe" },
    { key: "streetAddress", label: "Street Address", placeholder: "123 Main St" },
    { key: "city", label: "City", placeholder: "New York" },
    { key: "stateProvince", label: "State / Province", placeholder: "NY" },
    { key: "postalCode", label: "Postal Code", placeholder: "10001" },
    { key: "country", label: "Country", placeholder: "US" },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {fields.map(({ key, label, placeholder }) => (
        <div key={key} className={key === "streetAddress" ? "sm:col-span-2" : ""}>
          <label
            htmlFor={`address-${key}`}
            className="block text-sm font-medium text-gray-700"
          >
            {label} <span className="text-red-500">*</span>
          </label>
          <input
            id={`address-${key}`}
            type="text"
            value={data[key]}
            onChange={(e) => update(key, e.target.value)}
            placeholder={placeholder}
            className={`mt-1 block w-full rounded-md border px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1 ${
              errors[key]
                ? "border-red-300 focus:border-red-500 focus:ring-red-500"
                : "border-gray-300 focus:border-blue-500 focus:ring-blue-500"
            }`}
            aria-invalid={!!errors[key]}
            aria-describedby={errors[key] ? `${key}-error` : undefined}
          />
          {errors[key] && (
            <p id={`${key}-error`} className="mt-1 text-xs text-red-600">
              {errors[key]}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Step 2: Shipping Options ───────────────────────────────────────────────────

function ShippingStep({
  options,
  selectedOption,
  onSelectOption,
  loading,
  onContinue,
  onBack,
}: {
  options: ShippingOption[];
  selectedOption: ShippingOption | null;
  onSelectOption: (opt: ShippingOption) => void;
  loading: boolean;
  onContinue: () => void;
  onBack: () => void;
}) {
  return (
    <section aria-labelledby="shipping-heading">
      <h2 id="shipping-heading" className="text-xl font-semibold text-gray-900 mb-4">
        Shipping Option
      </h2>

      <fieldset>
        <legend className="sr-only">Select a shipping option</legend>
        <div className="space-y-3">
          {options.map((opt) => (
            <label
              key={opt.id}
              className={`flex items-center justify-between rounded-lg border p-4 cursor-pointer ${
                selectedOption?.id === opt.id
                  ? "border-blue-600 bg-blue-50"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name="shipping-option"
                  value={opt.id}
                  checked={selectedOption?.id === opt.id}
                  onChange={() => onSelectOption(opt)}
                />
                <div>
                  <p className="font-medium text-gray-900">{opt.name}</p>
                  <p className="text-sm text-gray-600">
                    Estimated delivery: {opt.estimatedDeliveryStart} – {opt.estimatedDeliveryEnd}
                  </p>
                </div>
              </div>
              <span className="font-medium text-gray-900">
                ${opt.cost.toFixed(2)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-6 flex gap-3">
        <button
          onClick={onBack}
          className="rounded-md border border-gray-300 bg-white px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          Back
        </button>
        <button
          onClick={onContinue}
          disabled={!selectedOption || loading}
          className="flex-1 rounded-md bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? "Preparing payment..." : "Continue to Payment"}
        </button>
      </div>
    </section>
  );
}

// ─── Step 3: Payment ────────────────────────────────────────────────────────────

function PaymentStep({
  cart,
  subtotal,
  shippingCost,
  total,
  shippingOption,
  error,
  loading,
  onPlaceOrder,
  onBack,
}: {
  cart: Cart;
  subtotal: number;
  shippingCost: number;
  total: number;
  shippingOption: ShippingOption | null;
  error: string | null;
  loading: boolean;
  onPlaceOrder: () => void;
  onBack: () => void;
}) {
  return (
    <section aria-labelledby="payment-heading">
      <h2 id="payment-heading" className="text-xl font-semibold text-gray-900 mb-4">
        Payment
      </h2>

      {/* Order Summary */}
      <div className="rounded-lg border border-gray-200 p-4 mb-6">
        <h3 className="text-sm font-medium text-gray-900 mb-3">Order Summary</h3>
        <div className="divide-y divide-gray-100">
          {cart.items.map((item: CartItem) => (
            <div key={item.id} className="flex justify-between py-2 text-sm">
              <div>
                <span className="text-gray-900">{item.book?.title ?? "Book"}</span>
                <span className="text-gray-500"> × {item.quantity}</span>
              </div>
              <span className="text-gray-900">
                ${((item.book?.price ?? 0) * item.quantity).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 space-y-1 border-t border-gray-200 pt-3 text-sm">
          <div className="flex justify-between text-gray-600">
            <span>Subtotal</span>
            <span>${subtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-gray-600">
            <span>Shipping ({shippingOption?.name ?? "—"})</span>
            <span>${shippingCost.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-base font-semibold text-gray-900 pt-1">
            <span>Total</span>
            <span>${total.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Card Input */}
      <div className="rounded-lg border border-gray-200 p-4 mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Card Details
        </label>
        <div className="rounded-md border border-gray-300 p-3">
          <CardElement
            options={{
              style: {
                base: {
                  fontSize: "16px",
                  color: "#1f2937",
                  "::placeholder": { color: "#9ca3af" },
                },
                invalid: { color: "#dc2626" },
              },
            }}
          />
        </div>
      </div>

      {/* Payment error */}
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-red-200 bg-red-50 p-4"
        >
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      <div className="flex gap-3">
        <button
          onClick={onBack}
          disabled={loading}
          className="rounded-md border border-gray-300 bg-white px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50"
        >
          Back
        </button>
        <button
          onClick={onPlaceOrder}
          disabled={loading}
          className="flex-1 rounded-md bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? "Processing..." : `Place Order — $${total.toFixed(2)}`}
        </button>
      </div>
    </section>
  );
}

// ─── Step 4: Confirmation ───────────────────────────────────────────────────────

function ConfirmationStep({
  orderNumber,
  orderId,
}: {
  orderNumber: string | null;
  orderId: string | null;
}) {
  return (
    <section aria-labelledby="confirmation-heading" className="text-center py-8">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
        <svg
          className="h-8 w-8 text-green-600"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M5 13l4 4L19 7"
          />
        </svg>
      </div>
      <h2
        id="confirmation-heading"
        className="mt-4 text-2xl font-bold text-gray-900"
      >
        Order Confirmed!
      </h2>
      <p className="mt-2 text-gray-600">
        Thank you for your purchase. Your order number is:
      </p>
      <p className="mt-1 text-lg font-semibold text-blue-600">{orderNumber}</p>
      <p className="mt-4 text-sm text-gray-500">
        A confirmation email has been sent. You can track your order from your
        account.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
        {orderId && (
          <Link
            href={`/account/orders/${orderId}`}
            className="inline-flex items-center justify-center rounded-md bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            View Order Details
          </Link>
        )}
        <Link
          href="/books"
          className="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          Continue Shopping
        </Link>
      </div>
    </section>
  );
}
