import { auth } from "@/lib/auth"
import { normalizePhoneNumber } from "@/lib/phone"
import { getUniqueContactField } from "@/lib/prisma-errors"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { NextResponse } from "next/server"
import { z } from "zod"

const contactSchema = z.object({
  email: z.string().trim().email("Adresse e-mail invalide.").max(120).transform((value) => value.toLowerCase()),
  phone: z.string().trim().min(7).max(25),
  password: z.string().min(1, "Mot de passe requis.").max(100),
})

const deletionSchema = z.object({
  password: z.string().min(1, "Mot de passe requis."),
  confirmation: z.literal("SUPPRIMER"),
})

export async function PUT(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = await req.json()
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 })
  }

  const parsed = contactSchema.safeParse(payload)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0]
    return NextResponse.json({
      error: parsed.error.issues[0]?.message || "Coordonnées invalides.",
      field: field === "email" || field === "phone" ? field : undefined,
    }, { status: 400 })
  }

  const phone = normalizePhoneNumber(parsed.data.phone)
  if (!phone) {
    return NextResponse.json({ error: "Numéro de téléphone invalide.", field: "phone" }, { status: 400 })
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        email: true,
        phone: true,
        password: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
      },
    })
    if (!user) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 })
    if (!await bcrypt.compare(parsed.data.password, user.password)) {
      return NextResponse.json({ error: "Mot de passe incorrect." }, { status: 403 })
    }

    const email = parsed.data.email
    const existing = await prisma.user.findFirst({
      where: {
        id: { not: session.user.id },
        OR: [{ email }, { phone }],
      },
      select: { email: true, phone: true },
    })
    if (existing) {
      const field = existing.email === email ? "email" : "phone"
      return NextResponse.json({
        error: field === "email"
          ? "Cette adresse e-mail est déjà utilisée."
          : "Ce numéro de téléphone est déjà utilisé.",
        field,
      }, { status: 409 })
    }

    const emailChanged = email !== user.email
    const phoneChanged = phone !== user.phone
    const updated = await prisma.$transaction(async (transaction) => {
      const result = await transaction.user.update({
        where: { id: session.user.id },
        data: {
          email,
          phone,
          emailVerifiedAt: emailChanged ? null : user.emailVerifiedAt,
          phoneVerifiedAt: phoneChanged ? null : user.phoneVerifiedAt,
        },
        select: { email: true, phone: true, emailVerifiedAt: true, phoneVerifiedAt: true },
      })

      if (emailChanged) {
        await transaction.contactVerificationCode.deleteMany({
          where: { userId: session.user.id, channel: "EMAIL" },
        })
      }
      if (phoneChanged) {
        await transaction.contactVerificationCode.deleteMany({
          where: { userId: session.user.id, channel: "PHONE" },
        })
      }
      return result
    })

    return NextResponse.json({
      email: updated.email,
      phone: updated.phone,
      emailVerified: updated.emailVerifiedAt !== null,
      phoneVerified: updated.phoneVerifiedAt !== null,
    })
  } catch (error) {
    const field = getUniqueContactField(error)
    if (field) {
      return NextResponse.json({
        error: field === "email"
          ? "Cette adresse e-mail est déjà utilisée."
          : "Ce numéro de téléphone est déjà utilisé.",
        field,
      }, { status: 409 })
    }
    console.error("Erreur de mise à jour des coordonnées :", error instanceof Error ? error.message : "inconnue")
    return NextResponse.json({ error: "Impossible de mettre à jour les coordonnées." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = await req.json()
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 })
  }

  const parsed = deletionSchema.safeParse(payload)
  if (!parsed.success) {
    return NextResponse.json({ error: "Confirmation ou mot de passe invalide." }, { status: 400 })
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { password: true },
    })
    if (!user) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 })
    if (!await bcrypt.compare(parsed.data.password, user.password)) {
      return NextResponse.json({ error: "Mot de passe incorrect." }, { status: 403 })
    }

    await prisma.user.delete({ where: { id: session.user.id } })
    return NextResponse.json({ deleted: true })
  } catch (error) {
    console.error("Erreur de suppression du compte :", error instanceof Error ? error.message : "inconnue")
    return NextResponse.json({ error: "Impossible de supprimer le compte." }, { status: 500 })
  }
}
