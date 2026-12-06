import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getProfilePhoto } from "@/lib/avatar"
import { hasPremiumAccess } from "@/lib/premium"
import { notFound, redirect } from "next/navigation"
import ProfileReactions from "@/components/profile/ProfileReactions"

export default async function MatchedProfilePage({
  params,
}: {
  params: Promise<{ profileId: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")

  const { profileId } = await params
  const profile = await prisma.profile.findUnique({
    where: { id: profileId },
    include: { user: { select: { id: true, privacy: true } } },
  })
  if (!profile || profile.userId === session.user.id) notFound()

  const match = await prisma.match.findFirst({
    where: {
      OR: [
        { user1Id: session.user.id, user2Id: profile.userId },
        { user1Id: profile.userId, user2Id: session.user.id },
      ],
    },
    select: { id: true },
  })
  if (!match) notFound()

  const [viewerIsPremium, profileIsPremium] = await Promise.all([
    hasPremiumAccess(session.user.id),
    hasPremiumAccess(profile.user.id),
  ])
  const privacy = profile.user.privacy
  const showPhotos = privacy?.showPhotos !== false
  const showLocation = privacy?.showLocation !== false
  const showInterests = privacy?.showInterests !== false
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "Membre HoneyMeet"

  return (
    <article className="container mx-auto max-w-2xl px-4 py-8">
      <div className="rounded-2xl border bg-white/95 p-6 shadow-sm">
        {showPhotos && (
          <div className="mx-auto mb-5 h-32 w-32 overflow-hidden rounded-full bg-rose-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={getProfilePhoto(profile)} alt={`Photo de ${name}`} className="h-full w-full object-cover" />
          </div>
        )}
        <h1 className="text-center text-2xl font-bold">{name}</h1>
        {profileIsPremium && (
          <p className="mt-2 text-center">
            <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              Premium
            </span>
          </p>
        )}
        {profile.bio && (
          <section className="mt-6">
            <h2 className="font-semibold">À propos</h2>
            <p className="mt-2 whitespace-pre-wrap text-gray-700">{profile.bio}</p>
          </section>
        )}
        {showLocation && (profile.city || profile.country) && (
          <p className="mt-4 text-sm text-gray-600">
            {[profile.city, profile.country].filter(Boolean).join(", ")}
          </p>
        )}
        {showInterests && profile.interests.length > 0 && (
          <section className="mt-4">
            <h2 className="font-semibold">Centres d’intérêt</h2>
            <p className="mt-1 text-gray-700">{profile.interests.join(" · ")}</p>
          </section>
        )}
        <ProfileReactions profileId={profile.id} viewerIsPremium={viewerIsPremium} />
      </div>
    </article>
  )
}
