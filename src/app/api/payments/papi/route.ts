import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { hasPremiumAccess, PREMIUM_PRICE_MGA } from "@/lib/premium"
import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { z } from "zod"

export const runtime = "nodejs"

const paymentLinkSchema = z.object({
  data: z.object({
    paymentLink: z.string().url(),
    paymentReference: z.string(),
    notificationToken: z.string().min(1),
    amount: z.number(),
    currency: z.string(),
  }),
})

export async function POST() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 })
  }

  const apiKey = process.env.PAPI_API_KEY?.trim()
  const webhookSecret = process.env.PAPI_WEBHOOK_SECRET?.trim()
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (!apiKey || !webhookSecret || !appUrl) {
    return NextResponse.json({ error: "Le paiement PAPI n’est pas encore configuré." }, { status: 503 })
  }

  let origin: URL
  try {
    origin = new URL(appUrl)
    if (origin.protocol !== "https:" && process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "L’URL de paiement doit utiliser HTTPS." }, { status: 503 })
    }
  } catch {
    return NextResponse.json({ error: "L’URL publique de l’application est invalide." }, { status: 503 })
  }

  const userExists = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  })
  if (!userExists) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 })
  if (await hasPremiumAccess(session.user.id)) {
    return NextResponse.json({ error: "Votre compte bénéficie déjà de Premium." }, { status: 409 })
  }

  const reference = `hm_${randomUUID()}`
  const transaction = await prisma.transaction.create({
    data: {
      userId: session.user.id,
      amount: PREMIUM_PRICE_MGA,
      currency: "MGA",
      paymentMethod: "PAPI",
      status: "PENDING",
      papiReference: reference,
    },
    select: { id: true },
  })

  let response: Response
  try {
    response = await fetch("https://app.papi.mg/engine/api/payment-links", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Token: apiKey,
      },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        amount: PREMIUM_PRICE_MGA,
        reference,
        clientName: "Membre HoneyMeet",
        description: "Abonnement Premium HoneyMeet - 30 jours",
        successUrl: new URL("/subscription?paiement=retour", origin).toString(),
        failureUrl: new URL("/subscription?paiement=echec", origin).toString(),
        notificationUrl: new URL("/api/webhooks/papi", origin).toString(),
        validDuration: 24,
        currency: "MGA",
      }),
    })
  } catch {
    console.error("PAPI : délai ou erreur réseau lors de la création du lien.")
    return NextResponse.json(
      { error: "PAPI n’a pas répondu. Vérifiez le statut du paiement avant de réessayer." },
      { status: 502 }
    )
  }

  if (!response.ok) {
    await prisma.transaction.update({
      where: { id: transaction.id },
      data: { status: "FAILED" },
    })
    console.error("PAPI : création du lien refusée avec le statut", response.status)
    return NextResponse.json({ error: "PAPI n’a pas pu créer le lien de paiement." }, { status: 502 })
  }

  const payload: unknown = await response.json().catch(() => null)
  const parsed = paymentLinkSchema.safeParse(payload)
  const paymentUrl = parsed.success ? new URL(parsed.data.data.paymentLink) : null
  if (
    !parsed.success ||
    parsed.data.data.paymentReference !== reference ||
    parsed.data.data.amount !== PREMIUM_PRICE_MGA ||
    parsed.data.data.currency !== "MGA" ||
    !paymentUrl ||
    paymentUrl.protocol !== "https:" ||
    paymentUrl.hostname !== "payment-form.papi.mg"
  ) {
    await prisma.transaction.update({
      where: { id: transaction.id },
      data: { status: "FAILED" },
    })
    console.error("PAPI : réponse de création du lien invalide.")
    return NextResponse.json({ error: "PAPI a retourné une réponse de paiement invalide." }, { status: 502 })
  }

  await prisma.transaction.update({
    where: { id: transaction.id },
    data: { papiNotificationToken: parsed.data.data.notificationToken },
  })

  return NextResponse.json({ url: paymentUrl.toString() }, { status: 201 })
}
