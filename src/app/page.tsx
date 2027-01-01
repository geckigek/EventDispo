import { redirect } from "next/navigation";

/** Keine eigene Startseite: /login leitet angemeldete Benutzer zum Dashboard weiter. */
export default function HomePage() {
  redirect("/login");
}
