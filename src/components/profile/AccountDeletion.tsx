"use client"

import { useState, type FormEvent } from "react"
import { z } from "zod"

const responseSchema = z.object({
  deleted: z.boolean().optional(),
  error: z.string().optional(),
})

export default function AccountDeletion() {
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setBusy(true)
    try {
      const response = await fetch("/api/account/contact", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirmation }),
      })
      const payload: unknown = await response.json().catch(() => null)
      const parsed = responseSchema.safeParse(payload)
      if (!response.ok) {
        setError(parsed.success ? parsed.data.error || "La suppression a échoué." : "La suppression a échoué.")
        return
      }
      if (parsed.success && parsed.data.deleted) {
        window.location.assign("/login")
      }
    } catch {
      setError("Impossible de contacter le serveur. Réessayez.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="border-t border-red-200 pt-5">
      <h2 className="font-semibold text-red-800">Suppression du compte</h2>
      <p className="mt-1 text-sm text-gray-600">
        Cette action supprime définitivement le compte et les données liées.
      </p>
      <form onSubmit={deleteAccount} className="mt-4 space-y-3">
        <div>
          <label htmlFor="delete-password" className="mb-1 block text-sm font-medium">
            Mot de passe actuel
          </label>
          <input
            id="delete-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-lg border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="delete-confirmation" className="mb-1 block text-sm font-medium">
            Tapez « SUPPRIMER » pour confirmer
          </label>
          <input
            id="delete-confirmation"
            required
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            className="w-full rounded-lg border px-3 py-2"
          />
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={busy || confirmation !== "SUPPRIMER"}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          Supprimer définitivement mon compte
        </button>
      </form>
    </section>
  )
}
