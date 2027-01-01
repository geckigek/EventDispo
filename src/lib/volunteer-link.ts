import type { Prisma } from "@prisma/client";

type Db = Prisma.TransactionClient;

/**
 * Verknüpft Konto und Helfer-Eintrag. Eine fehlende Telefonnummer wird vom Gegenstück übernommen,
 * vorhandene Angaben bleiben unverändert. Gibt false zurück, wenn eine Seite fehlt oder schon verknüpft ist.
 */
export async function linkUserToVolunteer(db: Db, userId: string, volunteerId: string): Promise<boolean> {
  const [user, volunteer] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, include: { volunteer: { select: { id: true } } } }),
    db.volunteer.findUnique({ where: { id: volunteerId } }),
  ]);
  if (!user || !volunteer || user.volunteer || volunteer.userId) return false;

  const { count } = await db.volunteer.updateMany({
    where: { id: volunteer.id, userId: null },
    data: { userId: user.id, phone: volunteer.phone ?? user.phone },
  });
  if (count === 0) return false;
  if (!user.phone && volunteer.phone) {
    await db.user.update({ where: { id: user.id }, data: { phone: volunteer.phone } });
  }
  return true;
}

/**
 * Automatische Verknüpfung bei gleicher E-Mail. Nur aufrufen, wenn Planung oder Admin die Adresse
 * eingetragen haben. Konten mit selbst geänderter (unbestätigter) E-Mail sind ausgenommen, sonst
 * könnte jemand durch Eintragen einer fremden Adresse deren Schichten übernehmen.
 */
export async function autoLinkByEmail(db: Db, email: string): Promise<boolean> {
  const [user, volunteer] = await Promise.all([
    db.user.findUnique({ where: { email }, select: { id: true, emailSelfChangedAt: true } }),
    db.volunteer.findUnique({ where: { email }, select: { id: true } }),
  ]);
  if (!user || !volunteer || user.emailSelfChangedAt) return false;
  return linkUserToVolunteer(db, user.id, volunteer.id);
}
