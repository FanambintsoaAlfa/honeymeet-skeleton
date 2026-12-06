"use client"

import { useCallback, useEffect, useState } from "react"
import { z } from "zod"

export interface Match {
  id: string
  profileId: string | null
  firstName: string | null
  lastName: string | null
  photoUrl: string | null
  matchedAt: string
  profileUrl: string | null
}

export interface MatchesResponse {
  matches: Match[]
  page: number
  nextPage: number | null
  totalCount: number
  newMatchesCount: number
}

const responseSchema = z.object({
  matches: z.array(z.object({
    id: z.string(),
    profileId: z.string().nullable(),
    firstName: z.string().nullable(),
    lastName: z.string().nullable(),
    photoUrl: z.string().nullable(),
    matchedAt: z.string(),
    profileUrl: z.string().nullable(),
  })),
  page: z.number(),
  nextPage: z.number().nullable(),
  totalCount: z.number(),
  newMatchesCount: z.number(),
})

async function getErrorMessage(response: Response): Promise<string> {
  const payload: unknown = await response.json().catch(() => null)
  if (typeof payload === "object" && payload !== null && "error" in payload &&
    typeof payload.error === "string") {
    return payload.error
  }
  return "Impossible de charger les matchs."
}

export function useMatches() {
  const [matches, setMatches] = useState<Match[]>([])
  const [newMatchesCount, setNewMatchesCount] = useState(0)
  const [nextPage, setNextPage] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState("")

  const loadPage = useCallback(async (page: number, signal?: AbortSignal) => {
    const response = await fetch(`/api/matches?view=mine&page=${page}`, { signal })
    if (!response.ok) throw new Error(await getErrorMessage(response))

    const payload: unknown = await response.json()
    const parsed = responseSchema.safeParse(payload)
    if (!parsed.success) throw new Error("La réponse des matchs est invalide.")

    setMatches((current) => page === 1 ? parsed.data.matches : [...current, ...parsed.data.matches])
    setNewMatchesCount(parsed.data.newMatchesCount)
    setNextPage(parsed.data.nextPage)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    loadPage(1, controller.signal)
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        setError(caught instanceof Error ? caught.message : "Impossible de charger les matchs.")
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [loadPage])

  const loadMore = useCallback(async () => {
    if (nextPage === null || loadingMore) return
    setLoadingMore(true)
    setError("")
    try {
      await loadPage(nextPage)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible de charger les matchs.")
    } finally {
      setLoadingMore(false)
    }
  }, [loadPage, loadingMore, nextPage])

  const markAsSeen = useCallback(async () => {
    const response = await fetch("/api/matches", { method: "POST" })
    if (!response.ok) throw new Error(await getErrorMessage(response))
    setNewMatchesCount(0)
  }, [])

  return {
    matches,
    newMatchesCount,
    nextPage,
    loading,
    loadingMore,
    error,
    loadMore,
    markAsSeen,
  }
}
