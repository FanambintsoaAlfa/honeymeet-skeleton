import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { redirect } from "next/navigation"
import Link from "next/link"
import { getProfilePhoto } from "@/lib/avatar"
import DownloadProfileButton from "@/components/profile/DownloadProfileButton"

export default async function MatchesPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")

  const matches = await prisma.match.findMany({
    where: {
      OR: [
        { user1Id: session.user.id },
        { user2Id: session.user.id },
      ],
    },
    include: {
      user1: {
        include: {
          profile: true,
          privacy: { select: { showPhotos: true, showLocation: true } },
        },
      },
      user2: {
        include: {
          profile: true,
          privacy: { select: { showPhotos: true, showLocation: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  })

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <h1 className="mb-6 inline-block rounded-lg bg-white/80 px-3 py-2 text-2xl font-bold backdrop-blur-sm">Mes Matchs</h1>

      {matches.length === 0 ? (
        <div className="rounded-xl bg-white/90 py-16 text-center text-gray-600">
          <p className="text-lg">Aucun match pour le moment</p>
          <p className="text-sm mt-2">Continue de liker des profils !</p>
        </div>
      ) : (
        <div className="space-y-3">
          {matches.map((match) => {
            const otherUser =
              match.user1Id === session.user.id ? match.user2 : match.user1
            const profile = otherUser.profile
            const showPhotos = otherUser.privacy?.showPhotos !== false
            const showLocation = otherUser.privacy?.showLocation !== false

            return (
              <article key={match.id} className="overflow-hidden rounded-xl border bg-white/95">
                <Link
                  href={`/messages/${match.id}`}
                  className="flex items-center gap-4 p-4 transition hover:bg-gray-50"
                >
                  <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-rose-100">
                    {showPhotos ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={getProfilePhoto(profile)}
                        alt={profile?.firstName || "Photo de profil"}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span role="img" aria-label="Photo masquée">👤</span>
                    )}
                  </div>

                  <div className="flex-1">
                    <p className="font-medium">
                      {profile?.firstName || "Utilisateur"}
                    </p>
                    {showLocation && (
                      <p className="text-sm text-gray-500">
                        {profile?.city || "Madagascar"}
                      </p>
                    )}
                  </div>

                  <span className="text-rose-500 text-sm">Messages →</span>
                </Link>
                {profile && <DownloadProfileButton profileId={profile.id} />}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}