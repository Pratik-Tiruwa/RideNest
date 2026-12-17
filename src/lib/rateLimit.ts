import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { NextRequest, NextResponse } from "next/server";

const isRedisConfigured = Boolean(process.env.UPSTASH_REDIS_REST_URL) && Boolean(process.env.UPSTASH_REDIS_REST_TOKEN);

const redis = isRedisConfigured ? Redis.fromEnv() : null;

const createLimiter = (
    prefix: string,
    requests: number,
    window: `${number} ${"s" | "m" | "h"}`
) => {
    if (!redis) return null;
    return new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(requests, window),
        analytics: true,
        prefix: `ridenest:${prefix}`,
    });
};

export const limiters = {
    // Auth & Email verification: 5 requests / 15 minutes
    auth: createLimiter("auth", 5, "15 m"),

    // Ride Pickup/Drop 4-digit OTP send & verify: 5 requests / 5 minutes 
    otp: createLimiter("otp", 5, "5 m"),

    // Paid/Quota/Upload API's (Gemini, Razorpay, Cloudinary) : 10 requests/1 minute
    strict: createLimiter("strict", 10, "1 m"),

    // Booking create, Geo near-by search, chat send: 30 requests/1 minute
    general: createLimiter("general", 30, "1 m")
};

export function getClientIp(req: NextRequest | Request): string {
    const forwarded = req.headers.get("x-forwarded-for");
    if (forwarded) {
        return forwarded.split(",")[0].trim();
    }
    return req.headers.get("x-real-ip") || "127.0.0.1";
}

/* 
Checks rate limit and returns a 429 NextResponse 
if exceeded, or null if allowed
*/

export async function applyRateLimit(
    req: NextRequest | Request,
    limiterKey: keyof typeof limiters,
    customIdentifier?: string
): Promise<NextResponse | null> {
    const limiter = limiters[limiterKey];

    // Fail-open if Redis env vars are not set yet so local dev dosen't break
    if (!limiter) return null;

    try {
        const identifier = customIdentifier || getClientIp(req);

        const { success, limit, remaining, reset } = await limiter.limit(identifier);

        if (!success) {
            const retryAfterSeconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000));

            return NextResponse.json(
                {
                    message: `Too many requests. Please try again in ${retryAfterSeconds} seconds.`,
                    retryAfterSeconds: retryAfterSeconds,
                },
                {
                    status: 429,
                    headers: {
                        "Retry-After": String(retryAfterSeconds),
                        "X-RateLimit-Limit": String(limit),
                        "X-RateLimit-Remaining": String(remaining),
                        "X-RateLimit-Reset": String(reset),
                    },
                }
            );
        }
    } catch (error) {
        console.error("Rate limit check error (failing open): ", error);
    }

    return null;
}