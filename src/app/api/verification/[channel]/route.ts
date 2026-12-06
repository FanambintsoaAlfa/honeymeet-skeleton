import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import {
  isVerificationCodeValid,
  isPhoneOtpEnabled,
  sendContactVerificationCode,
  VerificationError,
  verificationLimits,
  type ContactChannel,
} from "@/lib/verification"
import { NextResponse } from "next/server"
import { z } from "zod"

const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send") }),
  z.object({ action: z.literal("confirm"), code: z.string().regex(/^\d{6}$/) }),
])

export async function POST(
  req: Request,
  { params }: { params: Promise<{ channel: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const { channel: rawChannel } = await params
  if (rawChannel !== "email" && rawChannel !== "phone") {
    return NextResponse.json({ error: "Canal de vérification invalide." }, { status: 404 })
  }
  const channel: ContactChannel = rawChannel === "email" ? "EMAIL" : "PHONE"

  let payload: unknown
  try {
    payload = await req.json()
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 })
  }
  const parsed = requestSchema.safeParse(payload)
  if (!parsed.success) {
    return NextResponse.json({ error: "Action ou code de vérification invalide." }, { status: 400 })
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        email: true,
        phone: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
      },
    })
    if (!user) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 })

    const destination = channel === "EMAIL" ? user.email : user.phone
    const alreadyVerified = channel === "EMAIL"
      ? user.emailVerifiedAt !== null
      : user.phoneVerifiedAt !== null
    if (!destination) {
      return NextResponse.json({ error: "Ajoutez d’abord cette coordonnée à votre compte." }, { status: 409 })
    }
    if (parsed.data.action === "send" && alreadyVerified) {
      return NextResponse.json({ error: "Cette coordonnée est déjà vérifiée." }, { status: 409 })
    }
    if (channel === "PHONE" && !isPhoneOtpEnabled()) {
      return NextResponse.json(
        { error: "La vérification par SMS est temporairement indisponible. Votre numéro reste non vérifié." },
        { status: 503 }
      )
    }

    if (parsed.data.action === "send") {
      await sendContactVerificationCode(session.user.id, channel, destination)
      return NextResponse.json({ sent: true, expiresInSeconds: 600 }, { status: 202 })
    }

    const challenge = await prisma.contactVerificationCode.findFirst({
      where: {
        userId: session.user.id,
        channel,
        destination,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    })
    if (!challenge) {
      return NextResponse.json({ error: "Code expiré ou introuvable. Demandez-en un nouveau." }, { status: 400 })
    }
    if (challenge.attempts >= verificationLimits.maxAttempts) {
      return NextResponse.json({ error: "Nombre maximal de tentatives atteint. Demandez un nouveau code." }, { status: 429 })
    }

    if (!isVerificationCodeValid(session.user.id, channel, parsed.data.code, challenge.codeHash)) {
      const attempts = await prisma.contactVerificationCode.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          attempts: { lt: verificationLimits.maxAttempts },
        },
        data: { attempts: { increment: 1 } },
      })
      const limitReached = challenge.attempts + 1 >= verificationLimits.maxAttempts || attempts.count === 0
      return NextResponse.json({
        error: limitReached
          ? "Nombre maximal de tentatives atteint. Demandez un nouveau code."
          : "Code incorrect.",
      }, { status: limitReached ? 429 : 400 })
    }

    const verifiedAt = new Date()
    const updated = await prisma.$transaction(async (transaction) => {
      const consumed = await transaction.contactVerificationCode.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          attempts: { lt: verificationLimits.maxAttempts },
        },
        data: { consumedAt: verifiedAt },
      })
      if (consumed.count !== 1) return false

      const userUpdate = await transaction.user.updateMany({
        where: channel === "EMAIL"
          ? { id: session.user.id, email: destination, emailVerifiedAt: null }
          : { id: session.user.id, phone: destination, phoneVerifiedAt: null },
        data: channel === "EMAIL"
          ? { emailVerifiedAt: verifiedAt }
          : { phoneVerifiedAt: verifiedAt },
      })
      return userUpdate.count === 1
    })
    if (!updated) {
      return NextResponse.json({ error: "La coordonnée a changé ou le code a déjà été utilisé." }, { status: 409 })
    }

    return NextResponse.json({ verified: true, channel })
  } catch (error) {
    if (error instanceof VerificationError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error("Erreur de vérification de coordonnée :", error instanceof Error ? error.message : "inconnue")
    return NextResponse.json({ error: "Erreur lors de la vérification." }, { status: 500 })
  }
}
