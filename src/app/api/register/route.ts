import { prisma } from "@/lib/prisma"
import { normalizePhoneNumber } from "@/lib/phone"
import { getUniqueContactField } from "@/lib/prisma-errors"
import { isPhoneOtpEnabled, sendContactVerificationCode } from "@/lib/verification"
import bcrypt from "bcryptjs"
import { NextResponse } from "next/server"
import { z } from "zod"

const registerSchema = z.object({
  email: z.string().trim().email("Adresse e-mail invalide").max(120).transform((value) => value.toLowerCase()),
  phone: z.string().trim().min(7).max(25),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères").max(100),
  userType: z.enum(["LOCAL", "INTERNATIONAL"]).default("LOCAL"),
  firstName: z.string().trim().min(1, "Le prénom est requis").max(50),
  gender: z.enum(["Homme", "Femme", "Autre"]),
})

export async function POST(req: Request) {
  try {
    let payload: unknown
    try {
      payload = await req.json()
    } catch {
      return NextResponse.json({ error: "Requête invalide." }, { status: 400 })
    }

    const parsed = registerSchema.safeParse(payload)
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0]
      return NextResponse.json({
        error: parsed.error.issues[0]?.message || "Données invalides.",
        field: field === "email" || field === "phone" ? field : undefined,
      }, { status: 400 })
    }

    const phone = normalizePhoneNumber(parsed.data.phone)
    if (!phone) {
      return NextResponse.json({ error: "Numéro de téléphone invalide.", field: "phone" }, { status: 400 })
    }

    const { email, password, userType, firstName, gender } = parsed.data
    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { phone }] },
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

    const hashedPassword = await bcrypt.hash(password, 12)
    const user = await prisma.user.create({
      data: {
        email,
        phone,
        password: hashedPassword,
        userType,
        profile: {
          create: {
            firstName,
            gender,
            country: userType === "LOCAL" ? "Madagascar" : null,
          },
        },
      },
    })

    const phoneOtpEnabled = isPhoneOtpEnabled()
    const [emailSent, phoneSent] = await Promise.all([
      sendContactVerificationCode(user.id, "EMAIL", email)
        .then(() => true)
        .catch((error: unknown) => {
          console.error("Échec d’envoi du code e-mail :", error instanceof Error ? error.message : "inconnue")
          return false
        }),
      phoneOtpEnabled
        ? sendContactVerificationCode(user.id, "PHONE", phone)
            .then(() => true)
            .catch((error: unknown) => {
              console.error("Échec d’envoi du code SMS :", error instanceof Error ? error.message : "inconnue")
              return false
            })
        : Promise.resolve(false),
    ])

    return NextResponse.json({
      success: true,
      userId: user.id,
      email: user.email,
      identifier: user.email,
      username: firstName,
      verification: { emailSent, phoneSent },
    }, { status: 201 })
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

    console.error(
      "Erreur inscription :",
      error instanceof Error ? error.message : "Erreur inconnue"
    )
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error.code === "P1001" || error.code === "P2024")
    ) {
      return NextResponse.json(
        { error: "La base de données est temporairement indisponible. Réessayez dans quelques instants." },
        { status: 503 }
      )
    }

    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}
