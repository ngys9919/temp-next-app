/**
 * @jest-environment node
 */
import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock external dependencies to prevent Prisma ESM/WASM loading
jest.mock("ioredis", () => jest.fn());
jest.mock("pg", () => ({ Pool: jest.fn() }));
jest.mock("@prisma/adapter-pg", () => ({ PrismaPg: jest.fn() }));
jest.mock("@/generated/prisma/client", () => ({ PrismaClient: jest.fn() }));
jest.mock("@/lib/redis", () => ({
  redis: { get: jest.fn(), set: jest.fn(), del: jest.fn(), expire: jest.fn() },
}));
jest.mock("@/lib/prisma", () => ({ __esModule: true, default: {} }));
jest.mock("@/lib/session", () => ({
  createSession: jest.fn(),
  destroySession: jest.fn(),
}));
jest.mock("bcrypt", () => ({ hash: jest.fn(), compare: jest.fn() }));

import {
  validatePasswordPolicy,
  register,
  login,
  logout,
  resetPasswordRequest,
  resetPassword,
} from "./auth.service";
import type { AuthDeps } from "./auth.service";

function createMockDeps(): AuthDeps {
  return {
    db: {
      customer: {
        findUnique: jest.fn<AuthDeps["db"]["customer"]["findUnique"]>(),
        create: jest.fn<AuthDeps["db"]["customer"]["create"]>(),
        update: jest.fn<AuthDeps["db"]["customer"]["update"]>(),
      },
      passwordResetToken: {
        create:
          jest.fn<AuthDeps["db"]["passwordResetToken"]["create"]>(),
        findFirst:
          jest.fn<AuthDeps["db"]["passwordResetToken"]["findFirst"]>(),
      },
      $transaction: jest.fn<AuthDeps["db"]["$transaction"]>(),
    },
    hash: jest.fn<AuthDeps["hash"]>(),
    compare: jest.fn<AuthDeps["compare"]>(),
    createSession: jest.fn<AuthDeps["createSession"]>(),
    destroySession: jest.fn<AuthDeps["destroySession"]>(),
  };
}

