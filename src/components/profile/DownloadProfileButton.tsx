"use client"

import { useState } from "react"

export default function DownloadProfileButton({ profileId }: { profileId: string }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  async function download() {
    setLoading(true)
    setError("")
    try {
      const response = await fetch(`/api/profiles/${encodeURIComponent(profileId)}/download`)
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null)
        const message = typeof payload === "object" && payload !== null && "error" in payload &&
          typeof payload.error === "string" ? payload.error : "Le téléchargement a échoué."
        throw new Error(message)
      }

      const fileUrl = URL.createObjectURL(await response.blob())
      const link = document.createElement("a")
      link.href = fileUrl
      link.download = "honeymeet-profil.html"
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Le téléchargement a échoué.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="px-4 pb-4">
      <button
        type="button"
        onClick={download}
        disabled={loading}
        className="w-full rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60"
      >
        {loading ? "Préparation du profil…" : "Télécharger le profil"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      <p className="sr-only" aria-live="polite">{loading ? "Préparation du téléchargement." : ""}</p>
    </div>
  )
}
