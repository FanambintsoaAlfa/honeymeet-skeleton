"use client"

import { useState, type FormEvent } from "react"
import { z } from "zod"

const errorSchema = z.object({
  error: z.string().optional(),
  field: z.enum(["email", "phone"]).optional(),
})
const contactResponseSchema = z.object({
  email: z.string().nullable(),
  phone: z.string().nullable(),
  emailVerified: z.boolean(),
  phoneVerified: z.boolean(),
})

interface ContactVerificationProps {
  initialEmail: string
  initialPhone: string
  initialEmailVerified: boolean
  initialPhoneVerified: boolean
  phoneVerificationEnabled: boolean
}

export default function ContactVerification({
  initialEmail,
  initialPhone,
  initialEmailVerified,
  initialPhoneVerified,
  phoneVerificationEnabled,
}: ContactVerificationProps) {
  const [email, setEmail] = useState(initialEmail)
  const [phone, setPhone] = useState(initialPhone)
  const [savedEmail, setSavedEmail] = useState(initialEmail)
  const [savedPhone, setSavedPhone] = useState(initialPhone)
  const [password, setPassword] = useState("")
  const [emailVerified, setEmailVerified] = useState(initialEmailVerified)
  const [phoneVerified, setPhoneVerified] = useState(initialPhoneVerified)
  const [emailCode, setEmailCode] = useState("")
  const [phoneCode, setPhoneCode] = useState("")
  const [emailError, setEmailError] = useState("")
  const [phoneError, setPhoneError] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const contactsSaved = email === savedEmail && phone === savedPhone

  async function saveContacts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage("")
    setEmailError("")
    setPhoneError("")
    try {
      const response = await fetch("/api/account/contact", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, phone, password }),
      })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const parsed = errorSchema.safeParse(payload)
        const error = parsed.success
          ? parsed.data.error || "La mise à jour des coordonnées a échoué."
          : "La mise à jour des coordonnées a échoué."
        if (parsed.success && parsed.data.field === "email") setEmailError(error)
        else if (parsed.success && parsed.data.field === "phone") setPhoneError(error)
        else setMessage(error)
        return
      }

      const parsed = contactResponseSchema.safeParse(payload)
      if (!parsed.success) {
        setMessage("La réponse du serveur est invalide.")
        return
      }
      setEmail(parsed.data.email || "")
      setPhone(parsed.data.phone || "")
      setSavedEmail(parsed.data.email || "")
      setSavedPhone(parsed.data.phone || "")
      setEmailVerified(parsed.data.emailVerified)
      setPhoneVerified(parsed.data.phoneVerified)
      setEmailCode("")
      setPhoneCode("")
      setPassword("")
      setMessage("Coordonnées mises à jour. Toute nouvelle coordonnée doit être vérifiée.")
    } catch {
      setMessage("Impossible de contacter le serveur. Réessayez.")
    } finally {
      setBusy(false)
    }
  }

  async function requestCode(channel: "email" | "phone") {
    setBusy(true)
    setMessage("")
    if (channel === "email") setEmailError("")
    else setPhoneError("")
    try {
      const response = await fetch(`/api/verification/${channel}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send" }),
      })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const parsed = errorSchema.safeParse(payload)
        const error = parsed.success
          ? parsed.data.error || "L’envoi du code a échoué."
          : "L’envoi du code a échoué."
        if (channel === "email") setEmailError(error)
        else setPhoneError(error)
        return
      }
      setMessage(channel === "email" ? "Code envoyé par e-mail." : "Code envoyé par SMS.")
    } catch {
      setMessage("Impossible de contacter le serveur. Réessayez.")
    } finally {
      setBusy(false)
    }
  }

  async function confirmCode(channel: "email" | "phone") {
    setBusy(true)
    setMessage("")
    if (channel === "email") setEmailError("")
    else setPhoneError("")
    try {
      const response = await fetch(`/api/verification/${channel}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          code: channel === "email" ? emailCode : phoneCode,
        }),
      })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const parsed = errorSchema.safeParse(payload)
        const error = parsed.success
          ? parsed.data.error || "La vérification a échoué."
          : "La vérification a échoué."
        if (channel === "email") setEmailError(error)
        else setPhoneError(error)
        return
      }

      if (channel === "email") {
        setEmailVerified(true)
        setEmailCode("")
      } else {
        setPhoneVerified(true)
        setPhoneCode("")
      }
      setMessage(channel === "email" ? "Adresse e-mail vérifiée." : "Numéro de téléphone vérifié.")
    } catch {
      setMessage("Impossible de contacter le serveur. Réessayez.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-5 border-t pt-5">
      <div>
        <h2 className="font-semibold">Vérification de vos coordonnées</h2>
        <p className="mt-1 text-sm text-gray-600">
          Votre adresse e-mail peut être confirmée par code. La vérification par SMS est désactivée pour le moment; le numéro reste non vérifié.
        </p>
      </div>

      <form onSubmit={saveContacts} className="space-y-3">
        <div>
          <label htmlFor="account-email" className="mb-1 block text-sm font-medium">Adresse e-mail</label>
          <input
            id="account-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded-lg border px-3 py-2"
          />
          {emailError && <p className="mt-1 text-sm text-red-600">{emailError}</p>}
        </div>
        <div>
          <label htmlFor="account-phone" className="mb-1 block text-sm font-medium">Numéro de téléphone</label>
          <input
            id="account-phone"
            type="tel"
            autoComplete="tel"
            required
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className="w-full rounded-lg border px-3 py-2"
          />
          {phoneError && <p className="mt-1 text-sm text-red-600">{phoneError}</p>}
        </div>
        <div>
          <label htmlFor="contact-password" className="mb-1 block text-sm font-medium">
            Mot de passe actuel pour confirmer les changements
          </label>
          <input
            id="contact-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-lg border px-3 py-2"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          Enregistrer les coordonnées
        </button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2">
        <VerificationControl
          label="E-mail"
          verified={emailVerified && email === savedEmail}
          enabled={contactsSaved}
          disabledMessage={!contactsSaved ? "Enregistrez d’abord les coordonnées modifiées." : ""}
          code={emailCode}
          error={emailError}
          busy={busy}
          onCodeChange={setEmailCode}
          onSend={() => requestCode("email")}
          onConfirm={() => confirmCode("email")}
        />
        <VerificationControl
          label="Téléphone"
          verified={phoneVerified && phone === savedPhone}
          enabled={contactsSaved && phoneVerificationEnabled}
          disabledMessage={!phoneVerificationEnabled
            ? "L’envoi des SMS est désactivé pour éviter des frais. Votre numéro reste non vérifié."
            : !contactsSaved
              ? "Enregistrez d’abord les coordonnées modifiées."
              : ""}
          code={phoneCode}
          error={phoneError}
          busy={busy}
          onCodeChange={setPhoneCode}
          onSend={() => requestCode("phone")}
          onConfirm={() => confirmCode("phone")}
        />
      </div>
      {message && <p role="status" aria-live="polite" className="text-sm text-gray-700">{message}</p>}
    </section>
  )
}

