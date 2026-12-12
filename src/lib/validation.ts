import mongoose from "mongoose";
import { NextResponse } from "next/server";

/**
 * Validates that a value is a string representing a valid MongoDB ObjectId.
 * Returns an HTTP 400 response if invalid, or null if valid.
 */
export function requireValidObjectId(
  id: unknown,
  label = "ID"
): NextResponse | null {
  if (typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { message: `Invalid ${label}` },
      { status: 400 }
    );
  }
  return null;
}

/**
 * Returns true only for non-empty strings, blocking NoSQL operator objects.
 */
export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
