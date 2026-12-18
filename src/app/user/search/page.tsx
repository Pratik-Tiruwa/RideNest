'use client'
import React, { Suspense, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, delay, motion } from "motion/react"
import { ArrowLeft, Bike, Car, MapPin, Navigation, RefreshCcw, Search, Truck, Zap } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import dynamic from 'next/dynamic'
import axios from 'axios'
import { vehicleType } from '@/models/vehicle.model'
import { MdElectricRickshaw } from "react-icons/md"
import { FaTruckPickup } from "react-icons/fa6"
import VehicleCard from '@/components/VehicleCard'

const SearchMap = dynamic(() => import('@/components/SearchMap'), {
  ssr: false,
})

const VEHICLE_META: any = {
  bike: { label: "Bike", Icon: Bike },
  auto: { label: "Auto", Icon: MdElectricRickshaw },
  car: { label: "Car", Icon: Car },
  loading: { label: "Loading", Icon: FaTruckPickup },
  truck: { label: "Truck", Icon: Truck }
}

const parseCoord = (value: string | null) => {
  if (!value) return undefined
  const num = Number(value)
  return Number.isFinite(num) ? num : undefined
}

interface IVehicle {
  _id: string,
  owner: string,
  type: vehicleType,
  vehicleModel: string,
  number: string,
  color?: string,
  imageUrl?: string,
  baseFare?: number,
  pricePerKM?: number,
  waitingCharge?: number,
  status: "approved" | "pending" | "rejected",
  rejectionReason?: string,
  isActive: boolean,
  createdAt: Date,
  updatedAt: Date
}



