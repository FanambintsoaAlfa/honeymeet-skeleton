import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { NextResponse } from "next/server"

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const alreadyLiked = await prisma.like.findMany({
    where: { fromUserId: session.user.id },
    select: { toUserId: true },
  })
  const excludedIds = alreadyLiked.map((like) => like.toUserId)
  excludedIds.push(session.user.id)

  const discoveredProfiles = await prisma.profile.findMany({
    where: { userId: { notIn: excludedIds } },
    select: {
      id: true,
      firstName: true,
      bio: true,
      gender: true,
      city: true,
      country: true,
      mainPhoto: true,
      user: {
        select: {
          id: true,
          userType: true,
          isPremium: true,
          privacy: { select: { showPhotos: true, showLocation: true } },
          _count: { select: { subscriptions: true } },
          subscriptions: {
            where: { status: "ACTIVE", expiresAt: { gt: new Date() } },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
    take: 20,
  })

  const profiles = discoveredProfiles.map((profile) => ({
    ...profile,
    city: profile.user.privacy?.showLocation === false ? null : profile.city,
    country: profile.user.privacy?.showLocation === false ? null : profile.country,
    mainPhoto: profile.user.privacy?.showPhotos === false ? null : profile.mainPhoto,
    user: {
      id: profile.user.id,
      userType: profile.user.userType,
      isPremium: profile.user.subscriptions.length > 0 ||
        (profile.user.isPremium && profile.user._count.subscriptions === 0),
    },
  }))

  return NextResponse.json({ profiles })
}
