import { serverError } from "@/lib/apiAuth";
import connectDb from "@/lib/db";
import { isNonEmptyString } from "@/lib/validation";
import User from "@/models/user.model";
import { applyRateLimit} from "@/lib/rateLimit";

export async function POST(req: Request) {
    try {
        const ipRateLimitRes = await applyRateLimit(req, "auth");
        if (ipRateLimitRes) return ipRateLimitRes;

        const { email, otp } = await req.json();

        if (!isNonEmptyString(email) || !isNonEmptyString(otp)) {
            return Response.json(
                { message: "Email and otp is required" },
                { status: 400 }
            )
        }

        const normalizedEmail = email.trim().toLowerCase();
        const emailRateLimitRes = await applyRateLimit(
            req,
            "auth",
            `email: ${normalizedEmail}`
        );

        if (emailRateLimitRes) return emailRateLimitRes;
        await connectDb();

        let user = await User.findOne({ email }).select("+otp +otpExpiresAt")
        if (!user) {
            return Response.json(
                { message: "User not found " },
                { status: 400 }
            )
        }


        if (user.isEmailVerified) {
            return Response.json(
                { message: "Email is already verified" },
                { status: 400 }
            )
        }

        if (!user.otpExpiresAt || user.otpExpiresAt < new Date()) {
            return Response.json(
                { message: "otp has been expired" },
                { status: 400 }
            )
        }

        if (!user.otp || user.otp != otp) {
            return Response.json(
                { message: "Invalid otp" },
                { status: 400 }
            )
        }

        user.isEmailVerified = true;
        user.otp = undefined;
        user.otpExpiresAt = undefined;
        await user.save();

        return Response.json(
            { message: "Email is verified" },
            { status: 200 }
        )
    } catch (error) {
        return serverError("auth/verify-email", error);
    }
}