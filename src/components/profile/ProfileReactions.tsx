"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { z } from "zod"
import { PREMIUM_EMOJIS } from "@/lib/premium-constants"

const reactionListSchema = z.object({
  reactions: z.array(z.object({
    emoji: z.string(),
    count: z.number(),
    active: z.boolean(),
  })),
})

const standardEmojis = ["❤️", "😂", "😍", "🔥", "👏"]
const errorSchema = z.object({ error: z.string().optional() })

export default function ProfileReactions({
  profileId,
  viewerIsPremium,
}: {
  profileId: string
  viewerIsPremium: boolean
}) {
  const [reactions, setReactions] = useState<z.infer<typeof reactionListSchema>["reactions"]>([])
  const [loading, setLoading] = useState(true)
  const [busyEmoji, setBusyEmoji] = useState("")
  const [error, setError] = useState("")

  const loadReactions = useCallback(async () => {
    const response = await fetch(`/api/profiles/reactions?profileId=${encodeURIComponent(profileId)}`)
    const payload: unknown = await response.json().catch(() => null)
    if (!response.ok) {
      const parsedError = errorSchema.safeParse(payload)
      throw new Error(parsedError.success ? parsedError.data.error || "Impossible de charger les réactions." : "Impossible de charger les réactions.")
    }
    const parsed = reactionListSchema.safeParse(payload)
    if (!parsed.success) throw new Error("La réponse des réactions est invalide.")
    setReactions(parsed.data.reactions)
  }, [profileId])

  useEffect(() => {
    let active = true
    loadReactions()
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Impossible de charger les réactions.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [loadReactions])

  async function toggleReaction(emoji: string) {
    setBusyEmoji(emoji)
    setError("")
    try {
      const response = await fetch("/api/profiles/reactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileId, emoji }),
      })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const parsedError = errorSchema.safeParse(payload)
        throw new Error(parsedError.success ? parsedError.data.error || "Impossible d’enregistrer la réaction." : "Impossible d’enregistrer la réaction.")
      }
      await loadReactions()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d’enregistrer la réaction.")
    } finally {
      setBusyEmoji("")
    }
  }

  const availableEmojis = viewerIsPremium
    ? [...standardEmojis, ...PREMIUM_EMOJIS]
    : standardEmojis

  return (
    <section className="mt-6 border-t pt-5" aria-labelledby="profile-reactions-title">
      <h2 id="profile-reactions-title" className="font-semibold">Réagir à ce profil</h2>
      {loading ? (
        <p className="mt-2 text-sm text-gray-500" aria-live="polite">Chargement des réactions…</p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {availableEmojis.map((emoji) => {
            const reaction = reactions.find((item) => item.emoji === emoji)
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => toggleReaction(emoji)}
                disabled={Boolean(busyEmoji)}
                aria-pressed={reaction?.active ?? false}
                aria-label={`Réagir avec ${emoji}${reaction ? `, ${reaction.count} réactions` : ""}`}
                className={`rounded-full border px-3 py-1.5 text-sm disabled:opacity-60 ${
                  reaction?.active ? "border-rose-400 bg-rose-50" : "hover:bg-gray-50"
                }`}
              >
                {emoji}{reaction && reaction.count > 0 ? ` ${reaction.count}` : ""}
              </button>
            )
          })}
        </div>
      )}
      {!viewerIsPremium && (
        <p className="mt-2 text-sm text-gray-500">
          <Link href="/subscription" className="text-rose-700 underline">Passez à Premium</Link>
          {" "}pour accéder aux réactions exclusives.
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  )
}
