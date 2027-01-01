import { redirect } from "next/navigation";

/** Frühere Einzelansicht eines Tages; der Schichtplan zeigt inzwischen alle Tage. */
export default async function DispoPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  redirect(`/events/${params.id}/schichtplan`);
}
