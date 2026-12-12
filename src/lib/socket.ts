import { Socket, io } from "socket.io-client";

let socket: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socket) {
    socket = io(process.env.NEXT_PUBLIC_SOCKET_SERVER_URL, {
      auth: async (cb) => {
        try {
          const res = await fetch("/api/socket/token", { cache: "no-store" });
          if (!res.ok) {
            cb({});
            return;
          }
          const data = await res.json();
          cb({ token: data.token });
        } catch {
          cb({});
        }
      },
    });
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
