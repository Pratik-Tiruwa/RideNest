import crypto from "crypto";

/**
 * Signs a short-lived HS256 JWT for authenticating Socket.io handshakes.
 */
export function signSocketJwt(payload: {
  id: string;
  role: string;
  expiresInSeconds?: number;
}): string {
  const secret = process.env.SOCKET_JWT_SECRET;
  if (!secret) {
    throw new Error("SOCKET_JWT_SECRET is not configured");
  }

  const now = Math.floor(Date.now() / 1000);
  const exp = now + (payload.expiresInSeconds ?? 300);

  const headerB64 = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" })
  ).toString("base64url");
  const bodyB64 = Buffer.from(
    JSON.stringify({
      id: payload.id,
      role: payload.role,
      iat: now,
      exp,
    })
  ).toString("base64url");

  const sigB64 = crypto
    .createHmac("sha256", secret)
    .update(`${headerB64}.${bodyB64}`)
    .digest("base64url");

  return `${headerB64}.${bodyB64}.${sigB64}`;
}
