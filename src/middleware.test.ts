/**
 * @jest-environment node
 */
import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import { NextRequest } from "next/server";

// Mock fetch globally for session validation calls
const mockFetch = jest.fn() as jest.MockedFunction<typeof fetch>;
global.fetch = mockFetch;

// Import middleware after mocking
import { middleware } from "./middleware";

function createRequest(
  url: string,
  options?: {
    cookies?: Record<string, string>;
    headers?: Record<string, string>;
    method?: string;
  }
): NextRequest {
  const fullUrl = `http://localhost:3000${url}`;
  const request = new NextRequest(fullUrl, {
    method: options?.method || "GET",
    headers: options?.headers ? new Headers(options.headers) : undefined,
  });

  if (options?.cookies) {
    for (const [name, value] of Object.entries(options.cookies)) {
      request.cookies.set(name, value);
    }
  }

  return request;
}

describe("Auth Middleware", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  describe("Protected routes - unauthenticated", () => {
    it("redirects to login when no session cookie on /account", async () => {
      const request = createRequest("/account");
      const response = await middleware(request);

      expect(response.status).toBe(307);
      const location = response.headers.get("location");
      expect(location).toContain("/auth/login");
      expect(location).toContain("returnUrl=%2Faccount");
    });

    it("redirects to login when no session cookie on /account/orders", async () => {
      const request = createRequest("/account/orders");
      const response = await middleware(request);

      expect(response.status).toBe(307);
      const location = response.headers.get("location");
      expect(location).toContain("/auth/login");
      expect(location).toContain("returnUrl=%2Faccount%2Forders");
    });

    it("redirects to login when no session cookie on /checkout", async () => {
      const request = createRequest("/checkout");
      const response = await middleware(request);

      expect(response.status).toBe(307);
      const location = response.headers.get("location");
      expect(location).toContain("/auth/login");
      expect(location).toContain("returnUrl=%2Fcheckout");
    });
  });

  describe("Protected routes - authenticated", () => {
    it("allows access when session is valid", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ valid: true, userId: "user-123" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

      const request = createRequest("/account", {
        cookies: { session_token: "valid-token-abc" },
      });
      const response = await middleware(request);

      expect(response.status).toBe(200);
      expect(response.headers.get("location")).toBeNull();
    });

    it("redirects to login when session is invalid", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ valid: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

      const request = createRequest("/account", {
        cookies: { session_token: "expired-token" },
      });
      const response = await middleware(request);

      expect(response.status).toBe(307);
      const location = response.headers.get("location");
      expect(location).toContain("/auth/login");
    });

    it("redirects to login when validation API returns error", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response("Internal Server Error", { status: 500 })
      );

      const request = createRequest("/checkout", {
        cookies: { session_token: "some-token" },
      });
      const response = await middleware(request);

      expect(response.status).toBe(307);
      const location = response.headers.get("location");
      expect(location).toContain("/auth/login");
    });

    it("redirects to login when fetch throws an error", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      const request = createRequest("/account", {
        cookies: { session_token: "some-token" },
      });
      const response = await middleware(request);

      expect(response.status).toBe(307);
      const location = response.headers.get("location");
      expect(location).toContain("/auth/login");
    });

    it("calls validation API with correct token", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ valid: true, userId: "user-123" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

      const request = createRequest("/account", {
        cookies: { session_token: "my-session-token" },
      });
      await middleware(request);

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, opts] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(url).toContain("/api/auth/validate-session");
      expect(opts.method).toBe("POST");
      const body = JSON.parse(opts.body as string);
      expect(body.token).toBe("my-session-token");
    });
  });

  describe("Public routes", () => {
    it("allows access to /books without authentication", async () => {
      const request = createRequest("/books");
      const response = await middleware(request);

      expect(response.status).toBe(200);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("allows access to /search without authentication", async () => {
      const request = createRequest("/search");
      const response = await middleware(request);

      expect(response.status).toBe(200);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("allows access to / without authentication", async () => {
      const request = createRequest("/");
      const response = await middleware(request);

      expect(response.status).toBe(200);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("allows access to /cart without authentication", async () => {
      const request = createRequest("/cart");
      const response = await middleware(request);

      expect(response.status).toBe(200);
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("Rate limiting on auth endpoints", () => {
    it("allows requests under the rate limit", async () => {
      const request = createRequest("/auth/login", {
        headers: { "x-forwarded-for": "192.168.1.100" },
        method: "POST",
      });

      const response = await middleware(request);
      expect(response.status).toBe(200);
    });

    it("returns 429 after exceeding rate limit", async () => {
      const ip = "10.0.0.99";

      // Send 10 requests (should all pass)
      for (let i = 0; i < 10; i++) {
        const request = createRequest("/auth/login", {
          headers: { "x-forwarded-for": ip },
          method: "POST",
        });
        const response = await middleware(request);
        expect(response.status).toBe(200);
      }

      // 11th request should be rate limited
      const request = createRequest("/auth/login", {
        headers: { "x-forwarded-for": ip },
        method: "POST",
      });
      const response = await middleware(request);
      expect(response.status).toBe(429);

      const body = await response.json();
      expect(body.error).toContain("Too many requests");
      expect(response.headers.get("Retry-After")).toBe("60");
    });

    it("rate limits /auth/register as well", async () => {
      const ip = "10.0.0.200";

      // Exhaust the rate limit
      for (let i = 0; i < 10; i++) {
        const request = createRequest("/auth/register", {
          headers: { "x-forwarded-for": ip },
          method: "POST",
        });
        await middleware(request);
      }

      // Next request should be limited
      const request = createRequest("/auth/register", {
        headers: { "x-forwarded-for": ip },
        method: "POST",
      });
      const response = await middleware(request);
      expect(response.status).toBe(429);
    });

    it("does not rate limit different IPs", async () => {
      // Use a unique IP that hasn't been used before
      const request = createRequest("/auth/login", {
        headers: { "x-forwarded-for": "172.16.0.1" },
        method: "POST",
      });
      const response = await middleware(request);
      expect(response.status).toBe(200);
    });
  });
});
