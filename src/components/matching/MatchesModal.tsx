"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import DownloadProfileButton from "@/components/profile/DownloadProfileButton"
import { useMatches } from "@/hooks/useMatches"

export default function MatchesModal() {
  const [open, setOpen] = useState(false)
  const [actionError, setActionError] = useState("")
  const triggerRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const {
    matches,
    newMatchesCount,
    nextPage,
    loading,
    loadingMore,
    error,
    loadMore,
    markAsSeen,
  } = useMatches()

  useEffect(() => {
    if (!open) return
    const dialog = dialogRef.current
    const trigger = triggerRef.current
    dialog?.querySelector<HTMLElement>("button, a[href]")?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false)
        return
      }
      if (event.key !== "Tab" || !dialogRef.current) return
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      )
      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }

    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("keydown", handleKeyDown)
      trigger?.focus()
    }
  }, [open])

  async function showMatches() {
    setOpen(true)
    setActionError("")
    try {
      await markAsSeen()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Impossible de mettre à jour les matchs.")
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={showMatches}
        className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 font-medium text-white hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2"
      >
        Qui a matché mon profil ?
        {newMatchesCount > 0 && (
          <span
            className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-rose-700"
            aria-label={`${newMatchesCount} nouveaux matchs`}
          >
            {newMatchesCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) event.preventDefault()
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="matches-modal-title"
            className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b p-5">
              <h2 id="matches-modal-title" className="text-xl font-bold">
                Qui a matché mon profil ?
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer la fenêtre des matchs"
                className="rounded-lg px-3 py-2 text-gray-600 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
              >
                Fermer
              </button>
            </div>

            <div className="overflow-y-auto p-5">
              {(actionError || error) && (
                <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {actionError || error}
                </p>
              )}

              {loading ? (
                <div className="space-y-3" aria-label="Chargement des matchs" aria-busy="true">
                  {[0, 1, 2].map((item) => (
                    <div key={item} className="flex animate-pulse items-center gap-4 rounded-xl border p-4">
                      <div className="h-14 w-14 rounded-full bg-gray-200" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-1/3 rounded bg-gray-200" />
                        <div className="h-3 w-1/2 rounded bg-gray-100" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : matches.length === 0 ? (
                <div className="py-12 text-center text-gray-600">
                  <p className="text-lg font-medium">Aucun match pour le moment</p>
                  <p className="mt-1 text-sm">Vos matchs apparaîtront ici.</p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {matches.map((match) => {
                    const name = [match.firstName, match.lastName].filter(Boolean).join(" ") || "Membre HoneyMeet"
                    const profileId = match.profileId
                    return (
                      <li key={match.id} className="flex flex-wrap items-center gap-4 rounded-xl border p-4">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-rose-100">
                          {match.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={match.photoUrl} alt={`Photo de ${name}`} className="h-full w-full object-cover" />
                          ) : (
                            <span role="img" aria-label="Photo masquée">👤</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          {match.profileUrl ? (
                            <Link
                              href={match.profileUrl}
                              onClick={() => setOpen(false)}
                              className="font-semibold text-rose-700 hover:underline"
                            >
                              {name}
                            </Link>
                          ) : (
                            <p className="font-semibold">{name}</p>
                          )}
                          <p className="text-sm text-gray-500">
                            Matché le {new Date(match.matchedAt).toLocaleDateString("fr-FR")}
                          </p>
                        </div>
                        {profileId && <DownloadProfileButton profileId={profileId} />}
                      </li>
                    )
                  })}
                </ul>
              )}

              {nextPage !== null && (
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="mt-4 w-full rounded-lg border px-4 py-3 text-sm font-medium hover:bg-gray-50 disabled:opacity-60"
                >
                  {loadingMore ? "Chargement…" : "Afficher plus"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
