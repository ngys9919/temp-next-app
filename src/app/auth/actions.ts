"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  login,
  register,
  resetPasswordRequest,
  resetPassword,
} from "@/services/auth.service";

export interface AuthFormState {
  error?: string;
  success?: boolean;
  fieldErrors?: Record<string, string>;
}

/**
 * Server action for login form submission.
 * On success: sets session_token cookie and redirects.
 * On failure: returns generic error or lockout message.
 */
export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const returnUrl = formData.get("returnUrl") as string;

  if (!email || !password) {
    return { error: "Please provide both email and password" };
  }

  const result = await login(email, password);

  if (!result.success) {
    return { error: result.error };
  }

  // Set session cookie
  const cookieStore = cookies();
  cookieStore.set("session_token", result.sessionToken!, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 60, // 30 minutes
  });

  redirect(returnUrl || "/");
}

/**
 * Server action for registration form submission.
 * On success: sets session_token cookie and redirects to /.
 * On failure: returns validation errors.
 */
export async function registerAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = formData.get("email") as string;
  const name = formData.get("name") as string;
  const password = formData.get("password") as string;

  if (!email || !name || !password) {
    return { error: "All fields are required" };
  }

  const result = await register(email, password, name);

  if (!result.success) {
    return { error: result.error };
  }

  // Set session cookie
  const cookieStore = cookies();
  cookieStore.set("session_token", result.sessionToken!, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 60, // 30 minutes
  });

  redirect("/");
}

/**
 * Server action for password reset request.
 * Always shows success message to prevent email enumeration.
 */
export async function resetPasswordRequestAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = formData.get("email") as string;

  if (!email) {
    return { error: "Please provide your email address" };
  }

  await resetPasswordRequest(email);

  // Always return success to prevent email enumeration
  return { success: true };
}

/**
 * Server action for password reset (with token).
 * Validates new password, confirms token, updates password.
 */
export async function resetPasswordAction(
  token: string,
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const newPassword = formData.get("newPassword") as string;
  const confirmPassword = formData.get("confirmPassword") as string;

  if (!newPassword || !confirmPassword) {
    return { error: "All fields are required" };
  }

  if (newPassword !== confirmPassword) {
    return { error: "Passwords do not match" };
  }

  const result = await resetPassword(token, newPassword);

  if (!result.success) {
    return { error: result.error };
  }

  return { success: true };
}
