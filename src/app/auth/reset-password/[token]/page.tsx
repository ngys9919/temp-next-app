"use client";

import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { resetPasswordAction, AuthFormState } from "../../actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {pending ? "Resetting..." : "Reset password"}
    </button>
  );
}

export default function ResetPasswordTokenPage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const initialState: AuthFormState = {};
  const boundAction = resetPasswordAction.bind(null, token);
  const [state, formAction] = useFormState(boundAction, initialState);

  useEffect(() => {
    if (state.success) {
      // Redirect to login with success message after short delay
      const timeout = setTimeout(() => {
        router.push("/auth/login?reset=success");
      }, 2000);
      return () => clearTimeout(timeout);
    }
  }, [state.success, router]);

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">
            Set new password
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Enter your new password below.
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
              Your password has been reset successfully. Redirecting to sign
              in...
            </p>
          </div>
        )}

        {!state.success && (
          <form action={formAction} className="mt-8 space-y-6">
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="newPassword"
                  className="block text-sm font-medium text-gray-700"
                >
                  New password
                </label>
                <input
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm"
                  placeholder="••••••••"
                />
                <div className="mt-2 rounded-md bg-gray-50 p-3">
                  <p className="text-xs font-medium text-gray-700">
                    Password requirements:
                  </p>
                  <ul className="mt-1 list-inside list-disc space-y-1 text-xs text-gray-600">
                    <li>Minimum 8 characters</li>
                    <li>At least one uppercase letter</li>
                    <li>At least one lowercase letter</li>
                    <li>At least one digit</li>
                  </ul>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-sm font-medium text-gray-700"
                >
                  Confirm new password
                </label>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm"
                  placeholder="••••••••"
                />
              </div>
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
