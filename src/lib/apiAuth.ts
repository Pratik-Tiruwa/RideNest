import { auth } from "@/auth";
import { NextResponse } from "next/server";

type AuthSuccess = {
  error: null;
  userId: string;
  role: string;
  email: string;
};

type AuthFailure = {
  error: NextResponse;
};

function extractId(ref: unknown): string {
  if (ref && typeof ref === "object" && "_id" in ref) {
    return String((ref as { _id: unknown })._id);
  }
  return String(ref ?? "");
}

/**
 * Authenticates the incoming request via NextAuth and optionally checks allowed roles.
 * Returns HTTP 401 when unauthenticated and HTTP 403 when the role is not permitted.
 */
export async function requireAuth(
  allowedRoles?: string[]
): Promise<AuthSuccess | AuthFailure> {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      error: NextResponse.json({ message: "Unauthorized" }, { status: 401 }),
    };
  }

  if (allowedRoles && !allowedRoles.includes(session.user.role)) {
    return {
      error: NextResponse.json({ message: "Forbidden" }, { status: 403 }),
    };
  }

  return {
    error: null,
    userId: String(session.user.id),
    role: session.user.role,
    email: session.user.email ?? "",
  };
}

/**
 * Ensures the authenticated user matches the target resource owner.
 */
export function requireOwnership(
  ownerRef: unknown,
  userId: string
): NextResponse | null {
  if (extractId(ownerRef) !== String(userId)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }
  return null;
}

/**
 * Ensures the authenticated user is either the booking's customer or assigned driver.
 */
export function requireRideParticipant(
  booking: { user: unknown; driver: unknown },
  userId: string
): NextResponse | null {
  const isUser = extractId(booking.user) === String(userId);
  const isDriver = extractId(booking.driver) === String(userId);
  if (!isUser && !isDriver) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }
  return null;
}

/**
 * Logs an unexpected server error and returns a generic HTTP 500 response
 * without leaking internal stack or database details.
 */
export function serverError(
  context: string,
  error: unknown,
  extra?: Record<string, unknown>
): NextResponse {
  console.error(`${context}:`, error);
  return NextResponse.json(
    { ...extra, message: "Something went wrong" },
    { status: 500 }
  );
}
