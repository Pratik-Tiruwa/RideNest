import { requireAuth, requireOwnership, serverError } from "@/lib/apiAuth";
import { requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import { sendMail } from "@/lib/sendMail";
import Booking from "@/models/booking.model";
import { NextRequest, NextResponse } from "next/server";
import { emitToSocket } from "@/lib/socketEmit";
import { applyRateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
    try {
        const rateLimitRes = await applyRateLimit(req, "otp")
        if (rateLimitRes) return rateLimitRes;

        const authResult = await requireAuth(["partner"]);
        if (authResult.error) return authResult.error;

        await connectDb();
        const { bookingId } = await req.json();

        const invalidId = requireValidObjectId(bookingId, "bookingId");
        if (invalidId) return invalidId;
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
                { message: "Ride must be started before sending drop OTP" },
                { status: 400 }
            )
        }

        if (booking.dropOtp && booking.dropOtpExpires) {
            const sendAt = new Date(booking.dropOtpExpires).getTime() - 5 * 60 * 1000;
            const secondsPassed = Math.floor((Date.now() - sendAt) / 1000)

            if (secondsPassed < 60) {
                const retryAfter = 60 - secondsPassed;
                return NextResponse.json(
                    { message: `Please wait ${retryAfter}s before resending OTP`, retryAfter },
                    { status: 429 }
                );
            }
        }

        const otp = Math.floor(1000 + Math.random() * 9000).toString()
        booking.dropOtp = otp
        booking.dropOtpExpires = new Date(Date.now() + 5 * 60 * 1000)

        await booking.save();

        try {
            await emitToSocket("/emit-room", {
                room: `ride-${booking._id}`,
                event: "ride-otp",
                data: {
                    dropOtp: otp,
                },
            });
        } catch (socketError) {
            console.log("Socket emit room error: ", socketError);
        }

        if (booking.user?.email) {
            await sendMail(booking.user.email, "Your Drop OTP - RideNest",
                `
                <div style="font-family:sans-serif; padding:20px;">
                    <h2>Ride OTP</h2> 

                    <p>Your drop OTP is : </p>

                    <h1 style="letter-spacing:6px">${otp}</h1>

                    <p>This OTP is valid for 5 minutes.</p>

                    <p>Share this OTP with your driver to complete the ride.</p>

                    <br/> 

                    <b>RideNest</b>
                </div>          
                `)
        }

        return NextResponse.json(
            { message: "drop otp sent" },
            { status: 200 }
        )
    } catch (error) {
        return serverError("partner/bookings/otp/drop/send", error);
    }
}