import { auth } from "@/auth";
import connectDb from "@/lib/db";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import axios from "axios";
import { NextRequest } from "next/server";


const VEHICLE_REGEX = /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,2}[0-9]{4}$/
export async function POST(req: Request) {
    try {
        await connectDb()
        const session = await auth()
        if (!session || !session.user?.email) {
            return Response.json({ message: "unauthorized" }, { status: 400 })
        }

        const user = await User.findOne({ email: session.user.email })
        if (!user) {
            return Response.json({ message: "user not found" }, { status: 400 })
        }


        const { type, number, vehicleModel } = await req.json()
        if (!type || !number || !vehicleModel) {
            return Response.json({ message: "missing required details" }, { status: 400 })
        }

        if (!VEHICLE_REGEX.test(number)) {
            return Response.json(
                { message: "Invalid Vehicle Number Format" },
                { status: 400 }
            )
        }



        const vehicleNumber = number.toUpperCase();



        let vehicle = await Vehicle.findOne({ owner: user._id })

        if (vehicle) {
            vehicle.type = type,
                vehicle.number = vehicleNumber,
                vehicle.vehicleModel = vehicleModel
            vehicle.status = "pending"
            await vehicle.save()
            if(user.partnerOnBoardingSteps < 2) { 
                user.partnerOnBoardingSteps=2
                user.partnerStatus = "pending"
                await user.save()
            } else { 
                user.partnerOnBoardingSteps=3 
                user.partnerStatus = "pending"
                await user.save()
            }  

            try {
                await axios.post(`${process.env.NEXT_PUBLIC_SOCKET_SERVER_URL}/emit-all`, { 
                    event:"admin-new-document-submission", 
                    data:{
                        partnerId:user._id, 
                        name:user.name
                    }
                }); 
            } catch (socketError) {
                console.log("socket emit error: ", socketError);
            }

            return Response.json(vehicle, { status: 200 })
        }

        const duplicate = await Vehicle.findOne({ number: vehicleNumber })

        if (duplicate) {
            return Response.json(
                { message: "Vehicle Already Resgistered" },
                { status: 400 }
            )
        }

        vehicle = await Vehicle.create({
            owner: user._id,
            type,
            number: vehicleNumber,
            vehicleModel
        })

        if (user.partnerOnBoardingSteps < 1) {
            user.partnerOnBoardingSteps = 1
        }

        user.role = "partner"
        user.partnerStatus = "pending"
        await user.save()

        return Response.json(vehicle, { status: 201 })

    } catch (error) {
        return Response.json({ message: `vehicle error ${error}` },
            { status: 500 }
        )
    }
}


export async function GET(req: NextRequest) {

    try {
        await connectDb();
        const session = await auth();
        if (!session || !session.user?.email) {
            return Response.json({ message: "unauthorized" }, { status: 400 })
        }

        const user = await User.findOne({ email: session.user.email })
        if (!user) {
            return Response.json(
                { message: "user not found" },
                { status: 400 }
            )
        }

        let vehicle = await Vehicle.findOne({ owner: user._id })
        if (vehicle) {
            return Response.json(vehicle, { status: 200 })
        } else {
            return Response.json(null, { status: 200 })
        }
    } catch (error) {
        return Response.json({ message: `get vehicle error ${error}` },
            { status: 500 }
        )
    }
}