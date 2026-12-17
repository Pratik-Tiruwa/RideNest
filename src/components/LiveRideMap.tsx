import React, { useEffect, useRef, useState } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet'
import L from "leaflet"
import axios from 'axios'
import { haversineKm } from '@/lib/geocoding'

type Props = {
    driverLocation: [number, number] | null,
    pickUpLocation: [number, number] | null,
    dropLocation: [number, number] | null,
    mapStatus: "arriving" | "ongoing" | "completed"
    onStats: (data: {
        distanceToPickUp: number,
        etaToPickUp: number,
        distanceToDrop: number,
        etaToDrop: number
    }) => void

}

function FitInitialBounds({ p1, p2 }: { p1: [number, number]; p2: [number, number] }) {
    const map = useMap();
    const fittedRef = useRef(false);

    useEffect(() => {
        if (fittedRef.current) return;
        fittedRef.current = true;
        const timer = setTimeout(() => {
            map.invalidateSize();
            map.fitBounds([p1, p2], { padding: [55, 55], maxZoom: 15, animate: true });
        }, 100);
        return () => clearTimeout(timer);
    }, [p1[0], p1[1], p2[0], p2[1], map]);

    return null;
}

const OSRM_TIMEOUT_MS = 6000;
const FALLBACK_SPEED_KMH = 30;

const pickUpIcon = new L.DivIcon({
    html: `<div style="display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 4px 12px rgba(0,0,0,0.28)">
        <div style="background:#0a0a0a;color:#fff;padding:5px 13px;border-radius:100px;font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;white-space:nowrap;font-family:system-ui">
        PICKUP
        </div>
        <div style="width:2px;height:9px;background:#0a0a0a"></div>
        <div style="width:10px;height:10px;background:#0a0a0a;border-radius:50%;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3)"></div>
        </div>`,
    className: "",
    iconSize: [80, 50],
    iconAnchor: [40, 50]
})

const dropIcon = new L.DivIcon({
    html: `<div style="display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 4px 12px rgba(0,0,0,0.28)">
        <div style="background:#0a0a0a;color:#fff;padding:5px 13px;border-radius:100px;font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;white-space:nowrap;font-family:system-ui">
        DROP
        </div>
        <div style="width:2px;height:9px;background:#0a0a0a"></div>
        <div style="width:10px;height:10px;background:#0a0a0a;border-radius:50%;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3)"></div>
        </div>`,
    className: "",
    iconSize: [70, 50],
    iconAnchor: [35, 50]
})

const driverIcon = new L.DivIcon({
    html: `<div id="car-marker" style=" 
            width:38px; height:38px;
            display:flex;align-items:center;justify-content:center;
            transform-origin:center;
            transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); 
            filter: drop-shadow(0 4px 10px rgba(0,0,0,0.3));
            "> 
            <div style=" 
            background:#0a0a0a; 
            width:34px; height:34px;
            border-radius:50%;
            display:flex; align-items:center; justify-content:center;
            box-shadow: 0 0 0 2.5px #fff, 0 4px 14px rgba(0,0,0,0.35);
            ">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M5 11L6.5 6.5H17.5L19 11" stroke="white" stroke-width="1.6" stroke-linecap="round"/>
            <rect x="3" y="11" width="18" height="7" rx="2" stroke="white" stroke-width="1.6" />
            <circle cx="7.5" cy="18.5" r="1.5" fill="white" />
            <circle cx="16.5" cy="18.5" r="1.5" fill="white" />
            <path d="M3 14H21" stroke="white" stroke-width="1" opacity="0.35" />
            </svg>
            </div>
            </div>
            `,
    className: "",
    iconSize: [38, 38],
    iconAnchor: [19, 19]
})

const isValidCoords = (coords: any): coords is [number, number] =>
    Array.isArray(coords) &&
    coords.length === 2 &&
    typeof coords[0] === 'number' &&
    typeof coords[1] === 'number' &&
    !isNaN(coords[0]) &&
    !isNaN(coords[1]);

const fetchOsrmRoute = async (
    start: [number, number],
    end: [number, number],
    signal?: AbortSignal
): Promise<{ coords: [number, number][]; distanceKm: number; etaMin: number }> => {
    try {
        const res = await axios.get(
            `https://router.project-osrm.org/route/v1/driving/${start[1]},${start[0]};${end[1]},${end[0]}?overview=full&geometries=geojson`,
            { signal, timeout: OSRM_TIMEOUT_MS }
        );
        const route = res.data?.routes?.[0];
        if (route?.geometry?.coordinates?.length) {
            return {
                coords: route.geometry.coordinates.map(([lon, lat]: number[]) => [lat, lon] as [number, number]),
                distanceKm: (route.distance ?? 0) / 1000,
                etaMin: (route.duration ?? 0) / 60
            };
        }
    } catch (error) {
        if (axios.isCancel(error)) throw error;
        console.log(error);
    }

    const distanceKm = haversineKm(start, end);
    return {
        coords: [start, end],
        distanceKm,
        etaMin: (distanceKm / FALLBACK_SPEED_KMH) * 60
    };
};

