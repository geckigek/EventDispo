-- Persönlicher Absage-Link aus der Bestätigungsmail
CREATE TABLE "AssignmentCancelLink" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "AssignmentCancelLink_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AssignmentCancelLink_assignmentId_key" ON "AssignmentCancelLink"("assignmentId");
CREATE UNIQUE INDEX "AssignmentCancelLink_token_key" ON "AssignmentCancelLink"("token");

ALTER TABLE "AssignmentCancelLink" ADD CONSTRAINT "AssignmentCancelLink_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssignmentCancelLink" ADD CONSTRAINT "AssignmentCancelLink_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
