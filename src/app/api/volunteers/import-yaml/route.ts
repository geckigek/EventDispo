import { AppPermission } from "@prisma/client";
import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity-log";
import { getAppSession } from "@/lib/api-session";
import { roleHasPermission } from "@/lib/permissions";
import { isDuplicate } from "@/lib/stations";
import { importVolunteers } from "@/lib/volunteer-transfer";
import { readVolunteerYaml, YamlFileError } from "@/lib/volunteer-yaml";

/**
 * Helfer aus einer YAML-Datei. Ohne save=1 wird nur gemeldet, was sich ändern würde.
 * Fehlende Stationen kommen in den Katalog, wenn sie als `station` mitgeschickt werden oder mit allStations=1 alle.
 */
export async function POST(req: Request) {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  if (!(await roleHasPermission(user.role, AppPermission.VOLUNTEERS_POOL_IMPORT))) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof Blob)) return NextResponse.json({ error: "Datei fehlt" }, { status: 400 });
  const save = form.get("save") === "1";
  const allStations = form.get("allStations") === "1";
  const stations = form.getAll("station").filter((s) => typeof s === "string");
  const canCreateStations = await roleHasPermission(user.role, AppPermission.EVENTS_CREATE);
  if (stations.length > 0 && !canCreateStations) {
    return NextResponse.json({ error: "Du darfst keine Stationen anlegen." }, { status: 403 });
  }

  try {
    const { people, problems } = await readVolunteerYaml(file);
    if (people.some((p) => p.profile) && !(await roleHasPermission(user.role, AppPermission.VOLUNTEERS_POOL_MANAGE))) {
      return NextResponse.json(
        { error: "Die Datei enthält Profile. Dafür brauchst du das Recht, den Helfer-Pool zu bearbeiten." },
        { status: 403 },
      );
    }
    const report = await importVolunteers(people, problems, {
      save,
      newStations: allStations && canCreateStations ? "all" : stations,
    });
    const changed = report.created.length + report.updated.length;
    if (save && changed > 0) {
      await logActivity({
        action: "volunteer.imported",
        details: `Aus YAML: ${report.created.length} neu, ${report.updated.length} geändert`,
      });
    }
    if (save) {
      for (const name of report.createdStations) {
        await logActivity({ action: "catalog.station_saved", details: `„${name}“ angelegt (Helfer-Import)` });
      }
    }
    return NextResponse.json({ ...report, canCreateStations });
  } catch (e) {
    if (e instanceof YamlFileError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (isDuplicate(e)) {
      return NextResponse.json(
        { error: "Es wurde nichts importiert, weil es einen Eintrag inzwischen schon gibt. Bitte wähle die Datei noch einmal aus." },
        { status: 409 },
      );
    }
    throw e;
  }
}
