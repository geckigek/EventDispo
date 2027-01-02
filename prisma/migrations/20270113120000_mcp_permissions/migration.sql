-- Was KI-Programme über das Ablegen von Vorschlägen hinaus dürfen
ALTER TABLE "AppSettings" ADD COLUMN "mcpCanApply" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AppSettings" ADD COLUMN "mcpCanSend" BOOLEAN NOT NULL DEFAULT false;
