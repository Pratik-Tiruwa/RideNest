import { requireAuth } from "@/lib/apiAuth";
import connectDb from "@/lib/db";
import { generateZegoToken04 } from "@/lib/zegoToken";
import User from "@/models/user.model";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;

    const { roomId } = await req.json();
    if (typeof roomId !== "string" || !roomId.trim()) {
      return NextResponse.json(
        { message: "roomId is required" },
        { status: 400 }
      );
    }

    const appId = Number(process.env.NEXT_PUBLIC_ZEGO_APP_ID);
    const serverSecret = process.env.ZEGO_SERVER_SECRET;
    if (!Number.isFinite(appId) || !serverSecret) {
      return NextResponse.json(
        { message: "Video KYC configuration missing" },
        { status: 500 }
      );
    }

    await connectDb();
    const user = await User.findById(authResult.userId).select(
      "name email role videoKycRoomId videoKycStatus"
    );
    if (!user) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    const trimmedRoomId = roomId.trim();
    const isAdmin = authResult.role === "admin";
    const isAssignedPartner =
      authResult.role === "partner" && user.videoKycRoomId === trimmedRoomId;

    if (!isAdmin && !isAssignedPartner) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const userName = isAdmin ? "Admin" : `${user.name} (${user.email})`;
    const token = generateZegoToken04({
      appId,
      serverSecret,
      userId: String(user._id),
      effectiveTimeInSeconds: 3600,
    });

    return NextResponse.json(
      {
        token,
        appId,
        userId: String(user._id),
        userName,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Video KYC token error:", error);
    return NextResponse.json(
      { message: "Failed to generate video KYC token" },
      { status: 500 }
    );
  }
}
