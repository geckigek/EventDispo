-- Frei vergebene Tags wie „Ofen“ oder „Kasse“ für Personen und Stationen
ALTER TABLE "VolunteerProfile" ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Station" ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
