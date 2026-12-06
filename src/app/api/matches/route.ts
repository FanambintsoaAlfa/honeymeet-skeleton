import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getProfilePhoto } from "@/lib/avatar"
import { NextResponse } from "next/server"

// Liste des conversations (un match = une conversation) avec le dernier message
export async function GET(req: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
    }
    const userId = session.user.id

    const searchParams = new URL(req.url).searchParams
    if (searchParams.get("view") === "mine") {
      const requestedPage = Number(searchParams.get("page") || 1)
      const page = Number.isInteger(requestedPage) && requestedPage > 0
        ? Math.min(requestedPage, 1_000_000)
        : 1
      const pageSize = 10
      const where = { OR: [{ user1Id: userId }, { user2Id: userId }] }
      const unseenWhere = {
        OR: [
          { user1Id: userId, user1SeenAt: null },
          { user2Id: userId, user2SeenAt: null },
        ],
      }

      const [pagedMatches, totalCount, newMatchesCount] = await Promise.all([
        prisma.match.findMany({
          where,
          include: {
            user1: {
              select: {
                id: true,
                profile: {
                  select: { id: true, firstName: true, lastName: true, mainPhoto: true, gender: true },
                },
                privacy: { select: { showPhotos: true } },
              },
            },
            user2: {
              select: {
                id: true,
                profile: {
                  select: { id: true, firstName: true, lastName: true, mainPhoto: true, gender: true },
                },
                privacy: { select: { showPhotos: true } },
              },
            },
          },
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.match.count({ where }),
        prisma.match.count({ where: unseenWhere }),
      ])

      const mine = pagedMatches.map((match) => {
        const other = match.user1Id === userId ? match.user2 : match.user1
        const profile = other.profile
        const photosAllowed = other.privacy?.showPhotos !== false

        return {
          id: match.id,
          profileId: profile?.id ?? null,
          firstName: profile?.firstName ?? null,
          lastName: profile?.lastName ?? null,
          photoUrl: profile && photosAllowed ? getProfilePhoto(profile) : null,
          matchedAt: match.createdAt.toISOString(),
          profileUrl: profile ? `/profile/${profile.id}` : null,
        }
      })

      return NextResponse.json({
        matches: mine,
        page,
        nextPage: page * pageSize < totalCount ? page + 1 : null,
        totalCount,
        newMatchesCount,
      })
    }

    const matches = await prisma.match.findMany({
      where: { OR: [{ user1Id: userId }, { user2Id: userId }] },
      include: {
        user1: {
          select: {
            id: true,
            profile: true,
            privacy: { select: { showPhotos: true } },
          },
        },
        user2: {
          select: {
            id: true,
            profile: true,
            privacy: { select: { showPhotos: true } },
          },
        },
        messages: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { createdAt: "desc" },
    })

    const conversations = matches
      .map((match) => {
        const other = match.user1Id === userId ? match.user2 : match.user1
        const last = match.messages[0] ?? null

        return {
          id: match.id,
          user: {
            id: other.id,
            profile: {
              firstName: other.profile?.firstName ?? null,
              // Avatar par défaut selon le genre si pas de vraie photo
              mainPhoto: other.privacy?.showPhotos === false
                ? getProfilePhoto(null)
                : getProfilePhoto(other.profile),
            },
          },
          lastMessage: last
            ? { content: last.content, createdAt: last.createdAt.toISOString() }
            : null,
          sortDate: (last?.createdAt ?? match.createdAt).getTime(),
        }
      })
      .sort((a, b) => b.sortDate - a.sortDate)
      .map((conversation) => ({
        id: conversation.id,
        user: conversation.user,
        lastMessage: conversation.lastMessage,
      }))

    return NextResponse.json({ conversations })
  } catch (error) {
    console.error("Erreur GET matches :", error instanceof Error ? error.message : "inconnue")
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

export async function POST() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const userId = session.user.id
  const seenAt = new Date()
  try {
    const [seenAsUser1, seenAsUser2] = await prisma.$transaction([
      prisma.match.updateMany({
        where: { user1Id: userId, user1SeenAt: null },
        data: { user1SeenAt: seenAt },
      }),
      prisma.match.updateMany({
        where: { user2Id: userId, user2SeenAt: null },
        data: { user2SeenAt: seenAt },
      }),
    ])
    return NextResponse.json({ updatedCount: seenAsUser1.count + seenAsUser2.count })
  } catch (error) {
    console.error("Erreur mise à jour des matchs vus :", error instanceof Error ? error.message : "inconnue")
    return NextResponse.json({ error: "Impossible de mettre à jour les matchs." }, { status: 500 })
  }
}
