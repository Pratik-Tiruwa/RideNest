import crypto from "crypto";

const ALGORITHM_BY_SECRET_LEN: Record<number, string> = {
  16: "aes-128-cbc",
  24: "aes-192-cbc",
  32: "aes-256-cbc",
};

/**
 * Generates a ZegoCloud Token04 on the server using AES-CBC encryption.
 * Returns a token string in the format `04<base64>` suitable for
 * `ZegoUIKitPrebuilt.generateKitTokenForProduction`.
 */
export function generateZegoToken04(params: {
  appId: number;
  serverSecret: string;
  userId: string;
  effectiveTimeInSeconds?: number;
  payload?: string;
}): string {
  const {
    appId,
    serverSecret,
    userId,
    effectiveTimeInSeconds = 3600,
    payload = "",
  } = params;

  if (!Number.isFinite(appId) || appId <= 0) {
    throw new Error("Invalid Zego App ID");
  }
  if (!userId) {
    throw new Error("userId is required");
  }

  const secretBytes = Buffer.from(serverSecret, "utf8");
  const algorithm = ALGORITHM_BY_SECRET_LEN[secretBytes.length];
  if (!algorithm) {
    throw new Error("Zego serverSecret must be 16, 24, or 32 bytes");
  }

  const ctime = Math.floor(Date.now() / 1000);
  const expire = ctime + effectiveTimeInSeconds;
  const nonce = crypto.randomInt(0, 2147483647);

  const tokenBody = JSON.stringify({
    app_id: appId,
    user_id: userId,
    nonce,
    ctime,
    expire,
    payload,
  });

  const iv = crypto.randomBytes(8).toString("hex"); // 16 ASCII bytes
  const cipher = crypto.createCipheriv(algorithm, secretBytes, Buffer.from(iv, "utf8"));
  const encrypted = Buffer.concat([cipher.update(tokenBody, "utf8"), cipher.final()]);

  const packet = Buffer.alloc(28 + encrypted.length);
  packet.writeBigInt64BE(BigInt(expire), 0);
  packet.writeUInt16BE(iv.length, 8);
  packet.write(iv, 10, "utf8");
  packet.writeUInt16BE(encrypted.length, 26);
  encrypted.copy(packet, 28);

  return `04${packet.toString("base64")}`;
}