function LiveRideMap({ driverLocation, pickUpLocation, dropLocation, mapStatus, onStats }: Props) {

    const [routeToPickUp, setRouteToPickUp] = useState<[number, number][]>([])
    const [routeToDrop, setRouteToDrop] = useState<[number, number][]>([])

    const lastFetchedPosRef = useRef<[number, number] | null>(null)
    const lastFetchedAtRef = useRef<number>(0)
    const lastMapStatusRef = useRef<string>("")
    const driverAbortRef = useRef<AbortController | null>(null)
    const hasDriverDropRouteRef = useRef<boolean>(false)
    const onStatsRef = useRef(onStats)
    onStatsRef.current = onStats

    const statsRef = useRef({
        distanceToPickUp: 0,
        etaToPickUp: 0,
        distanceToDrop: 0,
        etaToDrop: 0
    })

    const isValidDriver = isValidCoords(driverLocation);
    const isValidPickUp = isValidCoords(pickUpLocation);
    const isValidDrop = isValidCoords(dropLocation);

    useEffect(() => {
        return () => {
            driverAbortRef.current?.abort();
        };
    }, []);

    // Fetch Pickup -> Drop route immediately without waiting for driverLocation
    useEffect(() => {
        if (!isValidPickUp || !isValidDrop || mapStatus === "completed") return;
        if (mapStatus === "ongoing" && hasDriverDropRouteRef.current) return;

        const controller = new AbortController();

        const loadBaseDropRoute = async () => {
            try {
                const route = await fetchOsrmRoute(pickUpLocation, dropLocation, controller.signal);
                if (mapStatus === "ongoing" && hasDriverDropRouteRef.current) return;

                setRouteToDrop(route.coords);
                statsRef.current = {
                    ...statsRef.current,
                    distanceToDrop: route.distanceKm,
                    etaToDrop: route.etaMin
                };
                onStatsRef.current?.(statsRef.current);
            } catch (error) {
                if (!axios.isCancel(error)) console.log(error);
            }
        };

        loadBaseDropRoute();
        return () => controller.abort();
    }, [pickUpLocation?.[0], pickUpLocation?.[1], dropLocation?.[0], dropLocation?.[1], mapStatus]);

    // Fetch driver-specific route when driverLocation is available or mapStatus changes
    useEffect(() => {
        if (!isValidDriver || !isValidPickUp || !isValidDrop || mapStatus === "completed") return;

        const now = Date.now();
        const statusChanged = lastMapStatusRef.current !== mapStatus;
        const movedKm = lastFetchedPosRef.current ? haversineKm(lastFetchedPosRef.current, driverLocation) : Infinity;

        if (!statusChanged && movedKm < 0.05 && now - lastFetchedAtRef.current < 10000) {
            return;
        }

        lastFetchedPosRef.current = driverLocation;
        lastFetchedAtRef.current = now;
        lastMapStatusRef.current = mapStatus;

        driverAbortRef.current?.abort();
        const controller = new AbortController();
        driverAbortRef.current = controller;

        const fetchDriverRoute = async () => {
            try {
                if (mapStatus === "arriving") {
                    hasDriverDropRouteRef.current = false;
                    const pickUpRoute = await fetchOsrmRoute(driverLocation, pickUpLocation, controller.signal);
                    setRouteToPickUp(pickUpRoute.coords);
                    statsRef.current = {
                        ...statsRef.current,
                        distanceToPickUp: pickUpRoute.distanceKm,
                        etaToPickUp: pickUpRoute.etaMin
                    };
                    onStatsRef.current?.(statsRef.current);
                } else {
                    setRouteToPickUp([]);
                    const dropRoute = await fetchOsrmRoute(driverLocation, dropLocation, controller.signal);
                    hasDriverDropRouteRef.current = true;
                    setRouteToDrop(dropRoute.coords);
                    statsRef.current = {
                        distanceToPickUp: 0,
                        etaToPickUp: 0,
                        distanceToDrop: dropRoute.distanceKm,
                        etaToDrop: dropRoute.etaMin
                    };
                    onStatsRef.current?.(statsRef.current);
                }
            } catch (error) {
                if (!axios.isCancel(error)) console.log(error);
            }
        };

        fetchDriverRoute();
    }, [driverLocation?.[0], driverLocation?.[1], pickUpLocation?.[0], pickUpLocation?.[1], dropLocation?.[0], dropLocation?.[1], mapStatus]);

    const showPickUpMarker = mapStatus === "arriving"
    const showPickUpRoute = mapStatus === "arriving" && routeToPickUp.length > 0
    const showDropRoute = mapStatus !== "completed" && routeToDrop.length > 0

    return (
        <div className='relative h-full w-full bg-zinc-100'>
            <MapContainer
                style={{ width: "100%", height: "100%" }}
                center={pickUpLocation as any}
                zoom={13}
                zoomControl={false}
            >
                <TileLayer
                    attribution='&copy; <a href="https://carto.com/">CARTO</a> contributors'
                    url={process.env.NEXT_PUBLIC_CARDO_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'}
                />

                {isValidPickUp && isValidDrop && (
                    <FitInitialBounds p1={pickUpLocation} p2={dropLocation} />
                )}

                {isValidPickUp && showPickUpMarker && (
                    <Marker
                        position={pickUpLocation}
                        icon={pickUpIcon}
                    />
                )}

                {isValidDrop && (
                    <Marker
                        position={dropLocation}
                        icon={dropIcon}
                    />
                )}

                {isValidDriver && (
                    <Marker
                        position={driverLocation}
                        icon={driverIcon}
                    />
                )}

                {showPickUpRoute && (
                    <Polyline positions={routeToPickUp} pathOptions={{ color: "#0a0a0a", weight: 4, dashArray: "2 10", lineCap: "round" }} />
                )}

                {showDropRoute && (
                    <Polyline positions={routeToDrop} pathOptions={{ color: "#0a0a0a", weight: 4, lineCap: "round", lineJoin: "round" }} />
                )}
            </MapContainer>
        </div>
    )
}

export default React.memo(LiveRideMap);