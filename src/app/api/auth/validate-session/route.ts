import { NextRequest, NextResponse } from "next/server";
import { validateSession, refreshSession } from "@/lib/session";

/**
 * Internal API route for session validation and refresh.
 * Called by the middleware (Edge Runtime) since it cannot use Node.js APIs directly.
 *
 * POST /api/auth/validate-session
 * Body: { token: string }
 * Returns: { valid: boolean, userId?: string }
 */
export async function POST(request: NextRequest) {
  try {
    const { token } = await request.json();

    if (!token || typeof token !== "string") {
      return NextResponse.json({ valid: false }, { status: 200 });
    }

    const userId = await validateSession(token);

    if (!userId) {
      return NextResponse.json({ valid: false }, { status: 200 });
    }

    // Refresh session expiry (sliding window)
    await refreshSession(token);

    return NextResponse.json({ valid: true, userId }, { status: 200 });
  } catch (error) {
    console.error("[validate-session] Error:", error);
    return NextResponse.json({ valid: false }, { status: 200 });
  }
}
