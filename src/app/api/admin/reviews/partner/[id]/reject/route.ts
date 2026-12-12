import { auth } from "@/auth";
import connectDb from "@/lib/db";
import { requireValidObjectId } from "@/lib/validation";
import PartnerBank from "@/models/partnerBank.model";
import PartnerDocs from "@/models/partnerDocs.model";
import User from "@/models/user.model";
import { connect } from "http2";
import { NextRequest } from "next/server";
import { emitToSocket } from "@/lib/socketEmit";

export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth()
        if (!session || !session?.user?.email || session.user.role !== "admin") {
            return Response.json(
                { message: "unauthorized" },
                { status: 400 }
            )
        }

        await connectDb();
        const { rejectionReason } = await req.json()
        const partnerId = (await context.params).id
        const invalidId = requireValidObjectId(partnerId, "partnerId");
        if (invalidId) return invalidId;
        const partner = await User.findById(partnerId)

        if (!partner || partner.role !== "partner") {
            return Response.json(
                { message: "partner not founnd" },
                { status: 400 }
            )
        }

        partner.partnerStatus = "rejected"
        partner.rejectionReason = rejectionReason
        await partner.save()

        try {
            await emitToSocket("/emit", {
                event: "partner-status-updated",
                userId: partner._id,
                data: {
                    partnerStatus: "rejected",
                    rejectionReason: rejectionReason
                }
            })
        } catch (socketError) {
            console.log("Socket emit error: ", socketError)
        }

        return Response.json(
            { message: "partner rejected successfully" },
            { status: 200 }
        )
    } catch (error) {
        return Response.json(
            { message: `partner rejected error ${error}` },
            { status: 500 }
        )
    }
}

