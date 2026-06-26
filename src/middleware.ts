import { NextRequest, NextResponse } from "next/server";

/**
 * Auth middleware for the Online Bookstore.
 *
 * - Validates session tokens on protected routes (/account/*, /checkout/*)
 * - Redirects unauthenticated users to /auth/login with a returnUrl
 * - Refreshes session expiry on each authenticated request (sliding window)
 * - Rate limits auth endpoints (/auth/login, /auth/register) to 10 req/min per IP
 *
 * Requirements: 3.3 (session expires after 30 min inactivity), 3.5 (lock after failures)
 */

// --- Rate Limiting (in-memory store) ---

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 10;

// In-memory rate limit store keyed by IP address
const rateLimitStore = new Map<string, RateLimitEntry>();

/**
 * Checks whether a given IP has exceeded the rate limit for auth endpoints.
 * Returns true if the request should be allowed, false if rate limited.
 */
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitStore.get(ip);

  if (!entry || now >= entry.resetAt) {
    // New window
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }

  entry.count++;
  return true;
}

/**
 * Periodically clean up expired entries to prevent memory leaks.
 * Runs every 5 minutes.
 */
function cleanupRateLimitStore() {
  const now = Date.now();
  rateLimitStore.forEach((entry, ip) => {
    if (now >= entry.resetAt) {
      rateLimitStore.delete(ip);
    }
  });
}

// Schedule cleanup every 5 minutes
if (typeof setInterval !== "undefined") {
  setInterval(cleanupRateLimitStore, 5 * 60 * 1000);
}

// --- Route matching helpers ---

const PROTECTED_ROUTES = ["/account", "/checkout"];
const RATE_LIMITED_ROUTES = ["/auth/login", "/auth/register"];

function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

function isRateLimitedRoute(pathname: string): boolean {
  return RATE_LIMITED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

// --- Middleware ---

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Rate limiting on auth endpoints
  if (isRateLimitedRoute(pathname)) {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";

    if (!checkRateLimit(ip)) {
      return new NextResponse(
        JSON.stringify({ error: "Too many requests. Please try again later." }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "60",
          },
        }
      );
    }
  }

  // Session validation on protected routes
  if (isProtectedRoute(pathname)) {
    const sessionToken = request.cookies.get("session_token")?.value;

    if (!sessionToken) {
      return redirectToLogin(request);
    }

    // Validate session via internal API route (Edge Runtime cannot use Node.js APIs)
    try {
      const validationUrl = new URL(
        "/api/auth/validate-session",
        request.url
      );

      const response = await fetch(validationUrl.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: sessionToken }),
      });

      if (!response.ok) {
        return redirectToLogin(request);
      }

      const { valid } = await response.json();

      if (!valid) {
        // Clear invalid session cookie and redirect
        const loginResponse = redirectToLogin(request);
        loginResponse.cookies.delete("session_token");
        return loginResponse;
      }

      // Session is valid; sliding window refresh happens in the API route
      return NextResponse.next();
    } catch (error) {
      // If validation service is unavailable, redirect to login for safety
      console.error("[middleware] Session validation error:", error);
      return redirectToLogin(request);
    }
  }

  return NextResponse.next();
}

/**
 * Builds a redirect response to /auth/login with a returnUrl query parameter
 * so the user can be redirected back after authentication.
 */
function redirectToLogin(request: NextRequest): NextResponse {
  const loginUrl = new URL("/auth/login", request.url);
  loginUrl.searchParams.set("returnUrl", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

// --- Middleware config ---
// Only run middleware on relevant routes to avoid unnecessary overhead
export const config = {
  matcher: [
    "/account/:path*",
    "/checkout/:path*",
    "/auth/login/:path*",
    "/auth/register/:path*",
    // Also match exact paths
    "/account",
    "/checkout",
    "/auth/login",
    "/auth/register",
  ],
};
