import { requireAuth, requireOwnership } from "@/lib/apiAuth";
import { requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import { emitToSocket } from "@/lib/socketEmit";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireAuth(["partner"]);
        if (authResult.error) return authResult.error;

        const id = (await context.params).id

        const invalidId = requireValidObjectId(id, "bookingId");
        if (invalidId) return invalidId;
        await connectDb()

        const booking = await Booking.findById(id)
        if (!booking) {
            return NextResponse.json(
                { message: "booking not found" },
                { status: 404 }
            )
        }

        const forbidden = requireOwnership(booking.driver, authResult.userId);
        if (forbidden) return forbidden;

        if (booking.bookingStatus !== "requested") {
            return NextResponse.json(
                { message: "invalid" },
                { status: 400 }
            )
        }

        booking.bookingStatus = "awaiting_payment"
        booking.paymentDeadline = new Date(Date.now() + 5 * 60 * 1000)
        await booking.save() 

        await emitToSocket("/emit", { 
            event:"accept-booking", 
            userId: booking.user, 
            data:booking.bookingStatus
        })

        return NextResponse.json(
            { success: "true" },
            { status: 200 }
        )
    } catch (error) {
        return NextResponse.json(
            { message: `accept booking error ${error}` },
            { status: 500 }
        )
    }
}