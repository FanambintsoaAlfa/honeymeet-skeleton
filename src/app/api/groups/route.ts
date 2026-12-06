import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { NextResponse } from "next/server"
import { z } from "zod"

export const runtime = "nodejs"

const createGroupSchema = z.object({
  name: z.string().trim().min(2, "Le nom du groupe est requis.").max(60),
  description: z.string().trim().max(500).optional(),
  interest: z.string().trim().min(2, "Choisissez un centre d’intérêt.").max(40),
})

export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })

  const interest = new URL(req.url).searchParams.get("interest")?.trim().toLowerCase() || null
  const profile = await prisma.profile.findUnique({
    where: { userId: session.user.id },
    select: { interests: true },
  })

  const groups = await prisma.interestGroup.findMany({
    where: {
      isActive: true,
      ...(interest
        ? { interest: { equals: interest, mode: "insensitive" } }
        : {
            interest: profile?.interests.length
              ? { in: profile.interests }
              : undefined,
          }),
    },
    include: {
      members: {
        select: { userId: true },
      },
      _count: { select: { members: true } },
    },
    orderBy: { createdAt: "desc" },
  })

  return NextResponse.json({
    groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      interest: group.interest,
      memberCount: group._count.members,
      isMember: group.members.some((member) => member.userId === session.user.id),
      isCreator: group.creatorId === session.user.id,
    })),
  })
}

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })

  let payload: unknown
  try {
    payload = await req.json()
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 })
  }

  const parsed = createGroupSchema.safeParse(payload)
  if (!parsed.success) {
    return NextResponse.json({
      error: parsed.error.issues[0]?.message || "Informations du groupe invalides.",
    }, { status: 400 })
  }

  const normalizedInterest = parsed.data.interest.trim().toLowerCase()
  const normalizedName = parsed.data.name.trim()
  const existing = await prisma.interestGroup.findFirst({
    where: {
      name: { equals: normalizedName, mode: "insensitive" },
      interest: { equals: normalizedInterest, mode: "insensitive" },
    },
  })
  if (existing) {
    return NextResponse.json({ error: "Un groupe portant ce nom existe déjà pour cet intérêt." }, { status: 409 })
  }

  const group = await prisma.interestGroup.create({
    data: {
      name: normalizedName,
      description: parsed.data.description?.trim() || null,
      interest: normalizedInterest,
      creatorId: session.user.id,
      members: {
        create: { userId: session.user.id, role: "CREATOR" },
      },
    },
  })
  return NextResponse.json({ groupId: group.id }, { status: 201 })
}
