'use client'
import React, { useEffect, useState } from 'react'
import axios from "axios"
import Image from 'next/image'
import { CheckCircle2, Clock, Truck, User, Users, Video, XCircle } from 'lucide-react'
import Kpi from './Kpi'
import TabButton from './TabButton'
import { AnimatePresence } from 'motion/react'
import { motion } from "motion/react"
import ContentList from './ContentList'
import AdminEarning from './AdminEarning'
import { getSocket } from '@/lib/socket'

type Stats = {
    totalApprovedPartners: number
    totalPartners: number
    totalPendingPartners: number
    totalRejectedPartners: number
}

type Tab = "partner" | "kyc" | "vehicle"

function AdminDashboard() {

    const [stats, setStats] = useState<Stats | null>(null)
    const [activeTab, setActiveTab] = useState<Tab>("partner")
    const [partnerReviews, setPartnerReviews] = useState<any>();
    const [pendingKyc, setPendingKyc] = useState<any>();
    const [vehicleReviews, setVehicleReviews] = useState<any>();

    const handleGetData = async () => {

        try {
            const { data } = await axios.get("/api/admin/dashboard", {
                headers: { "Cache-Control": "no-cache" }
            })
            setStats(data.stats)
            setPartnerReviews(data.pendingPartnerReviews)
            setVehicleReviews(data.pendingVehicles)
        } catch (error) {
            console.log(error)
        }
    }

    const handleGetPendingKyc = async () => {
        try {
            const { data } = await axios.get("/api/admin/video-kyc/pending", {
                headers: { "Cache-Control": "no-cache" }
            })
            setPendingKyc(data)
        } catch (error) {
            console.log(error)
        }
    }

    useEffect(() => {
        handleGetPendingKyc()
        handleGetData();

        const socket = getSocket();

        socket.on("admin-new-document-submission", () => {
            handleGetData();
        });

        socket.on("admin-new-kyc-request", () => {
            handleGetPendingKyc();
        })

        socket.on("admin-new-vehicle-submission", () => {
            handleGetData();
        });

        return () => {
            socket.off("admin-new-document-submission")
            socket.off("admin-new-kyc-request");
            socket.off("admin-new-vehicle-submission");
        }
    }, [])

    return (
        <div className='min-h-screen bg-linear-to-br from-gray-100 to-gray-200'>

            <div className='sticky top-0 bg-white/80 backdrop:blur-lg border-b z-40'>
                <div className='max-w-7xl mx-auto h-16 px-6 flex items-center justify-between'>

                    <div className='flex items-center gap-3'>
                        <Image
                            src="/logo_primary.png"
                            alt="RideNest Logo"
                            width={200}
                            height={60}
                            className="h-10 md:h-12 w-auto object-contain"
                            priority
                        />
                    </div>

                    <div className='flex items-center gap-2 text-xs px-3 py-1.5 rounded-full bg-black text-white'>
                        <User size={14} />
                        Admin Panel
                    </div>

                </div>
            </div>

            <main className='max-w-7xl mx-auto px-6 py-12 space-y-16'>

                <div className='grid grid-cols-2 sm:grid-cols-4 gap-6'>
                    <Kpi label="Total Partners" value={stats?.totalPartners} icon={<Users />} variant={"totalPartners"} />
                    <Kpi label="Approved Partners" value={stats?.totalApprovedPartners} icon={<CheckCircle2 />} variant={"approved"} />
                    <Kpi label="Pending Partners" value={stats?.totalPendingPartners} icon={<Clock />} variant={"pending"} />
                    <Kpi label="Rejected Partners" value={stats?.totalRejectedPartners} icon={<XCircle />} variant={"rejected"} />
                </div>


                <div className='bg-white rounded-2xl p-2 shadow-lg border border-gray-100 flex flex-wrap gap-2'>

                    <TabButton
                        active={activeTab == "partner"}
                        count={partnerReviews?.length ?? 0}
                        icon={<Users size={15} />}
                        onClick={() => setActiveTab("partner")}
                    >
                        Pending Partner Reviews
                    </TabButton>

                    <TabButton
                        active={activeTab == "kyc"}
                        count={pendingKyc?.length ?? 0}
                        icon={<Video size={15} />}
                        onClick={() => setActiveTab("kyc")}
                    >
                        Pending Video KYC
                    </TabButton>

                    <TabButton
                        active={activeTab == "vehicle"}
                        count={vehicleReviews?.length ?? 0}
                        icon={<Truck size={15} />}
                        onClick={() => setActiveTab("vehicle")}
                    >
                        Pending Vehicle Reviews
                    </TabButton>

                </div>


                <AnimatePresence mode='wait'>
                    <motion.div
                        key={activeTab}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        className='space-y-3'
                    >

                        {activeTab == "partner" && <ContentList data={partnerReviews ?? []} type={"partner"} />}
                        {activeTab == "kyc" && <ContentList data={pendingKyc ?? []} type={"kyc"} />}
                        {activeTab == "vehicle" && <ContentList data={vehicleReviews ?? []} type={"vehicle"} />}

                    </motion.div>

                </AnimatePresence>

                <AdminEarning />
            </main>


        </div>
    )
}

export default AdminDashboard