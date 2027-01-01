import { z } from "zod";

/** Altersstufen statt Geburtsdatum: Mehr braucht die Planung nicht. */
export const AGE_LABELS: Record<number, string> = { 0: "Unter 16", 16: "16 oder 17", 18: "Ab 18" };
export const MIN_AGES = [16, 18] as const;

export const ageSchema = z.union([z.literal(0), z.literal(16), z.literal(18), z.null()]);
export const minAgeSchema = z.union([z.literal(16), z.literal(18), z.null()]);
