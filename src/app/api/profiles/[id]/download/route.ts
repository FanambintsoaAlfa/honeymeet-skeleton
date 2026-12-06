import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { hasPremiumAccess } from "@/lib/premium"
import { NextResponse } from "next/server"

export const runtime = "nodejs"

const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"])

class ProfilePhotoError extends Error {}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

async function getCloudinaryPhotoData(photoUrl: string): Promise<string> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim()
  if (!cloudName) throw new ProfilePhotoError("Cloudinary n’est pas configuré.")

  let url: URL
  try {
    url = new URL(photoUrl)
  } catch {
    throw new ProfilePhotoError("La photo du profil ne peut pas être téléchargée.")
  }

  const uploadPath = `/${cloudName}/image/upload/`
  if (
    url.protocol !== "https:" ||
    url.hostname !== "res.cloudinary.com" ||
    !url.pathname.startsWith(uploadPath)
  ) {
    throw new ProfilePhotoError("La photo du profil ne peut pas être téléchargée de manière sécurisée.")
  }

  const transformedPath = url.pathname.replace(uploadPath, `${uploadPath}f_auto,q_auto,w_1200/`)
  let response: Response
  try {
    response = await fetch(new URL(`${transformedPath}${url.search}`, url.origin), {
      signal: AbortSignal.timeout(8000),
      redirect: "error",
      cache: "no-store",
    })
  } catch {
    throw new ProfilePhotoError("La photo du profil est temporairement indisponible.")
  }

  const contentType = response.headers.get("content-type")?.split(";")[0]?.toLowerCase()
  const declaredLength = Number(response.headers.get("content-length") || 0)
  if (
    !response.ok ||
    !contentType ||
    !ALLOWED_IMAGE_TYPES.has(contentType) ||
    declaredLength > MAX_PHOTO_BYTES ||
    !response.body
  ) {
    throw new ProfilePhotoError("La photo du profil ne peut pas être téléchargée.")
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      totalBytes += value.byteLength
      if (totalBytes > MAX_PHOTO_BYTES) {
        await reader.cancel()
        throw new ProfilePhotoError("La photo du profil est trop volumineuse.")
      }
      chunks.push(value)
    }
  } catch (error) {
    if (error instanceof ProfilePhotoError) throw error
    throw new ProfilePhotoError("La photo du profil est temporairement indisponible.")
  }

  const photo = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)))
  return `data:${contentType};base64,${photo.toString("base64")}`
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  try {
    const { id } = await params
    const profile = await prisma.profile.findUnique({
      where: { id },
      include: { user: { select: { id: true, privacy: true } } },
    })
    if (!profile || profile.userId === session.user.id) {
      return NextResponse.json({ error: "Profil introuvable" }, { status: 404 })
    }

    const match = await prisma.match.findFirst({
      where: {
        OR: [
          { user1Id: session.user.id, user2Id: profile.userId },
          { user1Id: profile.userId, user2Id: session.user.id },
        ],
      },
      select: { id: true },
    })
    if (!match) {
      return NextResponse.json({ error: "Ce profil n’est pas accessible au téléchargement." }, { status: 403 })
    }

    if (!await hasPremiumAccess(session.user.id)) {
      return NextResponse.json(
        { error: "Téléchargement réservé aux membres Premium ou VIP." },
        { status: 403 }
      )
    }

    const since = new Date()
    since.setUTCHours(0, 0, 0, 0)
    const downloadsToday = await prisma.profileDownload.count({
      where: { userId: session.user.id, createdAt: { gte: since } },
    })
    if (downloadsToday >= 10) {
      return NextResponse.json(
        { error: "Limite quotidienne atteinte : 10 téléchargements par jour." },
        { status: 429 }
      )
    }

    const privacy = profile.user.privacy
    const photoData = privacy?.showPhotos !== false && profile.mainPhoto
      ? await getCloudinaryPhotoData(profile.mainPhoto)
      : null
    const publicName = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "Membre HoneyMeet"
    const content = [
      photoData ? `<img class="photo" src="${photoData}" alt="Photo de profil">` : "",
      `<h1>${escapeHtml(publicName)}</h1>`,
      profile.bio
        ? `<section><h2>À propos</h2><p>${escapeHtml(profile.bio).replaceAll("\n", "<br>")}</p></section>`
        : "",
      privacy?.showLocation !== false && profile.country
        ? `<section><h2>Pays</h2><p>${escapeHtml(profile.country)}</p></section>`
        : "",
      privacy?.showInterests !== false && profile.interests.length
        ? `<section><h2>Centres d’intérêt</h2><p>${profile.interests.map(escapeHtml).join(" · ")}</p></section>`
        : "",
    ].filter(Boolean).join("\n")
    const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Profil HoneyMeet — ${escapeHtml(publicName)}</title>
<style>
body{font-family:system-ui,-apple-system,sans-serif;max-width:680px;margin:32px auto;padding:24px;color:#1f2937;background:#fff}
h1{color:#be123c;margin:20px 0}h2{font-size:1rem;color:#6b7280;margin-bottom:6px}
section{padding:14px 0;border-top:1px solid #e5e7eb}p{line-height:1.6;white-space:normal}
.photo{display:block;width:180px;height:180px;object-fit:cover;border-radius:50%;margin:auto}
</style>
</head>
<body>${content}</body>
</html>`

    await prisma.profileDownload.create({
      data: { userId: session.user.id, profileId: profile.id },
    })
    const filename = encodeURIComponent(`honeymeet-${profile.firstName || "profil"}.html`)

    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    console.error(
      "Erreur téléchargement profil :",
      error instanceof Error ? error.message : "inconnue"
    )
    const isPhotoError = error instanceof ProfilePhotoError
    return NextResponse.json(
      { error: isPhotoError ? error.message : "Erreur serveur" },
      { status: isPhotoError ? 502 : 500 }
    )
  }
}
