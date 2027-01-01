-- CreateEnum
CREATE TYPE "SystemRole" AS ENUM ('ADMIN', 'EVENT_PLANNER', 'HELPER');

-- CreateEnum
CREATE TYPE "DayDispositionKind" AS ENUM ('NO_DISPO', 'SETUP', 'TEARDOWN', 'EVENT', 'SETUP_AND_EVENT', 'TEARDOWN_AND_EVENT', 'CUSTOM');

-- CreateEnum
CREATE TYPE "ShiftKind" AS ENUM ('EVENT', 'SETUP', 'TEARDOWN');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('DRAFT', 'PROPOSED_CHOICE', 'PROPOSED_COMPETING', 'RESERVED_SELF', 'CONFIRMED', 'DECLINED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "CompetingInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "SelfSignupStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "OfferBundleStatus" AS ENUM ('OPEN', 'RESOLVED', 'CANCELLED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "role" "SystemRole" NOT NULL DEFAULT 'HELPER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Volunteer" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Volunteer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "createdById" TEXT NOT NULL,
    "schedulePublishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventRosterEntry" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventRosterEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventDay" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" "DayDispositionKind" NOT NULL,
    "note" TEXT,
    "showDispositionGrid" BOOLEAN NOT NULL DEFAULT true,
    "setupSignupEnabled" BOOLEAN NOT NULL DEFAULT false,
    "teardownSignupEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DispositionArea" (
    "id" TEXT NOT NULL,
    "eventDayId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DispositionArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DispositionTask" (
    "id" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subtitle" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DispositionTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shift" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "kind" "ShiftKind" NOT NULL DEFAULT 'EVENT',
    "startTime" TEXT NOT NULL,
    "endTime" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftSlot" (
    "id" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "isClosed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ShiftSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assignment" (
    "id" TEXT NOT NULL,
    "shiftSlotId" TEXT NOT NULL,
    "volunteerId" TEXT,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'DRAFT',
    "note" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferBundle" (
    "id" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "status" "OfferBundleStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfferBundle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferBundleOption" (
    "id" TEXT NOT NULL,
    "bundleId" TEXT NOT NULL,
    "shiftSlotId" TEXT NOT NULL,

    CONSTRAINT "OfferBundleOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlotCompetingInvite" (
    "id" TEXT NOT NULL,
    "shiftSlotId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "status" "CompetingInviteStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlotCompetingInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SelfSignupRequest" (
    "id" TEXT NOT NULL,
    "shiftSlotId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "status" "SelfSignupStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SelfSignupRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Volunteer_userId_key" ON "Volunteer"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Volunteer_email_key" ON "Volunteer"("email");

-- CreateIndex
CREATE UNIQUE INDEX "EventRosterEntry_eventId_volunteerId_key" ON "EventRosterEntry"("eventId", "volunteerId");

-- CreateIndex
CREATE UNIQUE INDEX "EventDay_eventId_date_key" ON "EventDay"("eventId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ShiftSlot_shiftId_index_key" ON "ShiftSlot"("shiftId", "index");

-- CreateIndex
CREATE UNIQUE INDEX "Assignment_shiftSlotId_key" ON "Assignment"("shiftSlotId");

-- CreateIndex
CREATE UNIQUE INDEX "OfferBundle_token_key" ON "OfferBundle"("token");

-- CreateIndex
CREATE UNIQUE INDEX "OfferBundleOption_bundleId_shiftSlotId_key" ON "OfferBundleOption"("bundleId", "shiftSlotId");

-- CreateIndex
CREATE UNIQUE INDEX "SlotCompetingInvite_shiftSlotId_volunteerId_key" ON "SlotCompetingInvite"("shiftSlotId", "volunteerId");

-- CreateIndex
CREATE UNIQUE INDEX "SelfSignupRequest_shiftSlotId_volunteerId_key" ON "SelfSignupRequest"("shiftSlotId", "volunteerId");

-- AddForeignKey
ALTER TABLE "Volunteer" ADD CONSTRAINT "Volunteer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventRosterEntry" ADD CONSTRAINT "EventRosterEntry_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventRosterEntry" ADD CONSTRAINT "EventRosterEntry_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventDay" ADD CONSTRAINT "EventDay_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispositionArea" ADD CONSTRAINT "DispositionArea_eventDayId_fkey" FOREIGN KEY ("eventDayId") REFERENCES "EventDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispositionTask" ADD CONSTRAINT "DispositionTask_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "DispositionArea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "DispositionTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftSlot" ADD CONSTRAINT "ShiftSlot_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_shiftSlotId_fkey" FOREIGN KEY ("shiftSlotId") REFERENCES "ShiftSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferBundle" ADD CONSTRAINT "OfferBundle_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferBundle" ADD CONSTRAINT "OfferBundle_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferBundleOption" ADD CONSTRAINT "OfferBundleOption_bundleId_fkey" FOREIGN KEY ("bundleId") REFERENCES "OfferBundle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferBundleOption" ADD CONSTRAINT "OfferBundleOption_shiftSlotId_fkey" FOREIGN KEY ("shiftSlotId") REFERENCES "ShiftSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlotCompetingInvite" ADD CONSTRAINT "SlotCompetingInvite_shiftSlotId_fkey" FOREIGN KEY ("shiftSlotId") REFERENCES "ShiftSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlotCompetingInvite" ADD CONSTRAINT "SlotCompetingInvite_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SelfSignupRequest" ADD CONSTRAINT "SelfSignupRequest_shiftSlotId_fkey" FOREIGN KEY ("shiftSlotId") REFERENCES "ShiftSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SelfSignupRequest" ADD CONSTRAINT "SelfSignupRequest_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

