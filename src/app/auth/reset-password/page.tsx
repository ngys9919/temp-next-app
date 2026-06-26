"use client";

import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { resetPasswordRequestAction, AuthFormState } from "../actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {pending ? "Sending..." : "Send reset link"}
    </button>
  );
}

export default function ResetPasswordRequestPage() {
  const initialState: AuthFormState = {};
  const [state, formAction] = useFormState(
    resetPasswordRequestAction,
    initialState
  );

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">
            Reset your password
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Enter your email address and we&apos;ll send you a link to reset
            your password.
          </p>
        </div>

        {state.error && (
          <div
            className="rounded-md bg-red-50 p-4"
            role="alert"
            aria-live="assertive"
          >
            <p className="text-sm text-red-700">{state.error}</p>
          </div>
        )}

        {state.success && (
          <div
            className="rounded-md bg-green-50 p-4"
            role="status"
            aria-live="polite"
          >
            <p className="text-sm text-green-700">
              If an account exists with that email address, a password reset link
              has been sent. Please check your inbox.
            </p>
          </div>
        )}

        {!state.success && (
          <form action={formAction} className="mt-8 space-y-6">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-gray-700"
              >
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm"
                placeholder="you@example.com"
              />
            </div>

            <SubmitButton />
          </form>
        )}

        <div className="text-center">
          <Link
            href="/auth/login"
            className="text-sm font-medium text-blue-600 hover:text-blue-500"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
