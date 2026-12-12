import { requireAuth } from "@/lib/apiAuth";
import { requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import { NextRequest } from "next/server";
import { emitToSocket } from "@/lib/socketEmit";

export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireAuth(["admin"]);
        if (authResult.error) return authResult.error;

        await connectDb()
        const vehicleId = (await context.params).id
        const invalidId = requireValidObjectId(vehicleId, "vehicleId");
        if (invalidId) return invalidId;
        const vehicle = await Vehicle.findById(vehicleId)

        if (!vehicle) {
            return Response.json(
                { message: "vehicle not found" },
                { status: 400 }
            )
        }

        vehicle.status = "approved"
        vehicle.rejectionReason = undefined
        await vehicle.save()

        const partner = await User.findById(vehicle.owner)
        if (!partner) {
            return Response.json(
                { message: "partner not found" },
                { status: 400 }
            )
        }

        partner.partnerOnBoardingSteps = 7
        await partner.save()

        try {
            await emitToSocket("/emit", {
                event: "vehicle-status-updated",
                userId: partner._id,
                data: {
                    status: "approved",
                    partnerOnBoardingSteps: 7
                }
            });
        } catch (socketError) {
            console.log("Socket emit error: ", socketError)
        }

        return Response.json(
            vehicle,
            { status: 200 }
        )
    } catch (error) {
        return Response.json(
            { message: `vehicle approve error ${error}` },
            { status: 500 }
        )
    }
}