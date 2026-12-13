import { requireAuth, requireOwnership, serverError } from "@/lib/apiAuth";
import { isNonEmptyString, requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto"
import Booking from "@/models/booking.model";
import { emitToSocket } from "@/lib/socketEmit";
import { applyRateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
    try { 
        const rateLimitRes = await applyRateLimit(req, "strict");
        if(rateLimitRes) return rateLimitRes;

        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        await connectDb();
        const { bookingId, razorpay_payment_id, razorpay_signature, razorpay_order_id } = await req.json();

        const invalidId = requireValidObjectId(bookingId, "bookingId");
        if (invalidId) return invalidId;

        if (
            !isNonEmptyString(razorpay_payment_id) ||
            !isNonEmptyString(razorpay_signature) ||
            !isNonEmptyString(razorpay_order_id)
        ) {
            return NextResponse.json(
                { success: false, message: "Missing payment verification details" },
                { status: 400 }
            )
        }

        const booking = await Booking.findById(bookingId)
        if (!booking) {
            return NextResponse.json(
                { success: false, message: "booking not found" },
                { status: 404 }
            )
        }

        const forbidden = requireOwnership(booking.user, authResult.userId);
        if (forbidden) return forbidden;

        if (booking.bookingStatus !== "awaiting_payment") {
            return NextResponse.json(
                { success: false, message: "Booking is not awaiting payment" },
                { status: 400 }
            )
        }

        // generate signatrue on the server
        const generateSignature = crypto
            .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest('hex')

        // comapare generated signature with Razorpay signature 
        if (generateSignature !== razorpay_signature) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Payment verification failed"
                },
                { status: 400 }
            )
        }

        const adminCommission = booking.fare * 0.10
        const partnerAmount = booking.fare - adminCommission

        booking.adminCommission = adminCommission
        booking.partnerAmount = partnerAmount

        booking.paymentStatus = "paid"
        booking.bookingStatus = "confirmed"

        await booking.save() 

        try {
            await emitToSocket("/emit", { 
                event:"booking-updated", 
                userId:booking.driver, 
                data: {
                    bookingId:booking._id, 
                    bookingStatus:"confirmed",
                    paymentStatus:"paid"
                }
            });
        } catch (socketError) {
            console.log("Socket emit error: ", socketError); 
        }

        return NextResponse.json(
            { success: true, adminCommission, partnerAmount }
        )
    } catch (error) {
        return serverError("payment/verify", error, { success: false });
    }
}