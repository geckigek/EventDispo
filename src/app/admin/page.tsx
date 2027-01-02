import { LinkRow } from "@/components/LinkRow";

export default function AdminPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Administration</h1>
      <ul className="panel space-y-2">
        <li>
          <LinkRow href="/admin/users" icon="user" title="Benutzer" description="Konten und Rollen verwalten" />
        </li>
        <li>
          <LinkRow
            href="/admin/permissions"
            icon="shield"
            title="Rollen & Rechte"
            description="Berechtigungen für Eventplaner, Event-Admins und Helfer"
          />
        </li>
        <li>
          <LinkRow href="/admin/smtp" icon="mail" title="E-Mail (SMTP)" description="Server für System-E-Mails" />
        </li>
        <li>
          <LinkRow href="/admin/https" icon="lock" title="Domain & HTTPS" description="Zertifikat und Erreichbarkeit prüfen" />
        </li>
        <li>
          <LinkRow href="/admin/ki" icon="send" title="KI-Anbindung" description="Claude, ChatGPT oder lokale KI anbinden" />
        </li>
        <li>
          <LinkRow href="/admin/protokoll" icon="list" title="Protokoll" description="Anmeldungen und Änderungen nachvollziehen" />
        </li>
        <li>
          <LinkRow
            href="/admin/branding"
            icon="image"
            title="Branding"
            description="Logo und Favicon für die Anwendung"
          />
        </li>
      </ul>
    </div>
  );
}
