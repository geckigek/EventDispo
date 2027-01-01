import { redirect } from "next/navigation";

/** Frühere Einzelansicht eines Tages; der Schichtplan zeigt inzwischen alle Tage. */
export default function DispoPage({ params }: { params: { id: string } }) {
  redirect(`/events/${params.id}/schichtplan`);
}
