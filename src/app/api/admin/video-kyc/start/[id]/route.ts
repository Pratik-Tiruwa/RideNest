import { requireAuth } from "@/lib/apiAuth";
import { requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import User from "@/models/user.model";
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
        const partnerId = (await context.params).id
        const invalidId = requireValidObjectId(partnerId, "partnerId");
        if (invalidId) return invalidId;
        const partner = await User.findById(partnerId)

        if (!partner || partner.role !== "partner") {
            return Response.json(
                { message: "partner not found" },
                { status: 400 }
            )
        }

        const roomId = `kyc-${partner._id}-${Date.now()}`
        partner.videoKycRoomId = roomId;
        partner.videoKycStatus = "in_progress";
        partner.partnerOnBoardingSteps = 4

        await partner.save()

        try {
            await emitToSocket("/emit", {
                event: "video-kyc-ready",
                userId: partner._id,
                data: {
                    roomId,
                    videoKycStatus: "in_progress"
                }
            });
        } catch (socketError) {
            console.log("Socket emit error : ", socketError)
        }

        return Response.json({ roomId })
    } catch (error) {
        return Response.json(
            { message: `video kyc start ${error}` },
            { status: 500 }
        )
    }
} 
