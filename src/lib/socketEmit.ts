import axios from "axios";

/**
 * Sends an authenticated internal emit request to the RideNest socket server.
 */
export async function emitToSocket(
  endpoint: "/emit" | "/emit-all" | "/emit-room",
  payload: Record<string, unknown>
): Promise<void> {
  const baseUrl =
    process.env.SOCKET_SERVER_URL || process.env.NEXT_PUBLIC_SOCKET_SERVER_URL;
  if (!baseUrl) return;

  await axios.post(`${baseUrl}${endpoint}`, payload, {
    headers: {
      "x-socket-secret": process.env.SOCKET_INTERNAL_SECRET ?? "",
    },
  });
}
