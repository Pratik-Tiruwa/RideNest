import { requireAuth, requireOwnership } from "@/lib/apiAuth";
import { isNonEmptyString, requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import { NextRequest, NextResponse } from "next/server";
import { emitToSocket } from "@/lib/socketEmit";
import { applyRateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
    try {
        const rateLimitRes = await applyRateLimit(req, "otp");
        if (rateLimitRes) return rateLimitRes;

        const authResult = await requireAuth(["partner"]);
        if (authResult.error) return authResult.error;

        await connectDb();
        const { bookingId, otp } = await req.json();

        const invalidId = requireValidObjectId(bookingId, "bookingId");
        if (invalidId) return invalidId;

        if (!isNonEmptyString(otp)) {
            return NextResponse.json(
                { message: "Valid otp is required" },
                { status: 400 }
            )
        }
        const booking = await Booking.findById(bookingId).populate("user")

        if (!booking) {
            return NextResponse.json(
                { message: "booking not found" },
                { status: 404 }
            )
        }

        const forbidden = requireOwnership(booking.driver, authResult.userId);
        if (forbidden) return forbidden;

        if (booking.bookingStatus !== "started") {
            return NextResponse.json(
                { message: "Ride is not in started state" },
                { status: 400 }
            )
        }

        if (!booking.dropOtp) {
            return NextResponse.json(
                { message: "drop otp not generated" },
                { status: 400 }
            )
        }

        if (booking.dropOtp != otp) {
            return NextResponse.json(
                { message: "incorrect drop otp" },
                { status: 400 }
            )
        }

        if (booking.dropOtpExpires < new Date()) {
            return NextResponse.json(
                { message: "otp expired" },
                { status: 400 }
            )
        }

        if (booking.paymentStatus === "cash") {
            const adminCommission = booking.fare * 0.10
            const partnerAmount = booking.fare - adminCommission

            booking.adminCommission = adminCommission
            booking.partnerAmount = partnerAmount
        }

        booking.paymentStatus = "paid"

        booking.bookingStatus = "completed";
        booking.dropOtp = ""
        booking.dropOtpExpires = undefined;

        await booking.save();

        try {
            await emitToSocket("/emit-room", {
                room: `ride-${booking._id}`,
                event: "ride-status-update",
                data: { bookingStatus: "completed" }
            })
        } catch (socketError) {
            console.log("Socket emit room error : ", socketError)
        }

        return NextResponse.json(
            { message: "Drop otp verified" },
            { status: 200 }
        )
    } catch (error) {
        return NextResponse.json(
            { message: "drop otp verified error" },
            { status: 500 }
        )
    }
}