"use server";

import { cookies } from "next/headers";
import { validateSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import { validateAddress, AddressInput } from "@/utils/address-validation";
import type { Address, Customer } from "@/types";

/**
 * Gets the authenticated user's ID from the session cookie.
 * Throws if user is not authenticated (middleware should prevent this).
 */
async function getAuthenticatedUserId(): Promise<string> {
  const cookieStore = cookies();
  const sessionToken = cookieStore.get("session_token")?.value;

  if (!sessionToken) {
    throw new Error("Not authenticated");
  }

  const userId = await validateSession(sessionToken);
  if (!userId) {
    throw new Error("Invalid session");
  }

  return userId;
}

/**
 * Fetches the current user's profile information.
 */
export async function getProfile(): Promise<Customer> {
  const userId = await getAuthenticatedUserId();

  const customer = await prisma.customer.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      createdAt: true,
      updatedAt: true,
      failedLoginAttempts: true,
      lockedUntil: true,
    },
  });

  if (!customer) {
    throw new Error("Customer not found");
  }

  return {
    id: customer.id,
    email: customer.email,
    name: customer.name,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
    failedLoginAttempts: customer.failedLoginAttempts,
    lockedUntil: customer.lockedUntil?.toISOString() ?? null,
  };
}

/**
 * Fetches all addresses for the current user.
 */
export async function getAddresses(): Promise<Address[]> {
  const userId = await getAuthenticatedUserId();

  const addresses = await prisma.address.findMany({
    where: { customerId: userId },
    orderBy: [{ isDefault: "desc" }, { recipientName: "asc" }],
  });

  return addresses.map((addr) => ({
    id: addr.id,
    customerId: addr.customerId,
    recipientName: addr.recipientName,
    streetAddress: addr.streetAddress,
    city: addr.city,
    stateProvince: addr.stateProvince,
    postalCode: addr.postalCode,
    country: addr.country,
    isDefault: addr.isDefault,
  }));
}

export interface AddressActionResult {
  success: boolean;
  error?: string;
  errors?: Record<string, string>;
  address?: Address;
}

/**
 * Adds a new address for the current user.
 */
export async function addAddress(data: AddressInput & { isDefault?: boolean }): Promise<AddressActionResult> {
  const userId = await getAuthenticatedUserId();

  // Validate required fields
  const validation = validateAddress(data);
  if (!validation.valid) {
    return { success: false, error: "Validation failed", errors: validation.errors };
  }

  const isDefault = data.isDefault ?? false;

  // If setting as default, unset the current default first
  if (isDefault) {
    await prisma.address.updateMany({
      where: { customerId: userId, isDefault: true },
      data: { isDefault: false },
    });
  }

  const address = await prisma.address.create({
    data: {
      customerId: userId,
      recipientName: data.recipientName!.trim(),
      streetAddress: data.streetAddress!.trim(),
      city: data.city!.trim(),
      stateProvince: data.stateProvince!.trim(),
      postalCode: data.postalCode!.trim(),
      country: data.country!.trim(),
      isDefault,
    },
  });

  return {
    success: true,
    address: {
      id: address.id,
      customerId: address.customerId,
      recipientName: address.recipientName,
      streetAddress: address.streetAddress,
      city: address.city,
      stateProvince: address.stateProvince,
      postalCode: address.postalCode,
      country: address.country,
      isDefault: address.isDefault,
    },
  };
}

/**
 * Updates an existing address.
 */
export async function updateAddress(
  id: string,
  data: AddressInput & { isDefault?: boolean }
): Promise<AddressActionResult> {
  const userId = await getAuthenticatedUserId();

  // Validate required fields
  const validation = validateAddress(data);
  if (!validation.valid) {
    return { success: false, error: "Validation failed", errors: validation.errors };
  }

  // Verify ownership
  const existing = await prisma.address.findFirst({
    where: { id, customerId: userId },
  });

  if (!existing) {
    return { success: false, error: "Address not found" };
  }

  const isDefault = data.isDefault ?? existing.isDefault;

  // If setting as default, unset the current default first
  if (isDefault && !existing.isDefault) {
    await prisma.address.updateMany({
      where: { customerId: userId, isDefault: true },
      data: { isDefault: false },
    });
  }

  const address = await prisma.address.update({
    where: { id },
    data: {
      recipientName: data.recipientName!.trim(),
      streetAddress: data.streetAddress!.trim(),
      city: data.city!.trim(),
      stateProvince: data.stateProvince!.trim(),
      postalCode: data.postalCode!.trim(),
      country: data.country!.trim(),
      isDefault,
    },
  });

  return {
    success: true,
    address: {
      id: address.id,
      customerId: address.customerId,
      recipientName: address.recipientName,
      streetAddress: address.streetAddress,
      city: address.city,
      stateProvince: address.stateProvince,
      postalCode: address.postalCode,
      country: address.country,
      isDefault: address.isDefault,
    },
  };
}

/**
 * Sets an address as the default, unsetting any previous default.
 */
export async function setDefaultAddress(id: string): Promise<AddressActionResult> {
  const userId = await getAuthenticatedUserId();

  // Verify ownership
  const existing = await prisma.address.findFirst({
    where: { id, customerId: userId },
  });

  if (!existing) {
    return { success: false, error: "Address not found" };
  }

  if (existing.isDefault) {
    return { success: true, address: existing as Address };
  }

  // Unset current default
  await prisma.address.updateMany({
    where: { customerId: userId, isDefault: true },
    data: { isDefault: false },
  });

  // Set new default
  const address = await prisma.address.update({
    where: { id },
    data: { isDefault: true },
  });

  return {
    success: true,
    address: {
      id: address.id,
      customerId: address.customerId,
      recipientName: address.recipientName,
      streetAddress: address.streetAddress,
      city: address.city,
      stateProvince: address.stateProvince,
      postalCode: address.postalCode,
      country: address.country,
      isDefault: address.isDefault,
    },
  };
}

/**
 * Deletes an address. Cannot delete default address unless it's the only one.
 */
export async function deleteAddress(id: string): Promise<AddressActionResult> {
  const userId = await getAuthenticatedUserId();

  // Verify ownership
  const existing = await prisma.address.findFirst({
    where: { id, customerId: userId },
  });

  if (!existing) {
    return { success: false, error: "Address not found" };
  }

  await prisma.address.delete({
    where: { id },
  });

  // If deleted address was the default, promote the first remaining address
  if (existing.isDefault) {
    const firstRemaining = await prisma.address.findFirst({
      where: { customerId: userId },
      orderBy: { recipientName: "asc" },
    });

    if (firstRemaining) {
      await prisma.address.update({
        where: { id: firstRemaining.id },
        data: { isDefault: true },
      });
    }
  }

  return { success: true };
}
