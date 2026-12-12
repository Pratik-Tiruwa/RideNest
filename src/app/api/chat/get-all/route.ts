import { requireAuth, requireRideParticipant } from "@/lib/apiAuth";
import connectDb from "@/lib/db"
import Booking from "@/models/booking.model";
import ChatMessage from "@/models/chatMessage.model";
import { NextRequest, NextResponse } from "next/server"

export async function GET(req: NextRequest) {
    try {
        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        await connectDb(); 


        const bookingId = req.nextUrl.searchParams.get("bookingId"); 

        if(!bookingId) { 
            return NextResponse.json(
                {message : "bookingId is required"}, 
                {status : 400}
            )
        }

        const booking = await Booking.findById(bookingId).select("user driver");
        if (!booking) {
            return NextResponse.json(
                { message: "Booking not found" },
                { status: 404 }
            )
        }

        const forbidden = requireRideParticipant(booking, authResult.userId);
        if (forbidden) return forbidden;

        const msgs = await ChatMessage.find({
            bookingId
        })

        return NextResponse.json(
            msgs,
            { status: 200 }
        )

    } catch (error) {
        return NextResponse.json(
            { message: `get all messages error ${error}` },
            { status: 500 }
        )

    }
}