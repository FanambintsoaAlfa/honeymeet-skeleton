"use client"

import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { z } from "zod"

const groupSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  interest: z.string(),
  memberCount: z.number(),
  isMember: z.boolean(),
  isCreator: z.boolean(),
})
const groupsResponseSchema = z.object({ groups: z.array(groupSchema) })
const errorSchema = z.object({ error: z.string().optional() })

type Group = z.infer<typeof groupSchema>

export default function InterestGroupsPage() {
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState("")
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [interest, setInterest] = useState("")
  const [interestFilter, setInterestFilter] = useState("")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")

  async function loadGroups(selectedInterest = "") {
    setLoading(true)
    setError("")
    try {
      const query = selectedInterest ? `?interest=${encodeURIComponent(selectedInterest)}` : ""
      const response = await fetch(`/api/groups${query}`)
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const parsedError = errorSchema.safeParse(payload)
        throw new Error(parsedError.success ? parsedError.data.error || "Impossible de charger les groupes." : "Impossible de charger les groupes.")
      }
      const parsed = groupsResponseSchema.safeParse(payload)
      if (!parsed.success) throw new Error("La liste des groupes est invalide.")
      setGroups(parsed.data.groups)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible de charger les groupes.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadGroups()
  }, [])

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusyId("create")
    setError("")
    setMessage("")
    try {
      const response = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, interest }),
      })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const parsedError = errorSchema.safeParse(payload)
        throw new Error(parsedError.success ? parsedError.data.error || "Impossible de créer le groupe." : "Impossible de créer le groupe.")
      }
      setName("")
      setDescription("")
      setInterest("")
      setMessage("Groupe créé.")
      await loadGroups()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible de créer le groupe.")
    } finally {
      setBusyId("")
    }
  }

  async function toggleMembership(group: Group) {
    setBusyId(group.id)
    setError("")
    setMessage("")
    try {
      const response = await fetch(`/api/groups/${encodeURIComponent(group.id)}`, {
        method: group.isMember ? "DELETE" : "POST",
      })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const parsedError = errorSchema.safeParse(payload)
        throw new Error(parsedError.success ? parsedError.data.error || "Action impossible." : "Action impossible.")
      }
      await loadGroups()
      setMessage(group.isMember ? "Vous avez quitté le groupe." : "Vous avez rejoint le groupe.")
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Action impossible.")
    } finally {
      setBusyId("")
    }
  }

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 rounded-xl bg-white/85 px-4 py-3 backdrop-blur-sm">
        <h1 className="text-2xl font-bold">Groupes de centres d’intérêt</h1>
        <p className="mt-1 text-sm text-gray-600">
          Rejoignez une communauté ou créez-en une autour d’un intérêt commun.
        </p>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" aria-live="polite" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{message}</p>}

      <form onSubmit={createGroup} className="mb-6 space-y-3 rounded-xl border bg-white/95 p-5">
        <h2 className="font-semibold">Créer un groupe</h2>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={60}
          className="w-full rounded-lg border px-3 py-2"
          placeholder="Nom du groupe"
          aria-label="Nom du groupe"
        />
        <input
          value={interest}
          onChange={(event) => setInterest(event.target.value)}
          required
          maxLength={40}
          className="w-full rounded-lg border px-3 py-2"
          placeholder="Centre d’intérêt"
          aria-label="Centre d’intérêt"
        />
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={500}
          rows={3}
          className="w-full rounded-lg border px-3 py-2"
          placeholder="Description du groupe"
          aria-label="Description du groupe"
        />
        <button
          type="submit"
          disabled={busyId === "create"}
          className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {busyId === "create" ? "Création…" : "Créer le groupe"}
        </button>
      </form>

      <div className="mb-4">
        <label htmlFor="group-interest-filter" className="sr-only">Filtrer par centre d’intérêt</label>
        <input
          id="group-interest-filter"
          value={interestFilter}
          onChange={(event) => {
            setInterestFilter(event.target.value)
            void loadGroups(event.target.value)
          }}
          className="w-full rounded-lg border bg-white px-3 py-2"
          placeholder="Filtrer par centre d’intérêt"
        />
      </div>

      {loading ? (
        <div className="space-y-3" aria-label="Chargement des groupes" aria-busy="true">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-28 animate-pulse rounded-xl bg-white/70" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-xl border bg-white/95 py-12 text-center text-gray-600">
          <p className="text-lg font-medium">Aucun groupe disponible</p>
          <p className="mt-1 text-sm">Créez le premier groupe pour cet intérêt.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {groups.map((group) => (
            <article key={group.id} className="rounded-xl border bg-white/95 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{group.name}</h2>
                  <p className="mt-1 text-sm text-rose-700">{group.interest}</p>
                </div>
                <span className="rounded-full bg-gray-100 px-2 py-1 text-xs">
                  {group.memberCount} membre{group.memberCount > 1 ? "s" : ""}
                </span>
              </div>
              {group.description && <p className="mt-3 text-sm text-gray-600">{group.description}</p>}
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleMembership(group)}
                  disabled={busyId === group.id || group.isCreator}
                  className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 disabled:opacity-60"
                >
                  {group.isCreator ? "Groupe créé par vous" : group.isMember ? "Quitter" : "Rejoindre"}
                </button>
                {group.isMember && (
                  <Link href="/search" className="text-sm font-medium text-rose-700 underline">
                    Découvrir les membres
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
