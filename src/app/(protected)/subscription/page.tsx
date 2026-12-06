"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { z } from "zod"

const paymentStatusSchema = z.object({
  paymentStatus: z.enum(["SUCCESS", "PENDING", "FAILED"]),
})
const errorSchema = z.object({ error: z.string().optional() })

export default function SubscriptionPage() {
  const [loading, setLoading] = useState(false)
  const [checkingPapiStatus, setCheckingPapiStatus] = useState(false)
  const [showPapiStatus, setShowPapiStatus] = useState(false)
  const [message, setMessage] = useState("")

  const checkPapiStatus = useCallback(async () => {
    setCheckingPapiStatus(true)
    setMessage("")
    try {
      const response = await fetch("/api/payments/papi/status", { cache: "no-store" })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const parsedError = errorSchema.safeParse(payload)
        throw new Error(parsedError.success
          ? parsedError.data.error || "Impossible de vérifier le paiement."
          : "Impossible de vérifier le paiement.")
      }

      const parsed = paymentStatusSchema.safeParse(payload)
      if (!parsed.success) throw new Error("La réponse de statut du paiement est invalide.")
      if (parsed.data.paymentStatus === "SUCCESS") {
        setMessage("Paiement confirmé par PAPI. Votre abonnement Premium est activé pour 30 jours.")
      } else if (parsed.data.paymentStatus === "FAILED") {
        setMessage("Le paiement a échoué ou a été annulé. Vous pouvez réessayer.")
      } else {
        setMessage("Le paiement est en attente de confirmation par PAPI. Vérifiez à nouveau dans quelques instants.")
      }
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Impossible de vérifier le paiement.")
    } finally {
      setCheckingPapiStatus(false)
    }
  }, [])

  useEffect(() => {
    const paymentResult = new URLSearchParams(window.location.search).get("paiement")
    if (paymentResult === "retour") {
      setShowPapiStatus(true)
      void checkPapiStatus()
    } else if (paymentResult === "echec" || paymentResult === "annule") {
      setShowPapiStatus(true)
      setMessage("Le paiement n’a pas été confirmé. Vous pouvez réessayer.")
    }
  }, [checkPapiStatus])

  async function handlePapi() {
    setLoading(true)
    setMessage("")
    try {
      const response = await fetch("/api/payments/papi", { method: "POST" })
      const payload: unknown = await response.json().catch(() => null)
      if (
        typeof payload === "object" &&
        payload !== null &&
        "url" in payload &&
        typeof payload.url === "string"
      ) {
        window.location.assign(payload.url)
        return
      }
      const parsedError = errorSchema.safeParse(payload)
      setMessage(parsedError.success
        ? parsedError.data.error || "Impossible de créer le paiement PAPI."
        : "Impossible de créer le paiement PAPI.")
    } catch {
      setMessage("Erreur de connexion. Réessayez.")
    } finally {
      setLoading(false)
    }
  }

  async function handleStripe() {
    setLoading(true)
    setMessage("")
    try {
      const response = await fetch("/api/payments/stripe", { method: "POST" })
      const payload: unknown = await response.json().catch(() => null)
      if (
        typeof payload === "object" &&
        payload !== null &&
        "url" in payload &&
        typeof payload.url === "string"
      ) {
        window.location.assign(payload.url)
        return
      }
      const parsedError = errorSchema.safeParse(payload)
      setMessage(parsedError.success
        ? parsedError.data.error || "Impossible de créer le paiement Stripe."
        : "Impossible de créer le paiement Stripe.")
    } catch {
      setMessage("Erreur de connexion. Réessayez.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="container mx-auto max-w-2xl px-4 py-8">
      <div className="mb-8 inline-block rounded-xl bg-white/85 px-4 py-3 backdrop-blur-sm">
        <h1 className="mb-1 text-2xl font-bold">Passer en Premium</h1>
        <p className="text-gray-600">Débloquez les fonctionnalités Premium de HoneyMeet</p>
      </div>

      {message && (
        <p role="status" aria-live="polite" className="mb-6 rounded-lg bg-rose-50 p-4 text-rose-800">
          {message}
        </p>
      )}

      <div className="rounded-2xl border bg-white/95 p-6">
        <h2 className="mb-2 text-xl font-semibold">Premium — 30 jours</h2>
        <p className="mb-4 text-3xl font-bold text-rose-600">
          15 000 Ar <span className="text-sm font-normal text-gray-500">/ 30 jours</span>
        </p>
        <p className="mb-4 text-sm text-gray-600">
          L’abonnement est activé uniquement après confirmation réelle du paiement.
        </p>
        <ul className="mb-6 space-y-2 text-sm text-gray-600">
          <li>✓ Likes illimités</li>
          <li>✓ Voir qui vous a liké</li>
          <li>✓ Messagerie prioritaire</li>
          <li>✓ Badge Premium et réactions exclusives</li>
          <li>✓ Téléchargement des profils matchés</li>
        </ul>

        <div className="space-y-3">
          <Button className="w-full" disabled={loading} onClick={handlePapi}>
            Payer par Mobile Money ou carte (PAPI)
          </Button>
          <Button variant="outline" className="w-full" disabled={loading} onClick={handleStripe}>
            Payer par carte (Stripe)
          </Button>
        </div>
      </div>

      {showPapiStatus && (
        <div className="mt-4 rounded-xl border bg-white/95 p-4">
          <Button
            variant="outline"
            className="w-full"
            disabled={checkingPapiStatus}
            onClick={() => void checkPapiStatus()}
          >
            {checkingPapiStatus ? "Vérification auprès de PAPI…" : "Vérifier le statut du paiement"}
          </Button>
        </div>
      )}
    </div>
  )
}
