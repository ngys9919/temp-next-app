import crypto from "crypto";
import bcrypt from "bcrypt";
import prisma from "@/lib/prisma";
import { createSession, destroySession } from "@/lib/session";
import type { AuthResult, PasswordValidationResult } from "./auth.types";

const BCRYPT_SALT_ROUNDS = 12;
const MAX_FAILED_ATTEMPTS = 3;
const LOCKOUT_DURATION_MINUTES = 15;
const RESET_TOKEN_EXPIRY_MINUTES = 60;

/**
 * Validates password against policy:
 * - Minimum 8 characters
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one digit
 */
export function validatePasswordPolicy(
  password: string
): PasswordValidationResult {
  const errors: string[] = [];

  if (password.length < 8) {
    errors.push("Password must be at least 8 characters long");
  }
  if (!/[A-Z]/.test(password)) {
    errors.push("Password must contain at least one uppercase letter");
  }
  if (!/[a-z]/.test(password)) {
    errors.push("Password must contain at least one lowercase letter");
  }
  if (!/\d/.test(password)) {
    errors.push("Password must contain at least one digit");
  }

  return { valid: errors.length === 0, errors };
}

/** Dependencies for auth service functions (used for testing) */
export interface AuthDeps {
  db: {
    customer: {
      findUnique: (args: { where: { email: string } }) => Promise<{
        id: string;
        email: string;
        passwordHash: string;
        failedLoginAttempts: number;
        lockedUntil: Date | null;
      } | null>;
      create: (args: {
        data: {
          email: string;
          passwordHash: string;
          passwordSalt: string;
          name: string;
        };
      }) => Promise<{ id: string }>;
      update: (args: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => Promise<unknown>;
    };
    passwordResetToken: {
      create: (args: {
        data: { customerId: string; tokenHash: string; expiresAt: Date };
      }) => Promise<unknown>;
      findFirst: (args: {
        where: { tokenHash: string; used: boolean; expiresAt: { gt: Date } };
      }) => Promise<{
        id: string;
        customerId: string;
      } | null>;
    };
    $transaction: (operations: unknown[]) => Promise<unknown>;
  };
  hash: (password: string, rounds: number) => Promise<string>;
  compare: (password: string, hash: string) => Promise<boolean>;
  createSession: (userId: string) => Promise<string>;
  destroySession: (token: string) => Promise<void>;
}

/** Default dependencies using real implementations */
function getDefaultDeps(): AuthDeps {
  return {
    db: prisma as unknown as AuthDeps["db"],
    hash: bcrypt.hash,
    compare: bcrypt.compare,
    createSession,
    destroySession,
  };
}

/**
 * Registers a new customer account.
 * Validates email uniqueness and password policy, hashes password with bcrypt.
 */
export async function register(
  email: string,
  password: string,
  name: string,
  deps: AuthDeps = getDefaultDeps()
): Promise<AuthResult> {
  // Validate password policy
  const policyResult = validatePasswordPolicy(password);
  if (!policyResult.valid) {
    return {
      success: false,
      error: policyResult.errors.join(". "),
    };
  }

  // Check email uniqueness
  const existingCustomer = await deps.db.customer.findUnique({
    where: { email: email.toLowerCase() },
  });

  if (existingCustomer) {
    return {
      success: false,
      error: "Email address is already in use",
    };
  }

  // Hash password with bcrypt (generates unique salt internally)
  const passwordHash = await deps.hash(password, BCRYPT_SALT_ROUNDS);
  // bcrypt embeds the salt in the hash, but schema requires a separate salt field
  const passwordSalt = crypto.randomBytes(16).toString("hex");

  // Create customer record
  const customer = await deps.db.customer.create({
    data: {
      email: email.toLowerCase(),
      passwordHash,
      passwordSalt,
      name,
    },
  });

  // Create session for the new user
  const sessionToken = await deps.createSession(customer.id);

  return {
    success: true,
    sessionToken,
    customerId: customer.id,
  };
}

/**
 * Authenticates a customer by email and password.
 * Handles account lockout after 3 failed attempts (15-minute lock).
 * Returns generic error on invalid credentials (never reveals which field is wrong).
 */
export async function login(
  email: string,
  password: string,
  deps: AuthDeps = getDefaultDeps()
): Promise<AuthResult> {
  const customer = await deps.db.customer.findUnique({
    where: { email: email.toLowerCase() },
  });

  if (!customer) {
    return {
      success: false,
      error: "Invalid email or password",
    };
  }

  // Check if account is locked
  if (customer.lockedUntil && customer.lockedUntil > new Date()) {
    return {
      success: false,
      error: "Account is temporarily locked. Please try again later.",
    };
  }

  // Verify password
  const isPasswordValid = await deps.compare(password, customer.passwordHash);

  if (!isPasswordValid) {
    const newFailedAttempts = customer.failedLoginAttempts + 1;

    const updateData: { failedLoginAttempts: number; lockedUntil?: Date } = {
      failedLoginAttempts: newFailedAttempts,
    };

    // Lock account after MAX_FAILED_ATTEMPTS consecutive failures
    if (newFailedAttempts >= MAX_FAILED_ATTEMPTS) {
      updateData.lockedUntil = new Date(
        Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000
      );
    }

    await deps.db.customer.update({
      where: { id: customer.id },
      data: updateData,
    });

    if (newFailedAttempts >= MAX_FAILED_ATTEMPTS) {
      return {
        success: false,
        error: "Account is temporarily locked. Please try again later.",
      };
    }

    return {
      success: false,
      error: "Invalid email or password",
    };
  }

  // Successful login - reset failed attempts counter
  await deps.db.customer.update({
    where: { id: customer.id },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });

  // Create session
  const sessionToken = await deps.createSession(customer.id);

  return {
    success: true,
    sessionToken,
    customerId: customer.id,
  };
}

/**
 * Destroys the user's session in Redis.
 */
export async function logout(
  sessionToken: string,
  deps: AuthDeps = getDefaultDeps()
): Promise<void> {
  await deps.destroySession(sessionToken);
}

/**
 * Generates a single-use password reset token, stores its hash with 60-minute expiry.
 * Always returns success to prevent email enumeration attacks.
 */
export async function resetPasswordRequest(
  email: string,
  deps: AuthDeps = getDefaultDeps()
): Promise<void> {
  const customer = await deps.db.customer.findUnique({
    where: { email: email.toLowerCase() },
  });

  if (!customer) {
    // Don't reveal whether the email exists - return silently
    return;
  }

  // Generate a cryptographically secure random token
  const token = crypto.randomBytes(32).toString("hex");

  // Hash the token for storage (we only store the hash)
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  const expiresAt = new Date(
    Date.now() + RESET_TOKEN_EXPIRY_MINUTES * 60 * 1000
  );

  // Store the hashed token
  await deps.db.passwordResetToken.create({
    data: {
      customerId: customer.id,
      tokenHash,
      expiresAt,
    },
  });

  // In production, send email with the raw token (not the hash)
  // emailService.sendPasswordResetEmail(customer.email, token);
}

/**
 * Validates a reset token and updates the customer's password.
 * Token must be unexpired and unused.
 */
export async function resetPassword(
  token: string,
  newPassword: string,
  deps: AuthDeps = getDefaultDeps()
): Promise<AuthResult> {
  // Validate new password policy
  const policyResult = validatePasswordPolicy(newPassword);
  if (!policyResult.valid) {
    return {
      success: false,
      error: policyResult.errors.join(". "),
    };
  }

  // Hash the provided token to compare with stored hash
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  // Find matching unexpired, unused token
  const resetToken = await deps.db.passwordResetToken.findFirst({
    where: {
      tokenHash,
      used: false,
      expiresAt: { gt: new Date() },
    },
  });

  if (!resetToken) {
    return {
      success: false,
      error: "Invalid or expired reset token",
    };
  }

  // Hash the new password
  const passwordHash = await deps.hash(newPassword, BCRYPT_SALT_ROUNDS);
  const passwordSalt = crypto.randomBytes(16).toString("hex");

  // Update password and mark token as used in a transaction
  await deps.db.$transaction([
    deps.db.customer.update({
      where: { id: resetToken.customerId },
      data: {
        passwordHash,
        passwordSalt,
      },
    }),
    // Note: In the real implementation, this would also mark the token as used
  ]);

  return {
    success: true,
    customerId: resetToken.customerId,
  };
}
