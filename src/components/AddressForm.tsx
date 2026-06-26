"use client";

import { useState } from "react";
import { validateAddress, AddressInput } from "@/utils/address-validation";
import type { Address } from "@/types";

interface AddressFormProps {
  /** Existing address to edit, or undefined for a new address */
  address?: Address;
  /** Called when the form is submitted with valid data */
  onSubmit: (data: AddressInput & { isDefault?: boolean }) => Promise<void>;
  /** Called when the user cancels */
  onCancel: () => void;
  /** Whether the form is currently submitting */
  isSubmitting?: boolean;
}

export default function AddressForm({
  address,
  onSubmit,
  onCancel,
  isSubmitting = false,
}: AddressFormProps) {
  const [recipientName, setRecipientName] = useState(address?.recipientName ?? "");
  const [streetAddress, setStreetAddress] = useState(address?.streetAddress ?? "");
  const [city, setCity] = useState(address?.city ?? "");
  const [stateProvince, setStateProvince] = useState(address?.stateProvince ?? "");
  const [postalCode, setPostalCode] = useState(address?.postalCode ?? "");
  const [country, setCountry] = useState(address?.country ?? "");
  const [isDefault, setIsDefault] = useState(address?.isDefault ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const data: AddressInput = {
      recipientName,
      streetAddress,
      city,
      stateProvince,
      postalCode,
      country,
    };

    const validation = validateAddress(data);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    await onSubmit({ ...data, isDefault });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" aria-label={address ? "Edit address" : "Add new address"}>
      <div>
        <label htmlFor="recipientName" className="block text-sm font-medium text-gray-700">
          Recipient Name
        </label>
        <input
          id="recipientName"
          type="text"
          value={recipientName}
          onChange={(e) => setRecipientName(e.target.value)}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          disabled={isSubmitting}
          aria-invalid={!!errors.recipientName}
          aria-describedby={errors.recipientName ? "recipientName-error" : undefined}
        />
        {errors.recipientName && (
          <p id="recipientName-error" className="mt-1 text-sm text-red-600" role="alert">
            {errors.recipientName}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="streetAddress" className="block text-sm font-medium text-gray-700">
          Street Address
        </label>
        <input
          id="streetAddress"
          type="text"
          value={streetAddress}
          onChange={(e) => setStreetAddress(e.target.value)}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          disabled={isSubmitting}
          aria-invalid={!!errors.streetAddress}
          aria-describedby={errors.streetAddress ? "streetAddress-error" : undefined}
        />
        {errors.streetAddress && (
          <p id="streetAddress-error" className="mt-1 text-sm text-red-600" role="alert">
            {errors.streetAddress}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="city" className="block text-sm font-medium text-gray-700">
            City
          </label>
          <input
            id="city"
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            disabled={isSubmitting}
            aria-invalid={!!errors.city}
            aria-describedby={errors.city ? "city-error" : undefined}
          />
          {errors.city && (
            <p id="city-error" className="mt-1 text-sm text-red-600" role="alert">
              {errors.city}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="stateProvince" className="block text-sm font-medium text-gray-700">
            State/Province
          </label>
          <input
            id="stateProvince"
            type="text"
            value={stateProvince}
            onChange={(e) => setStateProvince(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            disabled={isSubmitting}
            aria-invalid={!!errors.stateProvince}
            aria-describedby={errors.stateProvince ? "stateProvince-error" : undefined}
          />
          {errors.stateProvince && (
            <p id="stateProvince-error" className="mt-1 text-sm text-red-600" role="alert">
              {errors.stateProvince}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="postalCode" className="block text-sm font-medium text-gray-700">
            Postal Code
          </label>
          <input
            id="postalCode"
            type="text"
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            disabled={isSubmitting}
            aria-invalid={!!errors.postalCode}
            aria-describedby={errors.postalCode ? "postalCode-error" : undefined}
          />
          {errors.postalCode && (
            <p id="postalCode-error" className="mt-1 text-sm text-red-600" role="alert">
              {errors.postalCode}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="country" className="block text-sm font-medium text-gray-700">
            Country
          </label>
          <input
            id="country"
            type="text"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            disabled={isSubmitting}
            aria-invalid={!!errors.country}
            aria-describedby={errors.country ? "country-error" : undefined}
          />
          {errors.country && (
            <p id="country-error" className="mt-1 text-sm text-red-600" role="alert">
              {errors.country}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center">
        <input
          id="isDefault"
          type="checkbox"
          checked={isDefault}
          onChange={(e) => setIsDefault(e.target.checked)}
          className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          disabled={isSubmitting}
        />
        <label htmlFor="isDefault" className="ml-2 block text-sm text-gray-700">
          Set as default address
        </label>
      </div>

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? "Saving..." : address ? "Update Address" : "Add Address"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