describe("auth.service", () => {
  let deps: ReturnType<typeof createMockDeps>;

  beforeEach(() => {
    deps = createMockDeps();
  });

  describe("validatePasswordPolicy", () => {
    it("accepts a valid password", () => {
      const result = validatePasswordPolicy("Abcdefg1");
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("rejects password shorter than 8 characters", () => {
      const result = validatePasswordPolicy("Ab1cdef");
      expect(result.valid).toBe(false);
      expect(result.errors).toContain(
        "Password must be at least 8 characters long"
      );
    });

    it("rejects password without uppercase letter", () => {
      const result = validatePasswordPolicy("abcdefg1");
      expect(result.valid).toBe(false);
      expect(result.errors).toContain(
        "Password must contain at least one uppercase letter"
      );
    });

    it("rejects password without lowercase letter", () => {
      const result = validatePasswordPolicy("ABCDEFG1");
      expect(result.valid).toBe(false);
      expect(result.errors).toContain(
        "Password must contain at least one lowercase letter"
      );
    });

    it("rejects password without digit", () => {
      const result = validatePasswordPolicy("Abcdefgh");
      expect(result.valid).toBe(false);
      expect(result.errors).toContain(
        "Password must contain at least one digit"
      );
    });

    it("returns multiple errors for password violating multiple rules", () => {
      const result = validatePasswordPolicy("abc");
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe("register", () => {
    it("returns error when password policy is not met", async () => {
      const result = await register("user@example.com", "weak", "Test", deps);
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it("returns error when email is already in use", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue({
        id: "existing-id",
        email: "user@example.com",
        passwordHash: "hash",
        failedLoginAttempts: 0,
        lockedUntil: null,
      });

      const result = await register(
        "user@example.com",
        "ValidPass1",
        "Test User",
        deps
      );
      expect(result.success).toBe(false);
      expect(result.error).toBe("Email address is already in use");
    });

    it("creates customer and session on successful registration", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue(null);
      (deps.hash as jest.Mock).mockResolvedValue("hashed_password");
      (deps.db.customer.create as jest.Mock).mockResolvedValue({
        id: "new-customer-id",
      });
      (deps.createSession as jest.Mock).mockResolvedValue("session-token-123");

      const result = await register(
        "user@example.com",
        "ValidPass1",
        "Test User",
        deps
      );

      expect(result.success).toBe(true);
      expect(result.sessionToken).toBe("session-token-123");
      expect(result.customerId).toBe("new-customer-id");
      expect(deps.db.customer.create).toHaveBeenCalled();
      expect(deps.createSession).toHaveBeenCalledWith("new-customer-id");
    });

    it("normalizes email to lowercase", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue(null);
      (deps.hash as jest.Mock).mockResolvedValue("hashed_password");
      (deps.db.customer.create as jest.Mock).mockResolvedValue({
        id: "new-customer-id",
      });
      (deps.createSession as jest.Mock).mockResolvedValue("token");

      await register("User@Example.COM", "ValidPass1", "Test User", deps);

      expect(deps.db.customer.findUnique).toHaveBeenCalledWith({
        where: { email: "user@example.com" },
      });
    });
  });

  describe("login", () => {
    const mockCustomer = {
      id: "customer-id",
      email: "user@example.com",
      passwordHash: "hashed_password",
      failedLoginAttempts: 0,
      lockedUntil: null,
    };

    it("returns generic error when customer not found", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await login("unknown@example.com", "password", deps);
      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid email or password");
    });

    it("returns lockout error when account is locked", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue({
        ...mockCustomer,
        lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
      });

      const result = await login("user@example.com", "password", deps);
      expect(result.success).toBe(false);
      expect(result.error).toBe(
        "Account is temporarily locked. Please try again later."
      );
    });

    it("increments failed attempts on wrong password", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue(
        mockCustomer
      );
      (deps.compare as jest.Mock).mockResolvedValue(false);
      (deps.db.customer.update as jest.Mock).mockResolvedValue({});

      const result = await login("user@example.com", "wrongpassword", deps);
      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid email or password");
      expect(deps.db.customer.update).toHaveBeenCalledWith({
        where: { id: "customer-id" },
        data: { failedLoginAttempts: 1 },
      });
    });

    it("locks account after 3 failed attempts", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue({
        ...mockCustomer,
        failedLoginAttempts: 2,
      });
      (deps.compare as jest.Mock).mockResolvedValue(false);
      (deps.db.customer.update as jest.Mock).mockResolvedValue({});

      const result = await login("user@example.com", "wrongpassword", deps);
      expect(result.success).toBe(false);
      expect(result.error).toBe(
        "Account is temporarily locked. Please try again later."
      );
      expect(deps.db.customer.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "customer-id" },
          data: expect.objectContaining({
            failedLoginAttempts: 3,
            lockedUntil: expect.any(Date),
          }),
        })
      );
    });

    it("resets failed attempts and creates session on successful login", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue(
        mockCustomer
      );
      (deps.compare as jest.Mock).mockResolvedValue(true);
      (deps.db.customer.update as jest.Mock).mockResolvedValue({});
      (deps.createSession as jest.Mock).mockResolvedValue("session-token-456");

      const result = await login("user@example.com", "ValidPass1", deps);
      expect(result.success).toBe(true);
      expect(result.sessionToken).toBe("session-token-456");
      expect(result.customerId).toBe("customer-id");
      expect(deps.db.customer.update).toHaveBeenCalledWith({
        where: { id: "customer-id" },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    });

    it("allows login after lock period expires", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue({
        ...mockCustomer,
        failedLoginAttempts: 3,
        lockedUntil: new Date(Date.now() - 1000),
      });
      (deps.compare as jest.Mock).mockResolvedValue(true);
      (deps.db.customer.update as jest.Mock).mockResolvedValue({});
      (deps.createSession as jest.Mock).mockResolvedValue("session-token-789");

      const result = await login("user@example.com", "ValidPass1", deps);
      expect(result.success).toBe(true);
      expect(result.sessionToken).toBe("session-token-789");
    });
  });

  describe("logout", () => {
    it("destroys the session", async () => {
      (deps.destroySession as jest.Mock).mockResolvedValue(undefined);

      await logout("session-token-123", deps);
      expect(deps.destroySession).toHaveBeenCalledWith("session-token-123");
    });
  });

  describe("resetPasswordRequest", () => {
    it("creates a token when customer exists", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue({
        id: "customer-id",
        email: "user@example.com",
        passwordHash: "hash",
        failedLoginAttempts: 0,
        lockedUntil: null,
      });
      (deps.db.passwordResetToken.create as jest.Mock).mockResolvedValue({});

      await resetPasswordRequest("user@example.com", deps);

      expect(deps.db.passwordResetToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          customerId: "customer-id",
          tokenHash: expect.any(String),
          expiresAt: expect.any(Date),
        }),
      });
    });

    it("does not reveal if email does not exist", async () => {
      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue(null);

      await resetPasswordRequest("nonexistent@example.com", deps);
      expect(deps.db.passwordResetToken.create).not.toHaveBeenCalled();
    });

    it("stores token with 60-minute expiry", async () => {
      const now = Date.now();
      jest.spyOn(Date, "now").mockReturnValue(now);

      (deps.db.customer.findUnique as jest.Mock).mockResolvedValue({
        id: "customer-id",
        email: "user@example.com",
        passwordHash: "hash",
        failedLoginAttempts: 0,
        lockedUntil: null,
      });
      (deps.db.passwordResetToken.create as jest.Mock).mockResolvedValue({});

      await resetPasswordRequest("user@example.com", deps);

      const call = (deps.db.passwordResetToken.create as jest.Mock).mock
        .calls[0]![0] as { data: { expiresAt: Date } };
      const expiresAt = call.data.expiresAt;
      const expectedExpiry = new Date(now + 60 * 60 * 1000);
      expect(expiresAt.getTime()).toBe(expectedExpiry.getTime());

      jest.restoreAllMocks();
    });
  });

  describe("resetPassword", () => {
    it("returns error when password policy is not met", async () => {
      const result = await resetPassword("valid-token", "weak", deps);
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it("returns error when token is invalid or expired", async () => {
      (deps.db.passwordResetToken.findFirst as jest.Mock).mockResolvedValue(
        null
      );

      const result = await resetPassword("invalid-token", "ValidPass1", deps);
      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid or expired reset token");
    });

    it("updates password and marks token as used on success", async () => {
      (deps.db.passwordResetToken.findFirst as jest.Mock).mockResolvedValue({
        id: "token-id",
        customerId: "customer-id",
      });
      (deps.hash as jest.Mock).mockResolvedValue("new_hashed_password");
      (deps.db.$transaction as jest.Mock).mockResolvedValue([{}, {}]);

      const result = await resetPassword("valid-token", "NewValidPass1", deps);
      expect(result.success).toBe(true);
      expect(result.customerId).toBe("customer-id");
      expect(deps.db.$transaction).toHaveBeenCalled();
    });
  });
});
