-- Selbst geänderte E-Mail-Adressen sind unbestätigt und dürfen keine automatische Helfer-Verknüpfung auslösen.
ALTER TABLE "User" ADD COLUMN "emailSelfChangedAt" TIMESTAMP(3);
