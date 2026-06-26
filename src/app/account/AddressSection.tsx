"use client";

import { useState, useTransition } from "react";
import AddressForm from "@/components/AddressForm";
import type { Address } from "@/types";
import type { AddressInput } from "@/utils/address-validation";
import {
  addAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
  type AddressActionResult,
} from "./actions";

interface AddressSectionProps {
  initialAddresses: Address[];
}

export default function AddressSection({ initialAddresses }: AddressSectionProps) {
  const [addresses, setAddresses] = useState<Address[]>(initialAddresses);
  const [showForm, setShowForm] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function handleAddAddress(data: AddressInput & { isDefault?: boolean }) {
    setIsSubmitting(true);
    setError(null);

    try {
      const result: AddressActionResult = await addAddress(data);

      if (result.success && result.address) {
        // If new address is default, unset default on others
        if (result.address.isDefault) {
          setAddresses((prev) =>
            [...prev.map((a) => ({ ...a, isDefault: false })), result.address!]
          );
        } else {
          setAddresses((prev) => [...prev, result.address!]);
        }
        setShowForm(false);
      } else {
        setError(result.error ?? "Failed to add address");
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleUpdateAddress(data: AddressInput & { isDefault?: boolean }) {
    if (!editingAddress) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const result: AddressActionResult = await updateAddress(editingAddress.id, data);

      if (result.success && result.address) {
        setAddresses((prev) =>
          prev.map((a) => {
            if (a.id === result.address!.id) return result.address!;
            // If updated address is now default, unset others
            if (result.address!.isDefault) return { ...a, isDefault: false };
            return a;
          })
        );
        setEditingAddress(undefined);
      } else {
        setError(result.error ?? "Failed to update address");
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSetDefault(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await setDefaultAddress(id);
      if (result.success) {
        setAddresses((prev) =>
          prev.map((a) => ({ ...a, isDefault: a.id === id }))
        );
      } else {
        setError(result.error ?? "Failed to set default address");
      }
    });
  }

  function handleDelete(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await deleteAddress(id);
      if (result.success) {
        setAddresses((prev) => {
          const remaining = prev.filter((a) => a.id !== id);
          // If deleted was default and there are remaining addresses, first one becomes default
          const deletedAddr = prev.find((a) => a.id === id);
          if (deletedAddr?.isDefault && remaining.length > 0) {
            remaining[0] = { ...remaining[0], isDefault: true };
          }
          return remaining;
        });
      } else {
        setError(result.error ?? "Failed to delete address");
      }
    });
  }

  // Show the add form
  if (showForm) {
    return (
      <div>
        <h3 className="text-lg font-medium text-gray-900 mb-4">Add New Address</h3>
        {error && (
          <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}
        <AddressForm
          onSubmit={handleAddAddress}
          onCancel={() => {
            setShowForm(false);
            setError(null);
          }}
          isSubmitting={isSubmitting}
        />
      </div>
    );
  }

  // Show the edit form
  if (editingAddress) {
    return (
      <div>
        <h3 className="text-lg font-medium text-gray-900 mb-4">Edit Address</h3>
        {error && (
          <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}
        <AddressForm
          address={editingAddress}
          onSubmit={handleUpdateAddress}
          onCancel={() => {
            setEditingAddress(undefined);
            setError(null);
          }}
          isSubmitting={isSubmitting}
        />
      </div>
    );
  }

  // Default: show address list
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold text-gray-900">Shipping Addresses</h2>
        <button
          onClick={() => setShowForm(true)}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          aria-label="Add new shipping address"
        >
          Add Address
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      {addresses.length === 0 ? (
        <p className="text-gray-500 text-sm">No saved addresses. Add one to speed up checkout.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="relative rounded-lg border border-gray-200 p-4 shadow-sm"
            >
              {addr.isDefault && (
                <span className="absolute top-2 right-2 inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">
                  Default
                </span>
              )}
              <p className="font-medium text-gray-900">{addr.recipientName}</p>
              <p className="text-sm text-gray-600">{addr.streetAddress}</p>
              <p className="text-sm text-gray-600">
                {addr.city}, {addr.stateProvince} {addr.postalCode}
              </p>
              <p className="text-sm text-gray-600">{addr.country}</p>

              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => setEditingAddress(addr)}
                  className="text-sm text-blue-600 hover:text-blue-800 focus:outline-none focus:underline"
                  aria-label={`Edit address for ${addr.recipientName}`}
                >
                  Edit
                </button>
                {!addr.isDefault && (
                  <button
                    onClick={() => handleSetDefault(addr.id)}
                    disabled={isPending}
                    className="text-sm text-blue-600 hover:text-blue-800 focus:outline-none focus:underline disabled:opacity-50"
                    aria-label={`Set address for ${addr.recipientName} as default`}
                  >
                    Set as Default
                  </button>
                )}
                <button
                  onClick={() => handleDelete(addr.id)}
                  disabled={isPending}
                  className="text-sm text-red-600 hover:text-red-800 focus:outline-none focus:underline disabled:opacity-50"
                  aria-label={`Delete address for ${addr.recipientName}`}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
