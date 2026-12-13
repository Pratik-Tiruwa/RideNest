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

        const booking = await Booking.findById(bookingId);
        if (!booking) {
            return NextResponse.json(
                { message: "Booking not found" },
                { status: 404 }
            );
        }

        const forbidden = requireOwnership(booking.user, authResult.userId);
        if (forbidden) return forbidden;

        if (
            booking.bookingStatus !== "awaiting_payment" ||
            booking.paymentStatus !== "pending"
        ) {
            return NextResponse.json(
                { message: "Booking is not available for payment" },
                { status: 409 }
            );
        }

        const amount = Math.round(booking.fare * 100);
        if (!Number.isSafeInteger(amount) || amount <= 0) {
            return NextResponse.json(
                { message: "Booking has an invalid payment amount" },
                { status: 400 }
            );
        }

        // Reuse an existing order so retries do not create multiple payable orders.
        if (booking.razorpayOrderId) {
            const existingOrder = await razorpay.orders.fetch(booking.razorpayOrderId);
            if (
                existingOrder.receipt !== booking._id.toString() ||
                existingOrder.amount !== amount ||
                existingOrder.currency !== "INR"
            ) {
                return NextResponse.json(
                    { message: "Stored payment order does not match this booking" },
                    { status: 409 }
                );
            }

            return NextResponse.json({
                orderId: existingOrder.id,
                amount: existingOrder.amount,
                currency: existingOrder.currency,
            });
        }

        const order = await razorpay.orders.create({
            amount,
            currency: "INR",
            receipt: booking._id.toString(),
        });

        // Only one order can be attached to a booking, even if two requests race.
        const updatedBooking = await Booking.findOneAndUpdate(
            {
                _id: booking._id,
                bookingStatus: "awaiting_payment",
                paymentStatus: "pending",
                $or: [
                    { razorpayOrderId: { $exists: false } },
                    { razorpayOrderId: null },
                ],
            },
            { $set: { razorpayOrderId: order.id } },
            { new: true }
        );

        if (!updatedBooking) {
            const currentBooking = await Booking.findById(booking._id);
            if (!currentBooking?.razorpayOrderId) {
                return NextResponse.json(
                    { message: "Booking changed while creating the payment order" },
                    { status: 409 }
                );
            }

            const persistedOrder = await razorpay.orders.fetch(currentBooking.razorpayOrderId);
            return NextResponse.json({
                orderId: persistedOrder.id,
                amount: persistedOrder.amount,
                currency: persistedOrder.currency,
            });
        }

        return NextResponse.json({
            orderId: order.id,
            amount: order.amount,
            currency: order.currency,
        });
    } catch (error) {
        return serverError("payment/create", error);
    }
}
