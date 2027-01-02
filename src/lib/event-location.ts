import { z } from "zod";

export const LOCATION_MAX_LENGTH = 200;

/** Ort einer Veranstaltung in einer Zeile, leer = kein Ort */
export const locationSchema = z
  .string()
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .pipe(z.string().max(LOCATION_MAX_LENGTH))
  .nullable()
  .transform((s) => s || null);
