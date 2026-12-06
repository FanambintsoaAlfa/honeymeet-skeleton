import { prisma } from "@/lib/prisma"
import { PREMIUM_EMOJIS } from "@/lib/premium-constants"

export { PREMIUM_EMOJIS } from "@/lib/premium-constants"

// Prix de l'abonnement Premium mensuel (Ariary). Défini côté serveur :
// le client ne doit jamais pouvoir choisir le montant.
export const PREMIUM_PRICE_MGA = 15000

export const MOBILE_MONEY_METHODS = ["MVOLA", "ORANGE_MONEY", "AIRTEL_MONEY"] as const
export type MobileMoneyMethod = (typeof MOBILE_MONEY_METHODS)[number]

export async function hasPremiumAccess(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      isPremium: true,
      _count: { select: { subscriptions: true } },
      subscriptions: {
        where: { status: "ACTIVE", expiresAt: { gt: new Date() } },
        select: { id: true },
        take: 1,
      },
    },
  })

  if (!user) return false
  if (user.subscriptions.length > 0) return true
  return user.isPremium && user._count.subscriptions === 0
}

export function containsPremiumEmoji(value: string): boolean {
  return PREMIUM_EMOJIS.some((emoji) => value.includes(emoji))
}
