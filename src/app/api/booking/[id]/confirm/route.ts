import { requireAuth, requireOwnership } from "@/lib/apiAuth";
import { requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import { NextRequest, NextResponse } from "next/server";
import { emitToSocket } from "@/lib/socketEmit";

export async function POST(
    req:NextRequest, 
    context:{params: Promise<{id:string}>}
){ 
    try {
        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        await connectDb(); 
        const bookingId = (await context.params).id

        const invalidId = requireValidObjectId(bookingId, "bookingId");
        if (invalidId) return invalidId;

        const booking = await Booking.findById(bookingId)
        if(!booking) { 
            return NextResponse.json(
                {success:false, message: "booking not found"},
                {status: 404}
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

        booking.paymentStatus="cash"
        booking.bookingStatus="confirmed"

        await booking.save()  

        try {
            await emitToSocket("/emit", { 
                event:"booking-updated", 
                userId:booking.driver, 
                data:{
                    bookingId:booking._id, 
                    bookingStatus:"confirmed", 
                    paymentStatus:"cash"
                }
            });
        } catch (socketError) {
            console.log("Socker emit error: ", socketError);
        }

        return NextResponse.json(
            {success:true}, 
            {status : 200}
        )
    } catch (error) {
        return NextResponse.json(
            {success:false, message: `cash confirm error ${error}`}, 
            {status : 500}
        )
    }
}