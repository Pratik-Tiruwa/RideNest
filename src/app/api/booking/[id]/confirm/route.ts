import { requireAuth, requireOwnership, serverError } from "@/lib/apiAuth";
import { requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import { NextRequest, NextResponse } from "next/server";
import { emitToSocket } from "@/lib/socketEmit";

export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        await connectDb();
        const bookingId = (await context.params).id;

        const invalidId = requireValidObjectId(bookingId, "bookingId");
        if (invalidId) return invalidId;

        const booking = await Booking.findById(bookingId);
        if (!booking) {
            return NextResponse.json(
                { success: false, message: "Booking not found" },
                { status: 404 }
            );
        }

        const forbidden = requireOwnership(booking.user, authResult.userId);
        if (forbidden) return forbidden;

        if (booking.razorpayOrderId) {
            return NextResponse.json(
                {
                    success: false,
                    message: "An online payment order already exists for this booking. Complete that payment or create a new booking.",
                },
                { status: 409 }
            );
        }

        // The conditional update prevents cash confirmation racing with online payment verification.
        const confirmedBooking = await Booking.findOneAndUpdate(
            {
                _id: booking._id,
                user: authResult.userId,
                bookingStatus: "awaiting_payment",
                paymentStatus: "pending",
                $or: [
                    { razorpayOrderId: { $exists: false } },
                    { razorpayOrderId: null },
                ],
            },
            {
                $set: {
                    paymentStatus: "cash",
                    bookingStatus: "confirmed",
                },
            },
            { new: true, runValidators: true }
        );

        if (!confirmedBooking) {
            return NextResponse.json(
                { success: false, message: "Booking state changed. Refresh and try again." },
                { status: 409 }
            );
        }

        try {
            await emitToSocket("/emit", {
                event: "booking-updated",
                userId: confirmedBooking.driver,
                data: {
                    bookingId: confirmedBooking._id,
                    bookingStatus: "confirmed",
                    paymentStatus: "cash",
                },
            });
        } catch (socketError) {
            console.error("Socket emit error:", socketError);
        }

        return NextResponse.json({ success: true }, { status: 200 });
    } catch (error) {
        return serverError("booking/confirm", error, { success: false });
    }
}
