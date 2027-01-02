import { AppPermission } from "@prisma/client";
import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/api-session";
import { roleHasPermission } from "@/lib/permissions";
import { joinName } from "@/lib/person-name";
import { prisma } from "@/lib/prisma";
import { createProfileResolver } from "@/lib/volunteer-transfer";
import { readVolunteerYaml, YamlFileError } from "@/lib/volunteer-yaml";

type Params = { params: Promise<{ id: string }> };

/** Liest das Profil einer Person aus einer YAML-Datei für das Formular. Gespeichert wird erst dort. */
export async function POST(req: Request, props: Params) {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  if (!(await roleHasPermission(user.role, AppPermission.VOLUNTEERS_POOL_MANAGE))) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }
  const { id } = await props.params;
  const volunteer = await prisma.volunteer.findUnique({ where: { id }, select: { email: true } });
  if (!volunteer) return NextResponse.json({ error: "Helfer nicht gefunden" }, { status: 404 });
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof Blob)) return NextResponse.json({ error: "Datei fehlt" }, { status: 400 });

  try {
    const { people, problems } = await readVolunteerYaml(file);
    // Aus einer Datei mit mehreren Personen zählt der Eintrag mit passender E-Mail.
    const person = people.find((p) => p.email === volunteer.email) ?? (people.length === 1 ? people[0] : null);
    if (!person) {
      const error = problems[0]
        ? `${problems[0].entry}: ${problems[0].text}`
        : "Diese Person steht nicht in der Datei.";
      return NextResponse.json({ error }, { status: 400 });
    }
    if (!person.profile) return NextResponse.json({ error: "Die Datei enthält kein Profil." }, { status: 400 });
    const resolver = await createProfileResolver([person.profile]);
    const profile = resolver.resolve(person.profile);
    return NextResponse.json({
      profile,
      unknownStations: resolver.unknownStations(),
      otherPerson:
        person.email === volunteer.email
          ? null
          : joinName({ firstName: person.firstName ?? "", lastName: person.lastName }),
    });
  } catch (e) {
    if (e instanceof YamlFileError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
