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

        if (booking.bookingStatus !== "confirmed") {
            return NextResponse.json(
                { message: "Ride is not in confirmed state" },
                { status: 400 }
            )
        }

        if (!booking.pickUpOtp) {
            return NextResponse.json(
                { message: "pickup otp not generated" },
                { status: 400 }
            )
        }

        if (booking.pickUpOtp != otp) {
            return NextResponse.json(
                { message: "incorrect pickup otp" },
                { status: 400 }
            )
        }

        if (booking.pickUpOtpExpires < new Date()) {
            return NextResponse.json(
                { message: "otp expired" },
                { status: 400 }
            )
        }

        booking.bookingStatus = "started";
        booking.pickUpOtp = ""
        booking.pickUpOtpExpires = undefined;

        await booking.save();

        try {
            await emitToSocket("/emit-room", {
                room: `ride-${booking._id}`,
                event: "ride-status-update",
                data: {
                    bookingStatus: "started"
                }
            });
        } catch (socketError) {
            console.log("Socket emit room error : ", socketError)
        }

        return NextResponse.json(
            { message: "Pickup otp verified" },
            { status: 200 }
        )
    } catch (error) {
        return NextResponse.json(
            { message: "pickup otp verified error" },
            { status: 500 }
        )
    }
}