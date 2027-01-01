-- Wird bei jeder Passwortänderung erhöht, damit bestehende Anmeldungen ungültig werden.
ALTER TABLE "User" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;
