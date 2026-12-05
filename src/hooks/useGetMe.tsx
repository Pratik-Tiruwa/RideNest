'use client'
import { getSocket } from '@/lib/socket'
import { setUserData } from '@/redux/userSlice'
import axios from 'axios'
import React, { useEffect } from 'react'
import { useDispatch } from 'react-redux'

const useGetMe = (enabled: boolean) => {
    const dispatch = useDispatch();

    useEffect(() => {

        if (!enabled) return;

        let cleanupSocket: (() => void) | undefined;

        const getMe = async () => {
            try {
                const { data } = await axios.get('/api/user/me')
                dispatch(setUserData(data))

                if (data?._id) {
                    const socket = getSocket();
                    const emitIdentity = () => socket.emit("identity", data._id);

                    emitIdentity();
                    socket.on("connect", emitIdentity)

                    cleanupSocket = () => {
                        socket.off("connect", emitIdentity);
                    };
                }
            } catch (error) {
                console.log(error)
            }
        }
        getMe()

        return () => {
            cleanupSocket?.();
        }
    }, [enabled, dispatch])
}

export default useGetMe