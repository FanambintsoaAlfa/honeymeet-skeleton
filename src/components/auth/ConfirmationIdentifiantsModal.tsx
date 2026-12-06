"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"

interface ConfirmationIdentifiantsModalProps {
  email: string
  identifier: string
  username: string
  emailSent: boolean
  phoneSent: boolean
}

export default function ConfirmationIdentifiantsModal({
  email,
  identifier,
  username,
  emailSent,
  phoneSent,
}: ConfirmationIdentifiantsModalProps) {
  const router = useRouter()
  const dialogRef = useRef<HTMLDivElement>(null)
  const copyButtonRef = useRef<HTMLButtonElement>(null)
  const [copyMessage, setCopyMessage] = useState("")

  useEffect(() => {
    copyButtonRef.current?.focus()

    function trapFocus(event: KeyboardEvent) {
      if (event.key !== "Tab" || !dialogRef.current) return
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      )
      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (!dialogRef.current.contains(document.activeElement)) {
        event.preventDefault()
        first?.focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }

    document.addEventListener("keydown", trapFocus)
    return () => document.removeEventListener("keydown", trapFocus)
  }, [])

  async function copyInformation() {
    const lines = [
      `E-mail : ${email || identifier}`,
      username ? `Nom d’utilisateur : ${username}` : "",
    ].filter(Boolean)

    try {
      await navigator.clipboard.writeText(lines.join("\n"))
      setCopyMessage("Informations copiées.")
    } catch {
      setCopyMessage("La copie automatique est indisponible sur cet appareil.")
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) event.preventDefault()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="registration-confirmation-title"
        aria-describedby="registration-confirmation-description"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
      >
        <h2 id="registration-confirmation-title" className="text-xl font-bold text-gray-900">
          Inscription réussie
        </h2>
        <p id="registration-confirmation-description" className="mt-2 text-sm text-gray-600">
          Voici les informations de votre compte. Votre mot de passe n’est jamais affiché.
        </p>
        <dl className="mt-5 space-y-3 rounded-xl bg-gray-50 p-4 text-sm">
          <div>
            <dt className="font-medium text-gray-500">Adresse e-mail</dt>
            <dd className="break-all text-gray-900">{email || identifier}</dd>
          </div>
          {username && (
            <div>
              <dt className="font-medium text-gray-500">Nom d’utilisateur</dt>
              <dd className="text-gray-900">{username}</dd>
            </div>
          )}
        </dl>
        <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
          Code e-mail {emailSent ? "envoyé" : "non envoyé"} ; téléphone{" "}
          {phoneSent ? "code SMS envoyé" : "non vérifié, SMS indisponible pour le moment"}.
          Après connexion, confirmez votre adresse e-mail sur votre profil.
        </p>
        <p className="sr-only" aria-live="polite">{copyMessage}</p>
        <div className="mt-5 flex flex-col gap-3">
          <button
            ref={copyButtonRef}
            type="button"
            onClick={copyInformation}
            className="w-full rounded-xl border border-rose-200 px-4 py-3 font-medium text-rose-700 hover:bg-rose-50 focus:outline-none focus:ring-2 focus:ring-rose-500"
          >
            Copier les informations
          </button>
          <button
            type="button"
            onClick={() => router.push("/connexion")}
            className="w-full rounded-xl bg-rose-600 px-4 py-3 font-medium text-white hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2"
          >
            Continuer vers la connexion
          </button>
        </div>
        {copyMessage && <p className="mt-3 text-center text-sm text-gray-600">{copyMessage}</p>}
      </div>
    </div>
  )
}
