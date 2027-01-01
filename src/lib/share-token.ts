import { randomBytes } from "crypto";

/** URL-sicheres Token für öffentliche Schichtplan-Links (ohne Login). */
export function randomScheduleShareToken(): string {
  return randomBytes(18).toString("base64url");
}
