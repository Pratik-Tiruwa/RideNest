import { requireAuth, requireOwnership, serverError } from "@/lib/apiAuth";
import { isNonEmptyString, requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import Booking from "@/models/booking.model";
import { emitToSocket } from "@/lib/socketEmit";
import { applyRateLimit } from "@/lib/rateLimit";
import razorpay from "@/lib/razorpay";

export async function POST(req: NextRequest) {
    try {
        const rateLimitRes = await applyRateLimit(req, "strict");
        if (rateLimitRes) return rateLimitRes;

        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        await connectDb();
        const {
            bookingId,
            razorpay_payment_id: paymentId,
            razorpay_signature: signature,
            razorpay_order_id: orderId,
        } = await req.json();

        const invalidId = requireValidObjectId(bookingId, "bookingId");
        if (invalidId) return invalidId;

        if (
            !isNonEmptyString(paymentId) ||
            !isNonEmptyString(signature) ||
            !isNonEmptyString(orderId)
        ) {
            return NextResponse.json(
                { success: false, message: "Missing payment verification details" },
                { status: 400 }
            );
        }

        const booking = await Booking.findById(bookingId);
        if (!booking) {
            return NextResponse.json(
                { success: false, message: "Booking not found" },
                { status: 404 }
            );
        }

        const forbidden = requireOwnership(booking.user, authResult.userId);
        if (forbidden) return forbidden;

        // Make verification retries safe without allowing a different payment to reuse this booking.
        if (booking.paymentStatus === "paid") {
            if (booking.razorpayPaymentId === paymentId && booking.razorpayOrderId === orderId) {
                return NextResponse.json({
                    success: true,
                    adminCommission: booking.adminCommission,
                    partnerAmount: booking.partnerAmount,
                });
            }

            return NextResponse.json(
                { success: false, message: "This booking has already been paid" },
                { status: 409 }
            );
        }

        if (
            booking.bookingStatus !== "awaiting_payment" ||
            booking.paymentStatus !== "pending"
        ) {
            return NextResponse.json(
                { success: false, message: "Booking is not awaiting payment" },
                { status: 409 }
            );
        }

        if (!booking.razorpayOrderId || booking.razorpayOrderId !== orderId) {
            return NextResponse.json(
                { success: false, message: "Payment order does not belong to this booking" },
                { status: 400 }
            );
        }

        const secret = process.env.RAZORPAY_KEY_SECRET;
        if (!secret) {
            throw new Error("RAZORPAY_KEY_SECRET is not configured");
        }

        const expectedSignature = crypto
            .createHmac("sha256", secret)
            .update(`${orderId}|${paymentId}`)
            .digest("hex");

        if (
            !/^[a-f0-9]{64}$/i.test(signature) ||
            !crypto.timingSafeEqual(
                Buffer.from(expectedSignature, "hex"),
                Buffer.from(signature, "hex")
            )
        ) {
            return NextResponse.json(
                { success: false, message: "Payment verification failed" },
                { status: 400 }
            );
        }

        const expectedAmount = Math.round(booking.fare * 100);
        const [order, payment] = await Promise.all([
            razorpay.orders.fetch(orderId),
            razorpay.payments.fetch(paymentId),
        ]);

        if (
            order.id !== booking.razorpayOrderId ||
            order.receipt !== booking._id.toString() ||
            order.amount !== expectedAmount ||
            order.currency !== "INR" ||
            order.status !== "paid" ||
            order.amount_paid !== expectedAmount
        ) {
            return NextResponse.json(
                { success: false, message: "Razorpay order details do not match this booking" },
                { status: 400 }
            );
        }

        if (
            payment.order_id !== orderId ||
            payment.amount !== expectedAmount ||
            payment.currency !== "INR" ||
            payment.status !== "captured" ||
            payment.captured !== true
        ) {
            return NextResponse.json(
                { success: false, message: "Payment has not been captured for the expected amount" },
                { status: 400 }
            );
        }

        const adminCommission = Number((booking.fare * 0.1).toFixed(2));
        const partnerAmount = Number((booking.fare - adminCommission).toFixed(2));

        // Atomic state transition prevents two verification requests from confirming the same booking.
        const updatedBooking = await Booking.findOneAndUpdate(
            {
                _id: booking._id,
                bookingStatus: "awaiting_payment",
                paymentStatus: "pending",
                razorpayOrderId: orderId,
            },
            {
                $set: {
                    adminCommission,
                    partnerAmount,
                    paymentStatus: "paid",
                    bookingStatus: "confirmed",
                    razorpayPaymentId: paymentId,
                },
            },
            { new: true, runValidators: true }
        );

        if (!updatedBooking) {
            const latestBooking = await Booking.findById(booking._id);
            if (
                latestBooking?.paymentStatus === "paid" &&
                latestBooking.razorpayPaymentId === paymentId
            ) {
                return NextResponse.json({
                    success: true,
                    adminCommission: latestBooking.adminCommission,
                    partnerAmount: latestBooking.partnerAmount,
                });
            }

            return NextResponse.json(
                { success: false, message: "Booking state changed during payment verification" },
                { status: 409 }
            );
        }

        try {
            await emitToSocket("/emit", {
                event: "booking-updated",
                userId: updatedBooking.driver,
                data: {
                    bookingId: updatedBooking._id,
                    bookingStatus: "confirmed",
                    paymentStatus: "paid",
                },
            });
        } catch (socketError) {
            console.error("Socket emit error:", socketError);
        }

        return NextResponse.json({ success: true, adminCommission, partnerAmount });
    } catch (error) {
        return serverError("payment/verify", error, { success: false });
    }
}
