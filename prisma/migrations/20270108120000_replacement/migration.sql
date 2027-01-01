-- Nachrücken nach einer Absage, standardmäßig ausgeschaltet
CREATE TYPE "ReplacementMode" AS ENUM ('OFF', 'SUGGEST', 'ASK');

ALTER TABLE "Event" ADD COLUMN "replacementMode" "ReplacementMode" NOT NULL DEFAULT 'OFF';
