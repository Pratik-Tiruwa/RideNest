import { requireAuth } from "@/lib/apiAuth";
import { signSocketJwt } from "@/lib/socketJwt";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;

    const token = signSocketJwt({
      id: authResult.userId,
      role: authResult.role,
      expiresInSeconds: 300,
    });

    return NextResponse.json({ token }, { status: 200 });
  } catch (error) {
    console.error("Socket token error:", error);
    return NextResponse.json(
      { message: "Failed to generate socket token" },
      { status: 500 }
    );
  }
}
