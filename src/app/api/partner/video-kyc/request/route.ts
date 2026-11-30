import { auth } from "@/auth";
import connectDb from "@/lib/db";
import User from "@/models/user.model";
import axios from "axios"

export async function GET() { 
    try {
        await connectDb() 
        const session = await auth() 
        if(!session || !session.user?.email) { 
            return Response.json( 
                {message : "unauthorized"}, 
                {status : 400}
            )
        }

        const partner = await User.findOne({email : session.user.email})
        if(!partner) { 
            return Response.json(
                {message : "partner not found"},
                {status : 400}
            )
        }
      
      if (partner.videoKycStatus !== "reject") { 
        return Response.json(
          { message: "you cannot send kyc request at this time" }, 
          {status : 400}
        )
      }

      partner.videoKycStatus = "pending"
      partner.videoKycRejectionReason = undefined
      partner.videoKycRoomId = undefined 

      await partner.save();

      try {
        await axios.post(`${process.env.NEXT_PUBLIC_SOCKET_SERVER_URL}/emit-all`, { 
          event : "admin-new-kyc-request", 
          data : { 
            partnerId:partner._id, 
            name: partner.name
          }
        });
        
      } catch (socketError) {
        console.log("Socket emit error: ", socketError)
      }

      return Response.json( 
        { success: true }, 
        {status : 200}
      )
    } catch (error) {
      return Response.json(
        { message: `KYC Request error ${error} `},
        {status : 500}
        )
    }
}