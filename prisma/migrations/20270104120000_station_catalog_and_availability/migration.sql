-- CreateTable
CREATE TABLE "VolunteerProfile" (
    "volunteerId" TEXT NOT NULL,
    "age" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VolunteerProfile_pkey" PRIMARY KEY ("volunteerId")
);

-- CreateTable
CREATE TABLE "Station" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minAge" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StationName" (
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,

    CONSTRAINT "StationName_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "VolunteerStationWish" (
    "volunteerId" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "likes" BOOLEAN NOT NULL,

    CONSTRAINT "VolunteerStationWish_pkey" PRIMARY KEY ("volunteerId","stationId")
);

-- CreateTable
CREATE TABLE "EventAvailability" (
    "id" TEXT NOT NULL,
    "eventDayId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "fromTime" TEXT,
    "toTime" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Station_name_key" ON "Station"("name");

-- CreateIndex
CREATE UNIQUE INDEX "EventAvailability_eventDayId_volunteerId_key" ON "EventAvailability"("eventDayId", "volunteerId");

-- AddForeignKey
ALTER TABLE "VolunteerProfile" ADD CONSTRAINT "VolunteerProfile_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StationName" ADD CONSTRAINT "StationName_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VolunteerStationWish" ADD CONSTRAINT "VolunteerStationWish_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VolunteerStationWish" ADD CONSTRAINT "VolunteerStationWish_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventAvailability" ADD CONSTRAINT "EventAvailability_eventDayId_fkey" FOREIGN KEY ("eventDayId") REFERENCES "EventDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventAvailability" ADD CONSTRAINT "EventAvailability_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

