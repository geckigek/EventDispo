import { requireEventCreatorPage } from "@/lib/event-creator-page";
import { listStations, listUnassignedNames } from "@/lib/stations";
import { StationCatalog } from "./StationCatalog";

export default async function StationsPage() {
  await requireEventCreatorPage();
  const [stations, unassigned] = await Promise.all([listStations(), listUnassignedNames()]);
  return <StationCatalog stations={stations} unassigned={unassigned} />;
}
