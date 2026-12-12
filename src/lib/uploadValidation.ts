const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const DOCUMENT_MIME_TYPES = new Set([
  ...IMAGE_MIME_TYPES,
  "application/pdf",
]);

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

function matchesMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (mimeType === "image/png") {
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (mimeType === "application/pdf") {
    return buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  return false;
}

/**
 * Validates an uploaded file's MIME type, 5MB size limit, and binary magic bytes.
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

  if (!allowed.has(blob.type)) {
    return {
      error:
        "Invalid file type. Only JPG, PNG, WEBP" +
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

  if (!matchesMagicBytes(buffer, blob.type)) {
    return { error: "File content does not match declared file type." };
  }

  return { buffer };
}
