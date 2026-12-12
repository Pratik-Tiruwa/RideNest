import { auth } from "@/auth";
import { serverError } from "@/lib/apiAuth";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
    try {
        await connectDb();

        const session = await auth();
        if (!session || !session?.user?.email) {
            return NextResponse.json(
                { message: "unauthorized" },
                { status: 400 }
            )
        }

        const driver = await User.findOne({ email: session.user.email })
        .select("_id")
        .lean(); 

        if(!driver) { 
            return NextResponse.json(
                {message : "driver not found"}, 
                {status : 404}
            )
        }

        const bookings = await Booking.find({ driver : driver._id })
            .select("-pickUpOtp -pickUpOtpExpires -dropOtp -dropOtpExpires")
            .populate("user", "name email mobileNumber")
            .populate("vehicle", "type vehicleModel number")
            .sort({ createdAt: -1 })
            .lean();

        return NextResponse.json(
            bookings,
            { status: 200 }
        )
    } catch (error) {
        return serverError("partner/bookings", error);
    }
}