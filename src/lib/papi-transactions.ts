import { prisma } from "@/lib/prisma"
import { activatePremiumSubscription } from "@/lib/subscriptions"

export type PapiPaymentStatus = "SUCCESS" | "PENDING" | "FAILED"

export async function applyPapiPaymentStatus(
  transactionId: string,
  userId: string,
  paymentStatus: PapiPaymentStatus,
  papiPaymentId: string | null
): Promise<void> {
  if (paymentStatus === "PENDING") return

  await prisma.$transaction(async (database) => {
    const updated = await database.transaction.updateMany({
      where: { id: transactionId, status: "PENDING" },
      data: {
        status: paymentStatus,
        papiPaymentId,
      },
    })
    if (updated.count !== 1 || paymentStatus !== "SUCCESS") return
    await activatePremiumSubscription(database, userId, "PAPI")
  })
}
