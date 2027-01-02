"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { inputClass as structureInput, linkButton } from "@/components/structure/styles";
import { AGE_LABELS } from "@/lib/age";
import { listName } from "@/lib/person-name";
import { DeleteVolunteersDialog } from "./DeleteVolunteersDialog";
import { VolunteerProfileDialog } from "./VolunteerProfileDialog";
import { YamlTransfer } from "./YamlTransfer";

type Vol = { id: string; firstName: string; lastName: string; fullName: string; email: string; phone: string | null; age: number | null };

const inputClass =
  "mt-1 w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-sky-500 dark:focus:ring-sky-500";

export default function VolunteersPage() {
  const router = useRouter();
  const [list, setList] = useState<Vol[] | null>(null);
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [canImport, setCanImport] = useState(false);
  const [canManage, setCanManage] = useState(false);

  const [addFirstName, setAddFirstName] = useState("");
  const [addLastName, setAddLastName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addPhone, setAddPhone] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [addErr, setAddErr] = useState<string | null>(null);

  const [editing, setEditing] = useState<Vol | null>(null);
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [editErr, setEditErr] = useState<string | null>(null);

  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [deleting, setDeleting] = useState<Vol[] | null>(null);
  const [profileOf, setProfileOf] = useState<Vol | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/volunteers", { credentials: "include" });
    if (r.status === 401) {
      router.push("/login");
      return;
    }
    if (r.status === 403) {
      setErr("Keine Berechtigung für den Helfer-Pool.");
      setList([]);
      return;
    }
    if (!r.ok) {
      setErr("Konnte Helfer nicht laden.");
      return;
    }
    const data = await r.json();
    setList(data.volunteers);
    setTotal(data.total);
    setErr(null);

    const meR = await fetch("/api/auth/me", { credentials: "include" });
    const me = await meR.json().catch(() => ({}));
    const perms: string[] = Array.isArray(me?.user?.permissions) ? me.user.permissions : [];
    setCanImport(perms.includes("VOLUNTEERS_POOL_IMPORT"));
    setCanManage(perms.includes("VOLUNTEERS_POOL_MANAGE"));
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  async function onFile(file: File | null) {
    if (!file) return;
    setMsg(null);
    const fd = new FormData();
    fd.set("file", file);
    const r = await fetch("/api/volunteers/import", { method: "POST", credentials: "include", body: fd });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      setMsg(data.error ?? "Import fehlgeschlagen.");
      return;
    }
    setMsg(data.message ?? "Import OK.");
    await load();
  }

  function openEdit(v: Vol) {
    setEditing(v);
    setEditFirstName(v.firstName);
    setEditLastName(v.lastName);
    setEditEmail(v.email);
    setEditPhone(v.phone ?? "");
    setEditErr(null);
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function setAgeForSelection(value: string) {
    setMsg(null);
    const r = await fetch("/api/volunteers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: selectedVols.map((v) => v.id), age: value === "unknown" ? null : Number(value) }),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    setMsg((r?.ok ? data?.message : data?.error) ?? "Speichern fehlgeschlagen.");
    if (r?.ok) setSelected(new Set());
    await load();
  }

  function closeEdit() {
    setEditing(null);
    setEditErr(null);
  }

  async function onAddPerson(e: React.FormEvent) {
    e.preventDefault();
    setAddErr(null);
    setMsg(null);
    setAddBusy(true);
    try {
      const r = await fetch("/api/volunteers", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: addFirstName,
          lastName: addLastName,
          email: addEmail.trim(),
          phone: addPhone.trim() || undefined,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setAddErr(data.error ?? "Speichern fehlgeschlagen.");
        return;
      }
      setAddFirstName("");
      setAddLastName("");
      setAddEmail("");
      setAddPhone("");
      setMsg(data.message ?? "Person angelegt.");
      await load();
    } finally {
      setAddBusy(false);
    }
  }

  async function onSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setEditErr(null);
    setEditBusy(true);
    try {
      const r = await fetch(`/api/volunteers/${editing.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: { firstName: editFirstName, lastName: editLastName },
          email: editEmail.trim(),
          phone: editPhone.trim() === "" ? null : editPhone.trim(),
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setEditErr(data.error ?? "Speichern fehlgeschlagen.");
        return;
      }
      closeEdit();
      setMsg(data.message ?? "Gespeichert.");
      await load();
    } finally {
      setEditBusy(false);
    }
  }

  const selectedVols = list?.filter((v) => selected.has(v.id)) ?? [];
  const allSelected = selectedVols.length > 0 && selectedVols.length === list?.length;

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Helfer-Pool</h1>
      <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">
        Alle hier importierten Personen stehen bei{" "}
        <strong className="text-slate-800 dark:text-slate-200">jeder Veranstaltung</strong> für Disposition, Vorschläge
        und Selbstanmeldung zur Verfügung.
      </p>

      {err && <p className="mt-4 text-red-600 dark:text-red-400">{err}</p>}

      {list && !err && (
        <>
          {msg && (
            <p className="mt-4 text-sm text-slate-800 dark:text-slate-100" role="status">
              {msg}
            </p>
          )}

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <section className="panel min-w-0">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Im Pool: {total} {total === 1 ? "Person" : "Personen"}
              </h2>
              {canManage && list.length > 0 && (
                <div className="mt-3 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  {selectedVols.length === 0 ? (
                    <p className="text-slate-600 dark:text-slate-400">
                      Zum gemeinsamen Bearbeiten Personen in der Liste anhaken.
                    </p>
                  ) : (
                    <>
                      <p role="status" className="font-medium text-slate-900 dark:text-slate-100">
                        {selectedVols.length} ausgewählt
                      </p>
                      <select
                        aria-label="Alter für Auswahl setzen"
                        className={`${structureInput} !w-44`}
                        value=""
                        onChange={(e) => void setAgeForSelection(e.target.value)}
                      >
                        <option value="">Alter setzen …</option>
                        {Object.entries(AGE_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                        <option value="unknown">Nicht bekannt</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setDeleting(selectedVols)}
                        className="inline-flex h-10 items-center gap-2 bg-red-700 px-4 font-semibold text-white hover:bg-red-800"
                      >
                        <Icon name="trash" />
                        Auswahl löschen
                      </button>
                      <button type="button" onClick={() => setSelected(new Set())} className={linkButton}>
                        Auswahl aufheben
                      </button>
                    </>
                  )}
                </div>
              )}
              <div className="mt-3 max-h-[60vh] overflow-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
                <table className="min-w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-900/95 dark:text-slate-300">
                    <tr>
                      {canManage && (
                        <th className="w-10 py-2 pl-3">
                          <input
                            type="checkbox"
                            aria-label="Alle auswählen"
                            className="block h-5 w-5"
                            checked={allSelected}
                            ref={(el) => {
                              if (el) el.indeterminate = selectedVols.length > 0 && !allSelected;
                            }}
                            onChange={() => setSelected(new Set(allSelected ? [] : list.map((v) => v.id)))}
                          />
                        </th>
                      )}
                      <th className="px-3 py-2">Name</th>
                      {canManage && <th className="w-px px-3 py-2">Aktion</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((v) => (
                      <tr key={v.id} className="border-t border-slate-100 dark:border-slate-600/80">
                        {canManage && (
                          <td className="w-10 py-2 pl-3">
                            <input
                              type="checkbox"
                              aria-label={`${v.fullName} auswählen`}
                              className="block h-5 w-5"
                              checked={selected.has(v.id)}
                              onChange={() => toggle(v.id)}
                            />
                          </td>
                        )}
                        <td className="px-3 py-2 text-slate-600 [overflow-wrap:anywhere] dark:text-slate-400">
                          <span className="block font-medium text-slate-900 dark:text-slate-100">{listName(v)}</span>
                          <span className="block">{v.email}</span>
                          {v.phone && <span className="block">{v.phone}</span>}
                          {v.age !== null && <span className="block">Alter: {AGE_LABELS[v.age]}</span>}
                        </td>
                        {canManage && (
                          <td className="px-3 py-1 sm:whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setProfileOf(v)}
                              aria-label={`Profil von ${v.fullName}`}
                              className="mr-4 text-sm font-medium text-brand-blue hover:underline dark:text-sky-400 dark:hover:text-sky-300"
                            >
                              Profil
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(v)}
                              className="text-sm font-medium text-brand-blue hover:underline dark:text-sky-400 dark:hover:text-sky-300"
                            >
                              Bearbeiten
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleting([v])}
                              aria-label={`${v.fullName} löschen`}
                              title="Löschen"
                              className="ml-1 inline-flex h-10 w-10 items-center justify-center align-middle text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            >
                              <Icon name="trash" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="space-y-6">
              {canManage && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Person hinzufügen</h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Einzelnen Helfer mit Vor- und Nachname, E-Mail und optionaler Telefonnummer in den globalen Pool eintragen.
                  </p>
                  <form className="mt-4 space-y-3" onSubmit={onAddPerson}>
                    <div>
                      <label htmlFor="add-first" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        Vorname
                      </label>
                      <input
                        id="add-first"
                        className={inputClass}
                        value={addFirstName}
                        onChange={(e) => setAddFirstName(e.target.value)}
                        maxLength={100}
                        autoComplete="off"
                      />
                    </div>
                    <div>
                      <label htmlFor="add-last" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        Nachname
                      </label>
                      <input
                        id="add-last"
                        className={inputClass}
                        value={addLastName}
                        onChange={(e) => setAddLastName(e.target.value)}
                        maxLength={100}
                        required
                        autoComplete="off"
                      />
                    </div>
                    <div>
                      <label htmlFor="add-email" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        E-Mail
                      </label>
                      <input
                        id="add-email"
                        type="email"
                        className={inputClass}
                        value={addEmail}
                        onChange={(e) => setAddEmail(e.target.value)}
                        required
                        autoComplete="email"
                      />
                    </div>
                    <div>
                      <label htmlFor="add-phone" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        Telefon <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
                      </label>
                      <input
                        id="add-phone"
                        type="tel"
                        className={inputClass}
                        value={addPhone}
                        onChange={(e) => setAddPhone(e.target.value)}
                        autoComplete="tel"
                      />
                    </div>
                    {addErr && <p className="text-sm text-red-600 dark:text-red-400">{addErr}</p>}
                    <button
                      type="submit"
                      disabled={addBusy}
                      className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-medium text-white hover:bg-[#0047d6] disabled:opacity-50"
                    >
                      {addBusy ? "Wird gespeichert…" : "Helfer anlegen"}
                    </button>
                  </form>
                </section>
              )}

              {canImport && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Helfer importieren (Excel)</h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Erwartete Spalten: Vorname, Nachname, E-Mail, Telefon. Eine gemeinsame Spalte „Name“ wird automatisch aufgeteilt.
                  </p>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="mt-3 block w-full max-w-md text-sm text-slate-800 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-800 hover:file:bg-slate-200 dark:text-slate-200 dark:file:bg-slate-700 dark:file:text-slate-100 dark:hover:file:bg-slate-600"
                    onChange={(e) => onFile(e.target.files?.[0] ?? null)}
                  />
                </section>
              )}
              <YamlTransfer
                total={total}
                selectedIds={selectedVols.map((v) => v.id)}
                canImport={canImport}
                onImported={(message) => {
                  setMsg(message);
                  void load();
                }}
              />
            </div>
          </div>

          {profileOf && (
            <VolunteerProfileDialog
              volunteer={profileOf}
              onClose={() => setProfileOf(null)}
              onSaved={(message) => {
                setProfileOf(null);
                setMsg(message);
                void load();
              }}
            />
          )}

          {deleting && (
            <DeleteVolunteersDialog
              volunteers={deleting}
              onClose={() => setDeleting(null)}
              onDeleted={(message) => {
                setDeleting(null);
                setMsg(message);
                void load();
              }}
            />
          )}

          {editing && (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-vol-title"
            >
              <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-600 dark:bg-slate-800">
                <h2 id="edit-vol-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Helfer bearbeiten
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Änderungen gelten im globalen Pool. Bei verknüpftem Benutzerkonto werden Name, E-Mail und Telefon dort
                  mitaktualisiert.
                </p>
                <form className="mt-4 space-y-3" onSubmit={onSaveEdit}>
                  <div>
                    <label htmlFor="edit-first" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Vorname
                    </label>
                    <input
                      id="edit-first"
                      className={inputClass}
                      value={editFirstName}
                      onChange={(e) => setEditFirstName(e.target.value)}
                      maxLength={100}
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-last" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Nachname
                    </label>
                    <input
                      id="edit-last"
                      className={inputClass}
                      value={editLastName}
                      onChange={(e) => setEditLastName(e.target.value)}
                      maxLength={100}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-email" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      E-Mail
                    </label>
                    <input
                      id="edit-email"
                      type="email"
                      className={inputClass}
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-phone" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Telefon <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
                    </label>
                    <input
                      id="edit-phone"
                      type="tel"
                      className={inputClass}
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                    />
                  </div>
                  {editErr && <p className="text-sm text-red-600 dark:text-red-400">{editErr}</p>}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="submit"
                      disabled={editBusy}
                      className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-medium text-white hover:bg-[#0047d6] disabled:opacity-50"
                    >
                      {editBusy ? "Wird gespeichert…" : "Speichern"}
                    </button>
                    <button
                      type="button"
                      onClick={closeEdit}
                      disabled={editBusy}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
                    >
                      Abbrechen
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
