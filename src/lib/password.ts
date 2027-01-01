import bcrypt from "bcryptjs";

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

/** Hash eines verworfenen Zufallswerts, gleicher Aufwand wie bei echten Konten. */
const DUMMY_HASH = bcrypt.hashSync(crypto.randomUUID(), 12);

/** Ohne Konto trotzdem rechnen, sonst verrät die Antwortzeit, welche E-Mail-Adressen registriert sind. */
export async function verifyAgainstDummy(plain: string): Promise<false> {
  await bcrypt.compare(plain, DUMMY_HASH);
  return false;
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
