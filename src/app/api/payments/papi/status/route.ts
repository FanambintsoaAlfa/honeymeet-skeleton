import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { applyPapiPaymentStatus, type PapiPaymentStatus } from "@/lib/papi-transactions"
import { NextResponse } from "next/server"
import { z } from "zod"

export const runtime = "nodejs"

const paymentStatusSchema = z.object({
  data: z.object({
    paymentStatus: z.enum(["SUCCESS", "PENDING", "FAILED"]).nullable(),
    linkStatus: z.enum(["ACTIVE", "EXPIRED", "PAID", "DISABLED"]),
    currency: z.literal("MGA"),
    amount: z.number().int().positive(),
    merchantPaymentReference: z.string().min(1),
    papiPaymentReference: z.string().nullable(),
    notificationToken: z.string().min(1),
  }),
})

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 })
  }

  const transaction = await prisma.transaction.findFirst({
    where: { userId: session.user.id, paymentMethod: "PAPI", status: "PENDING" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      userId: true,
      amount: true,
      currency: true,
      papiReference: true,
      papiNotificationToken: true,
    },
  })
  if (!transaction) {
    const latest = await prisma.transaction.findFirst({
      where: { userId: session.user.id, paymentMethod: "PAPI" },
      orderBy: { createdAt: "desc" },
      select: { status: true },
    })
    if (!latest) return NextResponse.json({ error: "Aucun paiement PAPI trouvé." }, { status: 404 })
    return NextResponse.json({ paymentStatus: latest.status })
  }
  if (!transaction.papiReference || !transaction.papiNotificationToken) {
    return NextResponse.json({ error: "Référence de paiement incomplète." }, { status: 409 })
  }

  const apiKey = process.env.PAPI_API_KEY?.trim()
  if (!apiKey) {
    return NextResponse.json({ error: "La vérification du paiement PAPI n’est pas configurée." }, { status: 503 })
  }

  let response: Response
  try {
    response = await fetch(
      `https://app.papi.mg/engine/api/payment-links/${encodeURIComponent(transaction.papiReference)}`,
      {
        headers: { Token: apiKey },
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      }
    )
  } catch {
    return NextResponse.json({ error: "PAPI ne peut pas vérifier le paiement pour le moment." }, { status: 502 })
  }
  if (!response.ok) {
    console.error("PAPI : lecture du statut refusée avec le statut", response.status)
    return NextResponse.json({ error: "Impossible de relire le statut du paiement auprès de PAPI." }, { status: 502 })
  }

  const payload: unknown = await response.json().catch(() => null)
  const parsed = paymentStatusSchema.safeParse(payload)
  if (
    !parsed.success ||
    parsed.data.data.merchantPaymentReference !== transaction.papiReference ||
    parsed.data.data.notificationToken !== transaction.papiNotificationToken ||
    parsed.data.data.amount !== transaction.amount ||
    parsed.data.data.currency !== transaction.currency
  ) {
    return NextResponse.json({ error: "La réponse de statut de PAPI est invalide." }, { status: 502 })
  }

  const status: PapiPaymentStatus =
    parsed.data.data.paymentStatus ??
    (parsed.data.data.linkStatus === "EXPIRED" || parsed.data.data.linkStatus === "DISABLED"
      ? "FAILED"
      : "PENDING")
  await applyPapiPaymentStatus(
    transaction.id,
    transaction.userId,
    status,
    parsed.data.data.papiPaymentReference
  )

  const updated = await prisma.transaction.findUnique({
    where: { id: transaction.id },
    select: { status: true },
  })
  return NextResponse.json({ paymentStatus: updated?.status ?? status })
}