function SearchContent() {

  const router = useRouter()
  const params = useSearchParams()
  const [pickUp, setPickUp] = useState(params.get("pickup") || "")
  const [drop, setDrop] = useState(params.get("drop") || "")
  const [km, setKm] = useState<number>(0)
  const mobile = params.get("mobile")
  const [pickUpLat, setPickUpLat] = useState<number | undefined>(() => parseCoord(params.get("pickuplat")))
  const [pickUpLon, setPickUpLon] = useState<number | undefined>(() => parseCoord(params.get("pickuplon")))
  const [dropLat, setDropLat] = useState<number | undefined>(() => parseCoord(params.get("droplat")))
  const [dropLon, setDropLon] = useState<number | undefined>(() => parseCoord(params.get("droplon")))
  const vehicle = params.get("vehicle") || ""
  const [vehicles, setVehicles] = useState<IVehicle[]>([])
  const [loading, setLoading] = useState(false)


  const meta = VEHICLE_META[vehicle]

  const pickUpCoords = useMemo<[number, number] | undefined>(() => {
    return pickUpLat !== undefined && pickUpLon !== undefined ? [pickUpLat, pickUpLon] : undefined
  }, [pickUpLat, pickUpLon])

  const dropCoords = useMemo<[number, number] | undefined>(() => {
    return dropLat !== undefined && dropLon !== undefined ? [dropLat, dropLon] : undefined
  }, [dropLat, dropLon])

  const getNearByVehicles = async (latitude: number, longitude: number, vehicleType: string | null) => {
    setLoading(true)
    try {
      const { data } = await axios.post("/api/vehicles/near-by", {
        latitude, longitude, vehicleType
      })
      setVehicles(data)
    } catch (error) {
      console.log(error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (pickUpLat !== undefined && pickUpLon !== undefined) {
      getNearByVehicles(pickUpLat, pickUpLon, vehicle)
    }
  }, [pickUpLat, pickUpLon, vehicle])

  return (
    <div className='min-h-screen bg-zinc-100 text-zinc-900 overflow-hidden'>

      <div className='absolute top-5 left-5 z-50'>
        <motion.button
          whileTap={{ scale: 0.88 }}
          onClick={() => router.back()}
          className='w-11 h-11 rounded-full bg-white border border-zinc-200 shadow-md flex items-center justify-center hover:bg-zinc-50 transition-colors'
        >
          <ArrowLeft size={17} className='text-zinc-900' />
        </motion.button>


      </div>

      <div className='relative w-full h-[52vh] z-0'>
        <SearchMap
          pickUp={pickUp}
          drop={drop}
          pickUpCoords={pickUpCoords}
          dropCoords={dropCoords}
          onChange={(p, d) => { setPickUp(p); setDrop(d) }}
          onCoordsChange={(p, d) => {
            if (p) {
              setPickUpLat(p[0])
              setPickUpLon(p[1])
            }
            if (d) {
              setDropLat(d[0])
              setDropLon(d[1])
            }
          }}
          onDistance={setKm}
        />
      </div>

      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 160, damping: 22 }}
        className='relative z-20 -mt-10 bg-white rounded-t-[28px] border-t border-zinc-200 shadow-[0_-8px_40px_rgba(0,0,0,0.08)] pt-5 pb-20 min-h-[52vh]'
      >

        <div className='px-5 lg:px-8 max-w-6xl mx-auto'>
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.02 }}
            className='bg-zinc-50 border border-zinc-200 rounded-2xl overflow-hidden mb-5'
          >

            <div className='flex gap-3 px-4 py-3 border-b border-zinc-100'>
              <div className='flex flex-col items-center pt-1.5 shrink-0'>
                <div className='w-2.5 h-2.5 rounded-full bg-zinc-900' />
                <div className='w-px flex-1 bg-zinc-300 my-1' style={{ minHeight: 14 }} />
              </div>

              <div className='flex-1 min-w-0'>
                <p className='text-[10px] text-zinc-400 uppercase tracking-widest font-semibold mb-0.5'>Pickup</p>
                <p className='text-sm text-zinc-900 font-semibold leading-snug truncate'>{pickUp || ""}</p>
              </div>
              <MapPin size={14} className='text-zinc-400 shrink-0 mt-1.5' />
            </div>


            <div className='flex gap-3 px-4 py-3 border-b border-zinc-100'>
              <div className='flex flex-col items-center pt-1.5 shrink-0'>
                <div className='w-2.5 h-2.5 rounded-full bg-zinc-900' />
              </div>

              <div className='flex-1 min-w-0'>
                <p className='text-[10px] text-zinc-400 uppercase tracking-widest font-semibold mb-0.5'>Drop</p>
                <p className='text-sm text-zinc-900 font-semibold leading-snug truncate'>{drop || ""}</p>
              </div>
              <Navigation size={14} className='text-zinc-400 shrink-0 mt-1.5' />
            </div>



          </motion.div>


          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className='flex items-center justify-between mb-4'
          >

            <div>
              <h2 className='text-zinc-900 text-lg font-black tracking-tight'>
                {loading ? "Finding Vehicles" : vehicles.length > 0 ? "Available" : "No nearby Vehicles"}
              </h2>

              {
                meta && <div className='text-zinc-400 text-xs mt-0.5'>
                  {meta.label} rides near your pickup
                </div>
              }
            </div>

            <AnimatePresence mode='wait'>
              {loading ? (
                <motion.div
                  key={"searching"}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  className='flex items-center gap-2 bg-zinc-100 border border-zinc-200 px-3 py-1.5 rounded-full'
                >
                  <div className='w-3.5 h-3.5 rounded-full border-2 border-zinc-300 border-t-zinc-700 animate-spin' />
                  <span className='text-zinc-500 text-xs font-semibold'>Searching...</span>

                </motion.div>
              ) :
                vehicles.length > 0 ? (
                  <motion.div
                    key={"live"}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className='flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full'
                  >
                    <Zap size={11} className='text-emerald-600 fill-emerald-600' />
                    <span className='text-emerald-700 text-xs font-bold'>Live</span>
                  </motion.div>
                ) : null
              }
            </AnimatePresence>
          </motion.div>

          <AnimatePresence>
            {!loading && vehicles.length == 0 && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className='flex flex-col items-center justify-center py-14 text-center'
              >

                <div className='w-20 h-20 rounded-full bg-zinc-100 border border-zinc-200 flex items-center justify-center mb-4'>
                  <Search size={26} className='text-zinc-400' />
                </div>
                <p className='text-zinc-900 font-bold text-base mb-1'>Vehicles not Found</p>
                <p className='text-zinc-400 text-sm max-w-xs leading-relaxed'>No {meta?.label || "Vehicle"} drivers are available near your pickup right now.</p>

                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    if (pickUpLat !== undefined && pickUpLon !== undefined) {
                      getNearByVehicles(pickUpLat, pickUpLon, vehicle)
                    }
                  }}
                  className='mt-5 flex items-center gap-2 bg-zinc-900 text-white text-sm font-semibold px-6 py-2.5 rounded-xl hover:bg-zinc-800 transition-colors'
                >
                  <RefreshCcw size={14} /> Retry Search
                </motion.button>

              </motion.div>
            )}
          </AnimatePresence>

          <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4'>
            {vehicles.map((v, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06, duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
              >

                <VehicleCard
                  vehicle={v}
                  distance={km}
                  onBook={
                    () => {
                      const url = new URLSearchParams({
                        pickUp,
                        drop,
                        vehicle: v.type,
                        driverId: v.owner,
                        vehicleId: String(v._id),
                        fare: String(Math.round((v.baseFare ?? 0) + (v.pricePerKM ?? 0) * km)),
                        pickUpLat: String(pickUpLat ?? ""),
                        pickUpLon: String(pickUpLon ?? ""),
                        dropLat: String(dropLat ?? ""),
                        dropLon: String(dropLon ?? ""),
                        mobile: String(mobile ?? "")
                      })
                      router.push(`/user/checkout?${url.toString()}`)
                    }
                  }
                />

              </motion.div>
            ))}
          </div>

        </div>

      </motion.div>


    </div>
  )
}

export default function page() {
  return (
    <Suspense fallback={
      <div className='min-h-screen flex items-center justify-center text-sm font-semibold text-zinc-500'> Loading search...
      </div>
    }>
      <SearchContent />
    </Suspense>
  )
} 
