import { requireAuth, requireOwnership, serverError } from "@/lib/apiAuth";
import { requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import razorpay from "@/lib/razorpay";
import Booking from "@/models/booking.model";
import { NextRequest, NextResponse } from "next/server";
import { applyRateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
    try {
        const rateLimitRes = await applyRateLimit(req, "strict");
        if (rateLimitRes) return rateLimitRes;

        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        await connectDb();
        const { bookingId } = await req.json();

        const invalidId = requireValidObjectId(bookingId, "bookingId");
        if (invalidId) return invalidId;

        const booking = await Booking.findById(bookingId)
        if (!booking) {
            return NextResponse.json(
                { message: "booking is not found" },
                { status: 404 }
            )
        }

        const forbidden = requireOwnership(booking.user, authResult.userId);
        if (forbidden) return forbidden;

        if (booking.bookingStatus !== "awaiting_payment") {
            return NextResponse.json(
                { message: "Booking is not awaiting payment" },
                { status: 400 }
            )
        }

        const order = await razorpay.orders.create({
            amount: booking.fare * 100,
            currency: "INR",
            receipt: booking._id.toString()
        })

        booking.bookingStatus = "awaiting_payment"
        await booking.save()

        return NextResponse.json(
            {
                orderId: order.id,
                amount: order.amount
            },
            { status: 200 }
        )
    } catch (error) {
        return serverError("payment/create", error);
    }
}