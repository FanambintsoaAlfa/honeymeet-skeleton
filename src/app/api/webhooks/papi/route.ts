import { prisma } from "@/lib/prisma"
import { applyPapiPaymentStatus } from "@/lib/papi-transactions"
import { createHmac, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { z } from "zod"

export const runtime = "nodejs"

const notificationSchema = z.object({
  paymentStatus: z.enum(["SUCCESS", "PENDING", "FAILED"]),
  currency: z.literal("MGA"),
  amount: z.number().int().positive(),
  merchantPaymentReference: z.string().min(1).max(200),
  paymentReference: z.string().min(1).max(200),
  notificationToken: z.string().min(1).max(200),
})

function isValidSignature(rawBody: Buffer, header: string | null, secret: string): boolean {
  if (!header) return false
  const fields = new Map(
    header.split(",").map((part) => {
      const separator = part.indexOf("=")
      return separator < 0
        ? ["", ""]
        : [part.slice(0, separator).trim(), part.slice(separator + 1).trim()]
    })
  )
  const timestamp = fields.get("t")
  const signature = fields.get("v1")
  if (!timestamp || !/^\d+$/.test(timestamp) || !signature || !/^[0-9a-f]{64}$/.test(signature)) {
    return false
  }
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300) return false

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest()
  return timingSafeEqual(expected, Buffer.from(signature, "hex"))
}

function matchesToken(expected: string, received: string): boolean {
  const expectedBuffer = Buffer.from(expected)
  const receivedBuffer = Buffer.from(received)
  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer)
}

export async function POST(req: Request) {
  const secret = process.env.PAPI_WEBHOOK_SECRET?.trim()
  if (!secret) return NextResponse.json({ error: "Webhook non configuré." }, { status: 503 })

  const contentLength = Number(req.headers.get("content-length") || 0)
  if (contentLength > 32768) {
    return NextResponse.json({ error: "Notification trop volumineuse." }, { status: 413 })
  }
  const rawBody = Buffer.from(await req.arrayBuffer())
  if (rawBody.length > 32768 || !isValidSignature(rawBody, req.headers.get("x-papi-signature"), secret)) {
    return NextResponse.json({ error: "Signature invalide." }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(rawBody.toString("utf8"))
  } catch {
    return NextResponse.json({ error: "Notification invalide." }, { status: 400 })
  }
  const parsed = notificationSchema.safeParse(payload)
  if (!parsed.success) {
    return NextResponse.json({ error: "Notification invalide." }, { status: 400 })
  }

  const notification = parsed.data
  const transaction = await prisma.transaction.findUnique({
    where: { papiReference: notification.merchantPaymentReference },
    select: {
      id: true,
      userId: true,
      amount: true,
      currency: true,
      status: true,
      papiNotificationToken: true,
    },
  })
  if (
    !transaction ||
    !transaction.papiNotificationToken ||
    !matchesToken(transaction.papiNotificationToken, notification.notificationToken) ||
    transaction.amount !== notification.amount ||
    transaction.currency !== notification.currency
  ) {
    return NextResponse.json({ error: "Référence ou données de paiement invalides." }, { status: 400 })
  }

  try {
    await applyPapiPaymentStatus(
      transaction.id,
      transaction.userId,
      notification.paymentStatus,
      notification.paymentReference
    )
    return NextResponse.json({ received: true })
  } catch (error) {
    console.error("Erreur webhook PAPI :", error instanceof Error ? error.message : "inconnue")
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}
