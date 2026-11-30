import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import { NextRequest, NextResponse } from "next/server";
import axios from "axios"

export async function POST(req: NextRequest) {
    try {
        await connectDb();
        const { bookingId, otp } = await req.json();
        const booking = await Booking.findById(bookingId).populate("user")

        if (!booking) {
            return NextResponse.json(
                { message: "booking not found" },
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
            await axios.post(`${process.env.NEXT_PUBLIC_SOCKET_SERVER_URL}/emit-room`, { 
                room: `ride-${booking._id}`, 
                event:"ride-status-update", 
                data: {bookingStatus:"completed"}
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