/** Lädt Helfer als YAML-Datei herunter; ohne ids den ganzen Pool. Gibt eine Fehlermeldung zurück oder null. */
export async function downloadYaml(name: string, options: { ids?: string[]; profile: boolean }): Promise<string | null> {
  const r = await fetch("/api/volunteers/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options),
  }).catch(() => null);
  if (!r?.ok) {
    const data = await r?.json().catch(() => null);
    return data?.error ?? "Der Export ist fehlgeschlagen.";
  }
  const url = URL.createObjectURL(await r.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.replace(/[\\/:*?"<>|\s]+/g, "-")}.yaml`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return null;
}
