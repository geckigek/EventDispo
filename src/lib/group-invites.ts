import { CompetingInviteStatus, type Prisma } from "@prisma/client";

/**
 * Noch offene Anfragen, bei denen mehrere Personen um denselben Platz gefragt sind.
 * Anfragen an eine einzelne Person haben dagegen einen batchToken.
 */
export function openGroupInvites() {
  return {
    status: CompetingInviteStatus.PENDING,
    batchToken: null,
    OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
  } satisfies Prisma.SlotCompetingInviteWhereInput;
}
