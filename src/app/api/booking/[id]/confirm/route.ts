import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import { NextRequest, NextResponse } from "next/server";
import axios from "axios"

export async function GET(
    req:NextRequest, 
    context:{params: Promise<{id:string}>}
){ 
    try {
        await connectDb(); 
        const bookingId = (await context.params).id

        const booking = await Booking.findById(bookingId)
        if(!booking) { 
            return NextResponse.json(
                {success:false, message: "booking not found"}
            )
        } 

        booking.paymentStatus="cash"
        booking.bookingStatus="confirmed"

        await booking.save()  

        try {
            await axios.post(`${process.env.NEXT_PUBLIC_SOCKET_SERVER_URL}/emit`, { 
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