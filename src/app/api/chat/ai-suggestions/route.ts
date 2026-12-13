import { requireAuth, requireRideParticipant, serverError } from "@/lib/apiAuth";
import { requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db"
import Booking from "@/models/booking.model";
import axios from "axios";
import { NextRequest, NextResponse } from "next/server"
import { applyRateLimit } from "@/lib/rateLimit";

const geminiUrl = process.env.GEMINI_API_URL!

export async function POST(req: NextRequest) {
    try {
        const rateLimitRes = await applyRateLimit(req, "strict");
        if (rateLimitRes) return rateLimitRes;

        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        await connectDb();

        const { bookingId, lastMessage, role } = await req.json()

        const invalidId = requireValidObjectId(bookingId, "bookingId");
        if (invalidId) return invalidId;

        const booking = await Booking.findById(bookingId).select("user driver");
        if (!booking) {
            return NextResponse.json(
                { message: "Booking not found" },
                { status: 404 }
            )
        }

        const forbidden = requireRideParticipant(booking, authResult.userId);
        if (forbidden) return forbidden;

        const prompt = `You are an AI reply suggestion system for a vehicle booking chat app. 
        
        Generate short, smart, human-like reply suggestions based on: 
        - Role (DRIVER or USER)
        - RECENT_MESSAGE 

        Rules:
        - CRITICAL LANGUAGE RULE: Always match the language, tone, and script of RECENT_MESSAGE:
          * If RECENT_MESSAGE is in Hinglish (Roman Hindi like "kab tak aa rahe ho"), all suggestions MUST be in Hinglish (e.g., "5 minute me pahunch raha hu", "Bas raste me hu", "Thoda traffic hai, 5 min lagenge").
          * If RECENT_MESSAGE is in Hindi (Devanagari script), suggestions MUST be in Hindi.
          * If RECENT_MESSAGE is in English, suggestions MUST be in English.
        - Return exactly 3 suggestions
        - Keep replies short (3-10 words)
        - Match the conversation context and tone 
        - Driver replies should sound professional, polite and helpful 
        - User replies should sound natural and realistic
        - Avoid repetition 
        - Return ONLY valid JSON  

        Output format: 
        { 
            "suggestions" : [ 
                "suggestion 1", 
                "suggestion 2",
                "suggestion 3"
            ]    
        } 

        Input:
        ROLE: ${role}
        RECENT_MESSAGE: ${lastMessage}
        `
        const response = await axios.post(geminiUrl, {
            contents: [
                {
                    parts: [
                        {
                            text: prompt
                        }
                    ]
                }
            ],
            generationConfig: {
                responseMimeType: "application/json"
            }
        })

        const rawText = response.data?.candidates?.[0]?.content?.parts?.[0]?.text

        const parsedData = rawText ? JSON.parse(rawText) : { suggestions: [] }

        return NextResponse.json(
            parsedData,
            { status: 200 }
        )

    } catch (error: any) {
        return serverError("chat/ai-suggestions", error);
    }
}