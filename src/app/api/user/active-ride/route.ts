import { requireAuth, requireOwnership } from "@/lib/apiAuth";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) { 
    try {
        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        await connectDb(); 

        const { bookingId } = await req.json();

        if (!bookingId) {
            return NextResponse.json(
                { message: "Booking ID is required" }, 
                { status: 400 }
            );
        }

        const booking = await Booking.findById(bookingId).populate("user vehicle driver");

        if (!booking) {
            return NextResponse.json(
                { message: "Booking not found" }, 
                { status: 404 }
            );
        }

        const forbidden = requireOwnership(booking.user, authResult.userId);
        if (forbidden) return forbidden;

        return NextResponse.json(
            booking,
            { status: 200 }
        );
    } catch (error) {
        return NextResponse.json(
            { message: `active ride for user error ${error}` }, 
            { status: 500 }
        );
    }
}
