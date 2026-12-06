import { auth } from "@/lib/auth"
import { hasPremiumAccess, PREMIUM_EMOJIS } from "@/lib/premium"
import { prisma } from "@/lib/prisma"
import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { z } from "zod"

const standardEmojis = new Set(["❤️", "😂", "😍", "🔥", "👏"])
const premiumEmojis = new Set<string>(PREMIUM_EMOJIS)
const allowedEmojis = new Set([...standardEmojis, ...premiumEmojis])
const reactionSchema = z.object({
  profileId: z.string().min(1).max(100),
  emoji: z.string().min(1).max(16),
})

async function canReactToProfile(profileId: string, userId: string): Promise<boolean> {
  const profile = await prisma.profile.findUnique({
    where: { id: profileId },
    select: { userId: true },
  })
  if (!profile || profile.userId === userId) return false

  const match = await prisma.match.findFirst({
    where: {
      OR: [
        { user1Id: userId, user2Id: profile.userId },
        { user1Id: profile.userId, user2Id: userId },
      ],
    },
    select: { id: true },
  })
  return match !== null
}

export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const profileId = new URL(req.url).searchParams.get("profileId") || ""
  if (!profileId || !await canReactToProfile(profileId, session.user.id)) {
    return NextResponse.json({ error: "Profil ou match introuvable." }, { status: 404 })
  }

  try {
    const [groups, ownReactions] = await Promise.all([
      prisma.profileReaction.groupBy({
        by: ["emoji"],
        where: { profileId },
        _count: { _all: true },
      }),
      prisma.profileReaction.findMany({
        where: { profileId, userId: session.user.id },
        select: { emoji: true },
      }),
    ])
    const ownEmojiSet = new Set(ownReactions.map((reaction) => reaction.emoji))

    return NextResponse.json({
      reactions: groups.map((group) => ({
        emoji: group.emoji,
        count: group._count._all,
        active: ownEmojiSet.has(group.emoji),
      })),
    })
  } catch (error) {
    console.error("Erreur de lecture des réactions de profil :", error instanceof Error ? error.message : "inconnue")
    return NextResponse.json({ error: "Impossible de charger les réactions." }, { status: 500 })
  }
}

export async function POST(req: Request) {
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
  const parsed = reactionSchema.safeParse(payload)
  if (!parsed.success || !allowedEmojis.has(parsed.data.emoji)) {
    return NextResponse.json({ error: "Réaction invalide." }, { status: 400 })
  }

  const { profileId, emoji } = parsed.data
  if (!await canReactToProfile(profileId, session.user.id)) {
    return NextResponse.json({ error: "Profil ou match introuvable." }, { status: 404 })
  }
  if (premiumEmojis.has(emoji) && !await hasPremiumAccess(session.user.id)) {
    return NextResponse.json(
      { error: "Les réactions exclusives sont réservées aux membres Premium." },
      { status: 403 }
    )
  }

  try {
    const removed = await prisma.profileReaction.deleteMany({
      where: { profileId, userId: session.user.id, emoji },
    })
    if (removed.count > 0) return NextResponse.json({ active: false })

    try {
      await prisma.profileReaction.create({
        data: { profileId, userId: session.user.id, emoji },
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return NextResponse.json({ active: true })
      }
      throw error
    }

    return NextResponse.json({ active: true })
  } catch (error) {
    console.error("Erreur de réaction au profil :", error instanceof Error ? error.message : "inconnue")
    return NextResponse.json({ error: "Impossible d’enregistrer la réaction." }, { status: 500 })
  }
}
