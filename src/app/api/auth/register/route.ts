import { serverError } from "@/lib/apiAuth";
import connectDb from "@/lib/db";
import { isNonEmptyString } from "@/lib/validation";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcrypt"
import User from '@/models/user.model'
import { sendMail } from "@/lib/sendMail";
import { applyRateLimit } from "@/lib/rateLimit";


export async function POST(req: NextRequest) {

    try {
        const rateLimitRes = await applyRateLimit(req, "auth");
        if (rateLimitRes) return rateLimitRes;

        const { name, email, password } = await req.json();
        if (!isNonEmptyString(name) || !isNonEmptyString(email) || !isNonEmptyString(password)) {
            return NextResponse.json(
                { message: "Name, email, and password are required" },
                { status: 400 }
            )
        }
        await connectDb();
        let user = await User.findOne({ email })

        if (user && user.isEmailVerified) {
            return NextResponse.json(
                { message: 'Email Already Exist!' },
                { status: 400 }
            )
        }

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

        if (password.length < 6) {
            return NextResponse.json(
                { message: 'Password must be alteast 6 characters' },
                { status: 400 }
            )
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        if (user && !user.isEmailVerified) {
            user.name = name,
                user.password = hashedPassword,
                user.email = email,
                user.otp = otp,
                user.otpExpiresAt = otpExpiresAt
            await user.save();
        } else {
            user = await User.create({
                name, email, password: hashedPassword, otp, otpExpiresAt
            })
        }

        await sendMail(
            email,
            "Your OTP for Email Verification",
            `<h2>Your Email Verification OTP is <strong>${otp}</strong></h2>`
        )

        return NextResponse.json(
            {
                message: "OTP sent to email",
                userId: user._id,
                email: user.email,
            },
            { status: 201 }
        )
    }
    catch (error) {
        return serverError("auth/register", error);
    }
}