function VerificationControl({
  label,
  verified,
  enabled,
  disabledMessage,
  code,
  error,
  busy,
  onCodeChange,
  onSend,
  onConfirm,
}: {
  label: string
  verified: boolean
  enabled: boolean
  disabledMessage: string
  code: string
  error: string
  busy: boolean
  onCodeChange: (value: string) => void
  onSend: () => void
  onConfirm: () => void
}) {
  const codeId = label === "E-mail" ? "email-verification-code" : "phone-verification-code"
  return (
    <div className="rounded-xl border p-4">
      <p className="font-medium">
        {label} :{" "}
        <span className={verified
          ? "inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800"
          : "text-amber-700"}
        >
          {verified ? `${label} vérifié` : "À vérifier"}
        </span>
      </p>
      {!verified && (
        <div className="mt-3 space-y-2">
          <button type="button" onClick={onSend} disabled={busy || !enabled} className="w-full rounded-lg border px-3 py-2 text-sm disabled:opacity-60">
            Envoyer un code
          </button>
          <label htmlFor={codeId} className="sr-only">Code de vérification {label}</label>
          <input
            id={codeId}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(event) => onCodeChange(event.target.value.replace(/\D/g, ""))}
            placeholder="Code à 6 chiffres"
            disabled={!enabled}
            className="w-full rounded-lg border px-3 py-2"
          />
          <button type="button" onClick={onConfirm} disabled={busy || !enabled || code.length !== 6} className="w-full rounded-lg bg-rose-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-60">
            Vérifier
          </button>
          {disabledMessage && <p className="text-sm text-gray-600">{disabledMessage}</p>}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </div>
      )}
    </div>
  )
}
