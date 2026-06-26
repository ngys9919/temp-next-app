import { validateAddress, AddressInput } from "./address-validation";

describe("validateAddress", () => {
  const validAddress: AddressInput = {
    recipientName: "John Doe",
    streetAddress: "123 Main St",
    city: "Springfield",
    stateProvince: "IL",
    postalCode: "62701",
    country: "US",
  };

  it("returns valid for a complete address", () => {
    const result = validateAddress(validAddress);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
  });

  it("returns error when recipientName is missing", () => {
    const { recipientName: _recipientName, ...rest } = validAddress;
    const result = validateAddress(rest);
    expect(result.valid).toBe(false);
    expect(result.errors.recipientName).toBe("Recipient name is required");
  });

  it("returns error when streetAddress is missing", () => {
    const { streetAddress: _streetAddress, ...rest } = validAddress;
    const result = validateAddress(rest);
    expect(result.valid).toBe(false);
    expect(result.errors.streetAddress).toBe("Street address is required");
  });

  it("returns error when city is missing", () => {
    const { city: _city, ...rest } = validAddress;
    const result = validateAddress(rest);
    expect(result.valid).toBe(false);
    expect(result.errors.city).toBe("City is required");
  });

  it("returns error when stateProvince is missing", () => {
    const { stateProvince: _stateProvince, ...rest } = validAddress;
    const result = validateAddress(rest);
    expect(result.valid).toBe(false);
    expect(result.errors.stateProvince).toBe("State/province is required");
  });

  it("returns error when postalCode is missing", () => {
    const { postalCode: _postalCode, ...rest } = validAddress;
    const result = validateAddress(rest);
    expect(result.valid).toBe(false);
    expect(result.errors.postalCode).toBe("Postal code is required");
  });

  it("returns error when country is missing", () => {
    const { country: _country, ...rest } = validAddress;
    const result = validateAddress(rest);
    expect(result.valid).toBe(false);
    expect(result.errors.country).toBe("Country is required");
  });

  it("returns all errors when all fields are missing", () => {
    const result = validateAddress({});
    expect(result.valid).toBe(false);
    expect(Object.keys(result.errors)).toHaveLength(6);
    expect(result.errors.recipientName).toBe("Recipient name is required");
    expect(result.errors.streetAddress).toBe("Street address is required");
    expect(result.errors.city).toBe("City is required");
    expect(result.errors.stateProvince).toBe("State/province is required");
    expect(result.errors.postalCode).toBe("Postal code is required");
    expect(result.errors.country).toBe("Country is required");
  });

  it("returns multiple errors when some fields are missing", () => {
    const result = validateAddress({
      recipientName: "Jane Doe",
      city: "Portland",
      country: "US",
    });
    expect(result.valid).toBe(false);
    expect(Object.keys(result.errors)).toHaveLength(3);
    expect(result.errors.streetAddress).toBe("Street address is required");
    expect(result.errors.stateProvince).toBe("State/province is required");
    expect(result.errors.postalCode).toBe("Postal code is required");
  });

  it("treats whitespace-only fields as missing", () => {
    const result = validateAddress({
      recipientName: "   ",
      streetAddress: "\t",
      city: " \n ",
      stateProvince: "  ",
      postalCode: "   ",
      country: " ",
    });
    expect(result.valid).toBe(false);
    expect(Object.keys(result.errors)).toHaveLength(6);
  });

  it("treats empty string fields as missing", () => {
    const result = validateAddress({
      recipientName: "",
      streetAddress: "",
      city: "",
      stateProvince: "",
      postalCode: "",
      country: "",
    });
    expect(result.valid).toBe(false);
    expect(Object.keys(result.errors)).toHaveLength(6);
  });

  it("accepts fields with leading/trailing whitespace but non-empty content", () => {
    const result = validateAddress({
      recipientName: " John Doe ",
      streetAddress: " 123 Main St ",
      city: " Springfield ",
      stateProvince: " IL ",
      postalCode: " 62701 ",
      country: " US ",
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
  });
});
