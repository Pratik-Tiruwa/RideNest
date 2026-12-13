import { requireAuth, serverError } from "@/lib/apiAuth";
import { requireValidObjectId } from "@/lib/validation";
import connectDb from "@/lib/db";
import { haversineKm } from "@/lib/geocoding";
import Booking from "@/models/booking.model";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import { emitToSocket } from "@/lib/socketEmit";
import axios from "axios";
import { NextRequest, NextResponse } from "next/server";
import { applyRateLimit } from "@/lib/rateLimit";

function isValidCoordinates(coords: unknown): coords is [number, number] {
    if (!Array.isArray(coords) || coords.length !== 2) return false;
    const [lon, lat] = coords;
    return (
        typeof lon === "number" &&
        typeof lat === "number" &&
        Number.isFinite(lon) &&
        Number.isFinite(lat) &&
        lon >= -180 &&
        lon <= 180 &&
        lat >= -90 &&
        lat <= 90
    );
}

async function computeRouteDistanceKm(
    pickUp: [number, number],
    drop: [number, number]
): Promise<number> {
    const [pLon, pLat] = pickUp;
    const [dLon, dLat] = drop;
    try {
        const { data } = await axios.get(
            `https://router.project-osrm.org/route/v1/driving/${pLon},${pLat};${dLon},${dLat}?overview=false`,
            { timeout: 4000 }
        );
        const meters = data?.routes?.[0]?.distance;
        if (typeof meters === "number" && Number.isFinite(meters) && meters >= 0) {
            return +(meters / 1000).toFixed(2);
        }
    } catch {
        // Fallback to straight-line haversine distance if OSRM is unreachable
    }
    return haversineKm([pLat, pLon], [dLat, dLon]);
}

export async function POST(req: NextRequest) {
    try {

        const authResult = await requireAuth();
        if (authResult.error) return authResult.error;

        const rateLimitRes = await applyRateLimit(req, "general", authResult.userId);
        if (rateLimitRes) return rateLimitRes;

        await connectDb();

        const { driverId, vehicleId, pickUpAddress, dropAddress, pickUpLocation, dropLocation, mobileNumber } = await req.json()

        const invalidDriverId = requireValidObjectId(driverId, "driverId");
        if (invalidDriverId) return invalidDriverId;

        const invalidVehicleId = requireValidObjectId(vehicleId, "vehicleId");
        if (invalidVehicleId) return invalidVehicleId;

        if (
            !isValidCoordinates(pickUpLocation?.coordinates) ||
            !isValidCoordinates(dropLocation?.coordinates)
        ) {
            return NextResponse.json(
                { message: "missing required details" },
                { status: 400 }
            )
        }

        const [driver, vehicle] = await Promise.all([
            User.findById(driverId),
            Vehicle.findById(vehicleId),
        ]);

        if (!driver || driver.role !== "partner" || driver.partnerStatus !== "approved") {
            return NextResponse.json(
                { message: "driver not available" },
                { status: 400 }
            )
        }

        if (!vehicle || vehicle.status !== "approved" || !vehicle.isActive) {
            return NextResponse.json(
                { message: "Vehicle not available" },
                { status: 400 }
            )
        }

        if (String(vehicle.owner) !== String(driver._id)) {
            return NextResponse.json(
                { message: "Invalid driver or vehicle" },
                { status: 400 }
            )
        }

        const existing = await Booking.findOne({
            user: authResult.userId,
            bookingStatus: {
                $in: ["requested", "awaiting_payment", "confirmed", "started"]
            }
        })

        if (existing) {
            return NextResponse.json(
                existing
            )
        }

        const distanceKm = await computeRouteDistanceKm(
            pickUpLocation.coordinates,
            dropLocation.coordinates
        );
        const computedFare = Math.max(
            1,
            Math.round((vehicle.baseFare ?? 0) + (vehicle.pricePerKM ?? 0) * distanceKm)
        );

        const booking = await Booking.create({
            user: authResult.userId,
            driver: driver._id,
            vehicle: vehicle._id,

            pickUpAddress,
            dropAddress,

            pickUpLocation,
            dropLocation,

            fare: computedFare,
            userMobileNumber: mobileNumber,
            driverMobileNumber: driver.mobileNumber,

            bookingStatus: "requested"
        })

        await emitToSocket("/emit", {
            event: "new-booking",
            userId: driverId,
            data: booking
        })

        return NextResponse.json(
            booking,
            { status: 200 }
        )

    } catch (error) {
        return serverError("booking/create", error);
    }
}