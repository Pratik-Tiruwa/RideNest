import { auth } from "@/auth";
import connectDb from "@/lib/db";
import User from "@/models/user.model";
import { NextRequest } from "next/server";
import axios from "axios"

export async function GET(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session || !session.user?.email || session.user?.role !== "admin") {
            return Response.json(
                { message: "unauthorized" },
                { status: 400 }
            )
        }

        await connectDb()
        const partnerId = (await context.params).id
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
            await axios.post(`${process.env.NEXT_PUBLIC_SOCKET_SERVER_URL}/emit`, {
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
