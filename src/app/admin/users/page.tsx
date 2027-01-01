"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { listName } from "@/lib/person-name";
import { PasswordResetModal } from "./PasswordResetModal";
import { RenameUserModal } from "./RenameUserModal";

type VolunteerRef = { id: string; fullName: string; email: string };
type UnlinkedVolunteer = VolunteerRef & { firstName: string; lastName: string };

type UserRow = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  name: string;
  role: string;
  phone: string | null;
  createdAt: string;
  emailSelfChangedAt: string | null;
  volunteer: VolunteerRef | null;
};

const ROLES = ["ADMIN", "EVENT_PLANNER", "EVENT_ADMIN", "HELPER"] as const;

function roleSelectLabel(role: string): string {
  if (role === "ADMIN") return "Administrator";
  if (role === "EVENT_PLANNER") return "Eventplaner";
  if (role === "EVENT_ADMIN") return "Event-Admin";
  if (role === "HELPER") return "Helfer";
  return role;
}

const emptyCreateForm = {
  firstName: "",
  lastName: "",
  email: "",
  password: "",
  phone: "",
  role: "HELPER" as (typeof ROLES)[number],
};

const createFieldClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-blue dark:focus:ring-brand-blue/25";

const createLabelClass =
  "flex flex-col gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [unlinkedVolunteers, setUnlinkedVolunteers] = useState<UnlinkedVolunteer[]>([]);
  /** Konto, für das gerade ein Helfer-Eintrag ausgewählt wird */
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [resetUser, setResetUser] = useState<UserRow | null>(null);
  const [renameUser, setRenameUser] = useState<UserRow | null>(null);
  const [linkAllPending, setLinkAllPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState(emptyCreateForm);
  const [createPending, setCreatePending] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/users", { credentials: "include" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      setErr(j.error ?? "Laden fehlgeschlagen.");
      setUsers([]);
      return;
    }
    setUsers(j.users ?? []);
    setUnlinkedVolunteers(j.unlinkedVolunteers ?? []);
    setCurrentUserId(j.currentUserId ?? null);
    setErr(null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createUser(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setCreatePending(true);
    try {
      const r = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          firstName: createForm.firstName,
          lastName: createForm.lastName,
          email: createForm.email,
          password: createForm.password,
          phone: createForm.phone.trim() || undefined,
          role: createForm.role,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(typeof j.error === "string" ? j.error : "Anlegen fehlgeschlagen.");
        return;
      }
      setCreateForm({ ...emptyCreateForm });
      setMsg(
        j.linked ? "Benutzer wurde angelegt und mit dem Helfer-Eintrag verknüpft." : "Benutzer wurde angelegt.",
      );
      await load();
    } finally {
      setCreatePending(false);
    }
  }

  async function setRole(userId: string, role: string) {
    setMsg(null);
    setErr(null);
    setPendingId(userId);
    try {
      const r = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ role }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(j.error ?? "Aktualisierung fehlgeschlagen.");
        return;
      }
      setMsg("Rolle aktualisiert.");
      await load();
    } finally {
      setPendingId(null);
    }
  }

  async function setVolunteer(user: UserRow, volunteerId: string | null) {
    if (
      volunteerId === null &&
      !confirm(`Verknüpfung von ${user.name} mit dem Helfer-Eintrag „${user.volunteer?.fullName}“ lösen?`)
    ) {
      return;
    }
    setMsg(null);
    setErr(null);
    setPendingId(user.id);
    try {
      const r = await fetch(`/api/admin/users/${user.id}/volunteer`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ volunteerId }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(j.error ?? "Verknüpfung fehlgeschlagen.");
        return;
      }
      setLinkingId(null);
      setMsg(volunteerId ? "Verknüpfung gespeichert." : "Verknüpfung gelöst.");
      await load();
    } finally {
      setPendingId(null);
    }
  }

  const volunteerByEmail = new Map(unlinkedVolunteers.map((v) => [v.email, v]));
  const matches = (users ?? []).flatMap((u) => {
    const volunteer = volunteerByEmail.get(u.email);
    return volunteer && !u.volunteer && !u.emailSelfChangedAt ? [{ user: u, volunteer }] : [];
  });

  async function linkAll() {
    setMsg(null);
    setErr(null);
    setLinkAllPending(true);
    try {
      const r = await fetch("/api/admin/users/link-volunteers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ userIds: matches.map((m) => m.user.id) }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(j.error ?? "Verknüpfung fehlgeschlagen.");
        return;
      }
      setMsg(j.linked === 1 ? "1 Konto verknüpft." : `${j.linked} Konten verknüpft.`);
      await load();
    } finally {
      setLinkAllPending(false);
    }
  }

  if (!users) {
    return <p className="text-slate-600 dark:text-slate-400">{err ?? "Lade…"}</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Benutzer</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Benutzer anlegen, Rollen zuweisen und Passwörter zurücksetzen. Der letzte Administrator kann nicht heruntergestuft werden.
        </p>
      </div>

      {msg && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
          {msg}
        </p>
      )}
      {err && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
          {err}
        </p>
      )}

      <form
        onSubmit={(e) => void createUser(e)}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800"
      >
        <div className="border-b border-slate-200 px-6 py-5 dark:border-slate-700 sm:px-8">
          <div className="flex flex-wrap items-start gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Neuen Benutzer anlegen
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Der Nutzer kann sich mit E-Mail und initialem Passwort anmelden und das Passwort später unter{" "}
                <span className="font-medium text-slate-700 dark:text-slate-300">Konto</span> ändern.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-8 p-6 sm:p-8">
          <section aria-labelledby="create-user-profile">
            <h3
              id="create-user-profile"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Stammdaten
            </h3>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <label className={createLabelClass}>
                <span>Vorname</span>
                <input
                  maxLength={100}
                  value={createForm.firstName}
                  onChange={(e) => setCreateForm((f) => ({ ...f, firstName: e.target.value }))}
                  className={createFieldClass}
                />
              </label>
              <label className={createLabelClass}>
                <span>Nachname</span>
                <input
                  required
                  maxLength={100}
                  value={createForm.lastName}
                  onChange={(e) => setCreateForm((f) => ({ ...f, lastName: e.target.value }))}
                  className={createFieldClass}
                />
              </label>
              <label className={createLabelClass}>
                <span>E-Mail</span>
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={createForm.email}
                  onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                  className={createFieldClass}
                  placeholder="name@beispiel.de"
                />
              </label>
              <label className={createLabelClass}>
                <span>
                  Telefon{" "}
                  <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
                </span>
                <input
                  type="tel"
                  value={createForm.phone}
                  onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
                  className={createFieldClass}
                  placeholder="z. B. für Rückfragen"
                />
              </label>
            </div>
          </section>

          <section
            aria-labelledby="create-user-access"
            className="border-t border-slate-200 pt-8 dark:border-slate-600/80"
          >
            <h3
              id="create-user-access"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Zugang &amp; Rolle
            </h3>
            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              <label className={createLabelClass}>
                <span>Initiales Passwort</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                  className={createFieldClass}
                  placeholder="Mindestens 8 Zeichen"
                />
                <span className="text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                  Wird verschlüsselt gespeichert. Teile das Passwort dem Nutzer sicher mit.
                </span>
              </label>
              <label className={createLabelClass}>
                <span>Rolle</span>
                <select
                  value={createForm.role}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, role: e.target.value as (typeof ROLES)[number] }))
                  }
                  className={createFieldClass}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {roleSelectLabel(r)}
                    </option>
                  ))}
                </select>
                <span className="text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                  Rechte für Eventplaner, Event-Admin und Helfer kannst du unter „Rollen &amp; Rechte“ fein einstellen.
                </span>
              </label>
            </div>
          </section>

          <div className="flex border-t border-slate-200 pt-6 dark:border-slate-600/80 sm:justify-end">
            <button
              type="submit"
              disabled={createPending}
              className="inline-flex w-full items-center justify-center rounded-lg bg-brand-blue px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0047d6] focus:outline-none focus:ring-2 focus:ring-brand-blue/40 disabled:opacity-50 sm:w-auto sm:min-w-[11rem]"
            >
              {createPending ? "Wird angelegt…" : "Benutzer anlegen"}
            </button>
          </div>
        </div>
      </form>

      {matches.length > 0 && (
        <section className="panel">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Konten mit passendem Helfer-Eintrag
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Gleiche E-Mail-Adresse, aber noch nicht verknüpft. Bitte prüfe kurz, ob die Namen zusammenpassen.
          </p>
          <ul className="mt-4 max-h-60 space-y-1 overflow-y-auto text-sm text-slate-900 dark:text-slate-100">
            {matches.map(({ user, volunteer }) => (
              <li key={user.id}>
                Konto {user.name} – Helfer {volunteer.fullName}{" "}
                <span className="text-slate-500 dark:text-slate-400">({user.email})</span>
              </li>
            ))}
          </ul>
          <button type="button" disabled={linkAllPending} onClick={() => void linkAll()} className="btn-primary mt-4">
            {linkAllPending ? "Wird verknüpft…" : "Alle mit gleicher E-Mail verknüpfen"}
          </button>
        </section>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <table className="w-full min-w-[56rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left dark:border-slate-600 dark:bg-slate-800/80">
              <th className="px-3 py-2 font-semibold">Name</th>
              <th className="px-3 py-2 font-semibold">E-Mail</th>
              <th className="px-3 py-2 font-semibold">Rolle</th>
              <th className="px-3 py-2 font-semibold">Helfer-Eintrag</th>
              <th className="px-3 py-2 font-semibold">Passwort</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-slate-100 dark:border-slate-700">
                <td className="px-3 py-2 text-slate-900 dark:text-slate-100">
                  {listName(u)}
                  <button
                    type="button"
                    onClick={() => setRenameUser(u)}
                    aria-label={`Namen von ${u.name} ändern`}
                    className="ml-3 text-xs font-medium text-brand-blue hover:underline dark:text-sky-400"
                  >
                    Ändern
                  </button>
                </td>
                <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                  {u.email}
                  {u.emailSelfChangedAt && (
                    <span className="block text-xs text-amber-800 dark:text-amber-200">Selbst geändert, unbestätigt</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <select
                    value={u.role}
                    disabled={pendingId === u.id}
                    onChange={(e) => void setRole(u.id, e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {roleSelectLabel(r)}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2">
                  {u.volunteer ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-900 dark:text-slate-100">
                        {u.volunteer.fullName}
                        {u.volunteer.email !== u.email && (
                          <span className="block text-xs text-slate-500 dark:text-slate-400">{u.volunteer.email}</span>
                        )}
                      </span>
                      <button
                        type="button"
                        disabled={pendingId === u.id}
                        onClick={() => void setVolunteer(u, null)}
                        className="text-xs font-medium text-red-700 hover:underline disabled:opacity-50 dark:text-red-400"
                      >
                        Lösen
                      </button>
                    </div>
                  ) : linkingId === u.id ? (
                    <div className="flex items-center gap-2">
                      <select
                        autoFocus
                        aria-label={`Helfer-Eintrag für ${u.name}`}
                        defaultValue=""
                        disabled={pendingId === u.id}
                        onChange={(e) => void setVolunteer(u, e.target.value)}
                        className="max-w-[16rem] border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="" disabled>
                          Helfer auswählen…
                        </option>
                        {unlinkedVolunteers.map((v) => (
                          <option key={v.id} value={v.id}>
                            {listName(v)} ({v.email})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setLinkingId(null)}
                        className="text-xs font-medium text-slate-600 hover:underline dark:text-slate-300"
                      >
                        Abbrechen
                      </button>
                    </div>
                  ) : unlinkedVolunteers.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setLinkingId(u.id)}
                      className="text-xs font-medium text-brand-blue hover:underline dark:text-sky-400"
                    >
                      Verknüpfen…
                    </button>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">–</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {u.id === currentUserId ? (
                    <Link href="/konto" className="text-xs font-medium text-brand-blue hover:underline dark:text-sky-400">
                      Mein Konto
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setResetUser(u)}
                      aria-label={`Passwort von ${u.name} zurücksetzen`}
                      className="text-xs font-medium text-brand-blue hover:underline dark:text-sky-400"
                    >
                      Zurücksetzen…
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {renameUser && (
        <RenameUserModal
          user={renameUser}
          onClose={() => setRenameUser(null)}
          onSaved={() => {
            setRenameUser(null);
            setMsg("Name gespeichert.");
            void load();
          }}
        />
      )}
      {resetUser && <PasswordResetModal user={resetUser} onClose={() => setResetUser(null)} />}
    </div>
  );
}
