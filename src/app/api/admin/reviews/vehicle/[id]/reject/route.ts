import { auth } from "@/auth";
import connectDb from "@/lib/db";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import { NextRequest } from "next/server";
import axios from "axios"

export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session || !session.user?.email || session.user.role !== "admin") {
            return Response.json(
                { message: "unauthorized" },
                { status: 400 }
            )
        }

        const { reason } = await req.json()

        await connectDb()
        const vehicleId = (await context.params).id
        const vehicle = await Vehicle.findById(vehicleId)

        if (!vehicle) {
            return Response.json(
                { message: "vehicle not found" },
                { status: 400 }
            )
        }

        vehicle.status = "rejected"
        vehicle.rejectionReason = reason
        await vehicle.save()

        try {
            await axios.post(`${process.env.NEXT_PUBLIC_SOCKET_SERVER_URL}/emit`, {
                event: "vehicle-status-updated",
                userId: vehicle.owner,
                data: {
                    status: "rejected",
                    rejectionReason: reason
                }
            });
        } catch (socketErrorr) {
            console.log("Socker emit error: ", socketErrorr)
        }


        return Response.json(
            vehicle,
            { status: 200 }
        )
    } catch (error) {
        return Response.json(
            { message: `vehicle reject error ${error}` },
            { status: 500 }
        )
    }
}