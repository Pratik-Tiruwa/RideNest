import { auth } from "@/auth";
import { serverError } from "@/lib/apiAuth";
import connectDb from "@/lib/db";
import { requireValidObjectId } from "@/lib/validation";
import Vehicle from "@/models/vehicle.model";
import { NextRequest } from "next/server";

export async function GET(
    req : NextRequest, 
    context :{params : Promise<{id : string}>}
) { 
    try {
        const session = await auth() 
        if(!session || !session.user?.email || session.user?.role !== "admin") { 
            return Response.json(
                {message : "unauthorized"}, 
                {status : 400}
            )
        }
        await connectDb(); 
        const vehicleId = (await context.params).id
        const invalidId = requireValidObjectId(vehicleId, "vehicleId");
        if (invalidId) return invalidId;
        const vehicle = await Vehicle.findById(vehicleId).populate("owner")

        if(!vehicle) { 
            return Response.json(
                {message : "vehicle not found"}, 
                {status : 400}
            )
        }
        
        return Response.json(
            vehicle, 
            {status : 200}
        )
    } catch (error) {
        return serverError("admin/reviews/vehicle", error);
    }
}