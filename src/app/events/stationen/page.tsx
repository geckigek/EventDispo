import { requireEventCreatorPage } from "@/lib/event-creator-page";
import { listStations, listUnassignedNames } from "@/lib/stations";
import { listTags } from "@/lib/tag-list";
import { StationCatalog } from "./StationCatalog";

export default async function StationsPage() {
  await requireEventCreatorPage();
  const [stations, unassigned, knownTags] = await Promise.all([listStations(), listUnassignedNames(), listTags()]);
  return <StationCatalog knownTags={knownTags} stations={stations} unassigned={unassigned} />;
}
