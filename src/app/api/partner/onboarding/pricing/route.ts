import { auth } from "@/auth";
import { serverError } from "@/lib/apiAuth";
import uploadOnCloudinary from "@/lib/cloudinary";
import connectDb from "@/lib/db";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import { NextRequest } from "next/server";
import { emitToSocket } from "@/lib/socketEmit";
import { validateUploadFile } from "@/lib/uploadValidation";
import { applyRateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {

    const session = await auth()
    if (!session || !session.user?.email) {
      return Response.json(
        { message: "unauthorized" },
        { status: 400 }
      )
    }

    const rateLimitRes = await applyRateLimit(req, "strict", session.user.email);
    if (rateLimitRes) return rateLimitRes;

    await connectDb()

    const partner = await User.findOne({ email: session.user?.email })
    if (!partner) {
      return Response.json(
        { message: "partner not found " },
        { status: 400 }
      )
    }

    const vehicle = await Vehicle.findOne({ owner: partner._id })
    if (!vehicle) {
      return Response.json(
        { message: "vehicle not found" },
        { status: 400 }
      )
    }

    const formData = await req.formData()
    const image = formData.get("image") as File | null
    const color = formData.get("color") as string | null
    const baseFare = formData.get("baseFare")
    const pricePerKM = formData.get("pricePerKM")
    const waitingCharge = formData.get("waitingCharge")

    let updated = false;

    if (image && image.size > 0) {
      const imageValidation = await validateUploadFile(image, { allowPdf: false });
      if ("error" in imageValidation) {
        return Response.json(
          { message: imageValidation.error },
          { status: 400 }
        );
      }
      const imageUrl = await uploadOnCloudinary(image);
      if (!imageUrl) {
        return Response.json(
          { message: "Vehicle image upload failed" },
          { status: 500 }
        );
      }
      vehicle.imageUrl = imageUrl;
      updated = true;
    }

    if (color) {
      vehicle.color = color
      updated = true
    }

    const fareFields: Array<{
      key: "baseFare" | "waitingCharge" | "pricePerKM";
      value: FormDataEntryValue | null;
      label: string;
    }> = [
      { key: "baseFare", value: baseFare, label: "Base Fare" },
      { key: "waitingCharge", value: waitingCharge, label: "Waiting Charge" },
      { key: "pricePerKM", value: pricePerKM, label: "Price Per KM" },
    ];

    for (const field of fareFields) {
      if (field.value === null) continue;
      const trimmed = String(field.value).trim();
      if (!trimmed) continue;
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return Response.json(
          { message: `Invalid ${field.label}. Please enter a valid non-negative number.` },
          { status: 400 }
        );
      }
      vehicle[field.key] = parsed;
      updated = true;
    }

    if (updated == false) {
      return Response.json(
        { message: "Noting to update" },
        { status: 400 }
      )
    }

    vehicle.status = "pending"
    vehicle.rejectionReason = undefined
    await vehicle.save()
    partner.partnerOnBoardingSteps = 6
    await partner.save()

    try {
      await emitToSocket("/emit-all", {
        event: "admin-new-vehicle-submission",
        data: {
          vehicleId: vehicle._id,
          partnerId: partner._id
        }
      });
    } catch (socketError) {
      console.log("Socket emit error: ", socketError)
    }

    return Response.json(
      { message: "pricing submitted" },
      { status: 200 }
    )

  } catch (error) {
    return serverError("partner/onboarding/pricing POST", error);
  }
}


export async function GET() {
  try {
    await connectDb()
    const session = await auth();
    if (!session || !session.user?.email) {
      return Response.json(
        { message: "unauthorized" },
        { status: 400 }
      )
    }

    const partner = await User.findOne({ email: session.user.email })
    if (!partner) {
      return Response.json(
        { message: "partner not found" },
        { status: 400 }
      )
    }

    const vehicle = await Vehicle.findOne({ owner: partner._id })
    if (!vehicle) {
      return Response.json(
        { message: "vehicle not found" },
        { status: 400 }
      )
    }

    return Response.json(
      vehicle,
      { status: 200 }
    )
  } catch (error) {
    return serverError("partner/onboarding/pricing GET", error);
  }
}