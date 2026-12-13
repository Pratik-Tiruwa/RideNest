import { requireAuth, requireRideParticipant, serverError } from "@/lib/apiAuth";
import { isNonEmptyString, requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db"
import Booking from "@/models/booking.model";
import ChatMessage from "@/models/chatMessage.model";
import { NextRequest, NextResponse } from "next/server"
import { applyRateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
    try {
        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        const rateLimitRes = await applyRateLimit(req, "general", authResult.userId);
        if (rateLimitRes) return rateLimitRes;

        await connectDb();

        const { bookingId, text } = await req.json();

        const invalidId = requireValidObjectId(bookingId, "bookingId");
        if (invalidId) return invalidId;

        if (!isNonEmptyString(text)) {
            return NextResponse.json(
                { message: "text is required" },
                { status: 400 }
            )
        }

        const booking = await Booking.findById(bookingId).select("user driver");
        if (!booking) {
            return NextResponse.json(
                { message: "Booking not found" },
                { status: 404 }
            )
        }

        const forbidden = requireRideParticipant(booking, authResult.userId);
        if (forbidden) return forbidden;

        const sender = String(booking.user) === authResult.userId ? "user" : "driver";

        const msg = await ChatMessage.create({
            bookingId, sender, text
        })

        return NextResponse.json(
            msg,
            { status: 200 }
        )

    } catch (error) {
        return serverError("chat/sender", error);
    }
}