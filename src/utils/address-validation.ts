/**
 * Address validation utility for checkout flow.
 * Validates that all required shipping address fields are present and non-empty.
 */

export interface AddressInput {
  recipientName?: string;
  streetAddress?: string;
  city?: string;
  stateProvince?: string;
  postalCode?: string;
  country?: string;
}

export interface AddressValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

const REQUIRED_FIELDS: {
  key: keyof AddressInput;
  message: string;
}[] = [
  { key: "recipientName", message: "Recipient name is required" },
  { key: "streetAddress", message: "Street address is required" },
  { key: "city", message: "City is required" },
  { key: "stateProvince", message: "State/province is required" },
  { key: "postalCode", message: "Postal code is required" },
  { key: "country", message: "Country is required" },
];

export function validateAddress(address: AddressInput): AddressValidationResult {
  const errors: Record<string, string> = {};

  for (const { key, message } of REQUIRED_FIELDS) {
    const value = address[key];
    if (!value || value.trim() === "") {
      errors[key] = message;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
