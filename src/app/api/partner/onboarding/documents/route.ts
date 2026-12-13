import { auth } from "@/auth";
import { serverError } from "@/lib/apiAuth";
import uploadOnCloudinary from "@/lib/cloudinary";
import connectDb from "@/lib/db";
import PartnerDocs from "@/models/partnerDocs.model";
import User from "@/models/user.model";
import { NextRequest } from "next/server";
import { emitToSocket } from "@/lib/socketEmit";
import { validateUploadFile } from "@/lib/uploadValidation";
import { applyRateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {

    try {


        const session = await auth();
        if (!session || !session.user?.email) {
            return Response.json({ message: "unauthorized" }, { status: 400 })
        }

        const rateLimitRes = await applyRateLimit(req, "strict", session?.user.email);
        if (rateLimitRes) return rateLimitRes

        await connectDb();

        const user = await User.findOne({ email: session.user.email })
        if (!user) {
            return Response.json(
                { message: "user not found" },
                { status: 400 }
            )
        }

        const formdata = await req.formData()
        const aadhar = formdata.get("aadhar") as Blob | null
        const license = formdata.get("license") as Blob | null
        const rc = formdata.get("rc") as Blob | null

        if (!aadhar || !license || !rc) {
            return Response.json(
                { message: "Please Upload Documents" },
                { status: 400 }
            )
        }

        const [aadharCheck, licenseCheck, rcCheck] = await Promise.all([
            validateUploadFile(aadhar, { allowPdf: true }),
            validateUploadFile(license, { allowPdf: true }),
            validateUploadFile(rc, { allowPdf: true }),
        ]);

        const validationError =
            ("error" in aadharCheck && aadharCheck.error) ||
            ("error" in licenseCheck && licenseCheck.error) ||
            ("error" in rcCheck && rcCheck.error);
        if (validationError) {
            return Response.json(
                { message: validationError },
                { status: 400 }
            )
        }

        const aadharBuffer = (aadharCheck as { buffer: Buffer }).buffer;
        const licenseBuffer = (licenseCheck as { buffer: Buffer }).buffer;
        const rcBuffer = (rcCheck as { buffer: Buffer }).buffer;

        if (
            aadharBuffer.equals(licenseBuffer) ||
            aadharBuffer.equals(rcBuffer) ||
            licenseBuffer.equals(rcBuffer)
        ) {
            return Response.json(
                { message: "Duplicate documents detected. Please upload distinct documents for Aadhaar, Driving License, and Vehicle RC." },
                { status: 400 }
            )
        }

        const updatePayload: any = {
            status: "pending"
        }

        const [aadharUrl, licenseUrl, rcUrl] = await Promise.all([
            aadhar ? uploadOnCloudinary(aadhar) : Promise.resolve(null),
            license ? uploadOnCloudinary(license) : Promise.resolve(null),
            rc ? uploadOnCloudinary(rc) : Promise.resolve(null)
        ]);

        if (!aadharUrl || !licenseUrl || !rcUrl) {
            return Response.json(
                { message: "Document upload failed" },
                { status: 500 }
            );
        }

        updatePayload.aadharUrl = aadharUrl;
        updatePayload.licenseUrl = licenseUrl;
        updatePayload.rcUrl = rcUrl;

        const partnerDocs = await PartnerDocs.findOneAndUpdate(
            { owner: user._id },
            { $set: updatePayload },
            { upsert: true, new: true }
        );

        if (user.partnerOnBoardingSteps < 2) {
            user.partnerOnBoardingSteps = 2
        } else {
            user.partnerOnBoardingSteps = 3
        }
        user.partnerStatus = "pending"

        await user.save();

        try {
            await emitToSocket("/emit-all", {
                event: "admin-new-document-submission",
                data: {
                    partnerId: user._id,
                    name: user.name
                }
            });
        } catch (sockerError) {
            console.log("Socket emit error: ", sockerError)
        }

        return Response.json(
            partnerDocs,
            { status: 201 }
        )

    } catch (error) {
        return serverError("partner/onboarding/documents", error);
    }
}