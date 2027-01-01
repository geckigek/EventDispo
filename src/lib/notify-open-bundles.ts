import { OfferBundleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { appBaseUrl } from "@/lib/app-url";
import { emailButton, escapeHtml, layoutEmail } from "@/lib/email-layout";
import { sendMail } from "@/lib/mail";

/** Erinnert an noch offene Schichtwahl-Bündel (z. B. nach vergebenem Konkurrenz-Platz). */
export async function notifyOpenOfferBundles(volunteerId: string): Promise<void> {
  const bundles = await prisma.offerBundle.findMany({
    where: {
      volunteerId,
      status: OfferBundleStatus.OPEN,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    include: { event: true },
  });
  if (bundles.length === 0) return;

  const vol = await prisma.volunteer.findUnique({ where: { id: volunteerId } });
  if (!vol) return;

  const items = bundles
    .map(
      (b) =>
        `<p style="margin:24px 0 -16px;font-weight:600;">${escapeHtml(b.event.name)}</p>${emailButton("Schicht auswählen", `${appBaseUrl()}/a/vorschlag/${b.token}`)}`,
    )
    .join("");

  const inner = `
    <p>Hallo ${escapeHtml(vol.fullName)},</p>
    <p>ein anderer Schichtplatz ist inzwischen vergeben. Hier kannst du deine <strong>noch offenen Schichten</strong> auswählen:</p>
    ${items}
  `;

  await sendMail({
    to: vol.email,
    subject: "Weitere Schichtoptionen – EventDispo",
    html: layoutEmail(inner, "Weitere Schichtoptionen"),
  });
}
