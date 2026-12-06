"use client"

import { useState } from "react"
import Link from "next/link"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { normalizePhoneNumber } from "@/lib/phone"
import ConfirmationIdentifiantsModal from "@/components/auth/ConfirmationIdentifiantsModal"

const registrationFormSchema = z.object({
  firstName: z.string().trim().min(1, "Le prénom est requis.").max(50),
  gender: z.union([z.enum(["Homme", "Femme", "Autre"]), z.literal("")])
    .refine((value) => value !== "", "Sélectionnez une option."),
  userType: z.enum(["LOCAL", "INTERNATIONAL"]),
  email: z.string().trim().email("Adresse e-mail invalide.").max(120),
  phone: z.string().trim().refine(
    (value) => normalizePhoneNumber(value) !== null,
    "Saisissez un numéro valide, par exemple +261 34 00 000 00."
  ),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").max(100),
})

const registrationResponseSchema = z.object({
  success: z.boolean().optional(),
  error: z.string().optional(),
  field: z.enum(["email", "phone"]).optional(),
  email: z.string().nullable().optional(),
  identifier: z.string().nullable().optional(),
  username: z.string().optional(),
  verification: z.object({ emailSent: z.boolean(), phoneSent: z.boolean() }).optional(),
})

export default function RegisterPage() {
  const [registration, setRegistration] = useState<{
    email: string
    identifier: string
    username: string
    emailSent: boolean
    phoneSent: boolean
  } | null>(null)
  const [globalError, setGlobalError] = useState("")
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<
    z.input<typeof registrationFormSchema>,
    undefined,
    z.output<typeof registrationFormSchema>
  >({
    resolver: zodResolver(registrationFormSchema),
    defaultValues: {
      firstName: "",
      gender: "",
      userType: "LOCAL",
      email: "",
      phone: "",
      password: "",
    },
  })

  async function handleRegistration(values: z.output<typeof registrationFormSchema>) {
    setGlobalError("")
    setRegistration(null)
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 20000)

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ ...values, email: values.email.trim().toLowerCase() }),
      })
      const payload: unknown = await response.json().catch(() => null)
      const parsed = registrationResponseSchema.safeParse(payload)

      if (!response.ok) {
        const message = parsed.success
          ? parsed.data.error || "Erreur lors de l’inscription."
          : "Erreur lors de l’inscription."
        if (parsed.success && parsed.data.field) {
          setFieldError(parsed.data.field, { type: "server", message })
        } else {
          setGlobalError(message)
        }
        return
      }

      if (!parsed.success || !parsed.data.identifier) {
        setGlobalError("Le compte a été créé, mais les informations de confirmation sont indisponibles.")
        return
      }

      setRegistration({
        email: parsed.data.email || parsed.data.identifier,
        identifier: parsed.data.identifier,
        username: parsed.data.username || "",
        emailSent: parsed.data.verification?.emailSent ?? false,
        phoneSent: parsed.data.verification?.phoneSent ?? false,
      })
      reset()
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") {
        setGlobalError("La création du compte prend trop de temps. Vérifiez votre connexion puis réessayez.")
      } else {
        setGlobalError("Impossible de contacter le serveur. Réessayez.")
      }
    } finally {
      window.clearTimeout(timeout)
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-8">
      {registration && <ConfirmationIdentifiantsModal {...registration} />}
      <div className="flex w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white/95 shadow-2xl backdrop-blur-sm md:flex-row">
        <div className="relative flex flex-col justify-center bg-gradient-to-br from-rose-500 to-pink-600 p-10 text-white md:w-1/2">
          <div className="absolute left-6 top-6 text-4xl" aria-hidden="true">🐝💘</div>
          <h1 className="mb-4 text-3xl font-bold">Bienvenue sur HoneyMeet !</h1>
          <p className="text-sm leading-relaxed text-rose-100">
            Trouvez l’amour à Madagascar et ailleurs. Rejoignez notre communauté et commencez à matcher dès aujourd’hui.
          </p>
          <div className="absolute bottom-6 right-6 text-6xl opacity-20" aria-hidden="true">🐝</div>
        </div>

        <div className="p-8 md:w-1/2 md:p-10">
          <h2 className="mb-1 text-2xl font-bold text-gray-800">Créer un compte</h2>
          <p className="mb-6 text-sm text-gray-500">Rejoignez HoneyMeet</p>

          <form onSubmit={handleSubmit(handleRegistration)} className="space-y-4">
            <div>
              <label htmlFor="register-first-name" className="mb-1 block text-sm font-medium text-gray-700">Prénom</label>
              <input
                id="register-first-name"
                {...register("firstName")}
                autoComplete="given-name"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                placeholder="Votre prénom"
              />
              {errors.firstName?.message && <p className="mt-1 text-sm text-red-600">{errors.firstName.message}</p>}
            </div>

            <div>
              <label htmlFor="register-gender" className="mb-1 block text-sm font-medium text-gray-700">Je suis</label>
              <select
                id="register-gender"
                {...register("gender")}
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
              >
                <option value="">Sélectionner</option>
                <option value="Homme">Homme</option>
                <option value="Femme">Femme</option>
                <option value="Autre">Autre</option>
              </select>
              {errors.gender?.message && <p className="mt-1 text-sm text-red-600">{errors.gender.message}</p>}
            </div>

            <div>
              <label htmlFor="register-user-type" className="mb-1 block text-sm font-medium text-gray-700">Type d’utilisateur</label>
              <select
                id="register-user-type"
                {...register("userType")}
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
              >
                <option value="LOCAL">🇲🇬 Madagascar (local)</option>
                <option value="INTERNATIONAL">🌍 International</option>
              </select>
            </div>

            <div>
              <label htmlFor="register-email" className="mb-1 block text-sm font-medium text-gray-700">Adresse e-mail</label>
              <input
                id="register-email"
                {...register("email")}
                type="email"
                autoComplete="email"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                placeholder="email@exemple.com"
              />
              {errors.email?.message && <p className="mt-1 text-sm text-red-600">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="register-phone" className="mb-1 block text-sm font-medium text-gray-700">Numéro de téléphone</label>
              <input
                id="register-phone"
                {...register("phone")}
                type="tel"
                autoComplete="tel"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                placeholder="+261 34 00 000 00"
              />
              {errors.phone?.message && <p className="mt-1 text-sm text-red-600">{errors.phone.message}</p>}
            </div>

            <div>
              <label htmlFor="register-password" className="mb-1 block text-sm font-medium text-gray-700">Mot de passe</label>
              <input
                id="register-password"
                {...register("password")}
                type="password"
                autoComplete="new-password"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                placeholder="8 caractères minimum"
              />
              {errors.password?.message && <p className="mt-1 text-sm text-red-600">{errors.password.message}</p>}
            </div>

            {globalError && <p role="alert" className="text-sm text-red-600">{globalError}</p>}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 py-3 font-medium text-white transition-all hover:from-rose-600 hover:to-pink-600 disabled:opacity-60"
            >
              {isSubmitting ? "Création…" : "Créer mon compte"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-500">
            Déjà un compte ?{" "}
            <Link href="/connexion" className="font-medium text-rose-600 hover:underline">Se connecter</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
