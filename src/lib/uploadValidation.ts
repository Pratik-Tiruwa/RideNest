const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const DOCUMENT_MIME_TYPES = new Set([
  ...IMAGE_MIME_TYPES,
  "application/pdf",
]);

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

function detectMimeFromMagicBytes(buffer: Buffer): string | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(4, 8).toString("ascii") === "ftyp" &&
    ["avif", "avis"].includes(buffer.subarray(8, 12).toString("ascii"))
  ) {
    return "image/avif";
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  return null;
}

/**
 * Validates an uploaded file's MIME type, 5MB size limit, and actual binary magic bytes.
 */
export async function validateUploadFile(
  file: unknown,
  options: { allowPdf?: boolean } = {}
): Promise<{ error: string } | { buffer: Buffer }> {
  const allowPdf = options.allowPdf ?? false;
  if (!file || typeof file !== "object" || !("arrayBuffer" in file) || !("size" in file) || !("type" in file)) {
    return { error: "Invalid file upload." };
  }

  const blob = file as Blob;
  const allowed = allowPdf ? DOCUMENT_MIME_TYPES : IMAGE_MIME_TYPES;

  if (blob.type && !allowed.has(blob.type)) {
    return {
      error:
        "Invalid file type. Only JPG, PNG, WEBP, AVIF" +
        (allowPdf ? ", PDF" : "") +
        " allowed.",
    };
  }

  if (blob.size <= 0) {
    return { error: "Uploaded file is empty." };
  }

  if (blob.size > MAX_UPLOAD_SIZE_BYTES) {
    return { error: "File size exceeds 5MB limit." };
  }

  const buffer = Buffer.from(await blob.arrayBuffer());
  if (buffer.length > MAX_UPLOAD_SIZE_BYTES) {
    return { error: "File size exceeds 5MB limit." };
  }

  const detectedMime = detectMimeFromMagicBytes(buffer);
  if (!detectedMime || !allowed.has(detectedMime)) {
    return {
      error:
        "Invalid or unsupported file content. Only JPG, PNG, WEBP, AVIF" +
        (allowPdf ? ", PDF" : "") +
        " allowed.",
    };
  }

  return { buffer };
}
