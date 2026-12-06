import type { Prisma } from "@prisma/client"

const PREMIUM_PERIOD_DAYS = 30

export async function activatePremiumSubscription(
  transaction: Prisma.TransactionClient,
  userId: string,
  provider: "PAPI" | "STRIPE"
): Promise<void> {
  const now = new Date()
  const currentSubscription = await transaction.premiumSubscription.findFirst({
    where: {
      userId,
      status: "ACTIVE",
      expiresAt: { gt: now },
    },
    orderBy: { expiresAt: "desc" },
    select: { expiresAt: true },
  })
  const startsAt = currentSubscription?.expiresAt ?? now
  const expiresAt = new Date(startsAt.getTime() + PREMIUM_PERIOD_DAYS * 24 * 60 * 60 * 1000)

  await transaction.premiumSubscription.create({
    data: {
      userId,
      provider,
      status: "ACTIVE",
      startsAt,
      expiresAt,
    },
  })
  await transaction.user.update({
    where: { id: userId },
    data: { isPremium: true },
  })
}
