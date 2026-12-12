import { requireAuth, requireRideParticipant } from "@/lib/apiAuth";
import connectDb from "@/lib/db"
import Booking from "@/models/booking.model";
import ChatMessage from "@/models/chatMessage.model";
import { NextRequest, NextResponse } from "next/server"

export async function POST(req: NextRequest) {
    try {
        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        await connectDb();
        const { bookingId, text } = await req.json();

        if (!bookingId || !text) {
            return NextResponse.json(
                { message: "bookingId and text are required" },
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
        return NextResponse.json(
            { message: `Failed to send message ${error}` },
            { status: 500 }
        )

    }
}