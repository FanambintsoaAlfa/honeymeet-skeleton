import { createHmac, randomInt, timingSafeEqual } from "node:crypto"
import { prisma } from "@/lib/prisma"

export type ContactChannel = "EMAIL" | "PHONE"

const CODE_TTL_MS = 10 * 60 * 1000
const RESEND_DELAY_MS = 60 * 1000
const MAX_SENDS_PER_HOUR = 3
const MAX_ATTEMPTS = 5

export class VerificationError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
  }
}

export function isPhoneOtpEnabled(): boolean {
  return process.env.PHONE_OTP_ENABLED?.trim().toLowerCase() === "true"
}

function getOtpSecret(): string {
  const secret = process.env.OTP_HMAC_SECRET?.trim()
  if (!secret || secret.length < 32) {
    throw new VerificationError("La vérification n’est pas encore configurée.", 503)
  }
  return secret
}

function hashCode(userId: string, channel: ContactChannel, code: string): Buffer {
  return createHmac("sha256", getOtpSecret())
    .update(`${userId}:${channel}:${code}`)
    .digest()
}

async function deliverEmailCode(destination: string, code: string): Promise<void> {
  const apiKey = process.env.BREVO_API_KEY?.trim()
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim()
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || "HoneyMeet"
  if (!apiKey || !senderEmail) {
    throw new VerificationError("L’envoi des e-mails de vérification n’est pas configuré.", 503)
  }

  let response: Response
  try {
    response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": apiKey,
        "content-type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: destination }],
        subject: "Votre code de vérification HoneyMeet",
        textContent: `Votre code de vérification HoneyMeet est ${code}. Il expire dans 10 minutes.`,
      }),
    })
  } catch {
    throw new VerificationError("L’e-mail de vérification n’a pas pu être envoyé.", 502)
  }
  if (!response.ok) {
    throw new VerificationError("L’e-mail de vérification n’a pas pu être envoyé.", 502)
  }
}

async function deliverPhoneCode(destination: string, code: string): Promise<void> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim()
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim()
  const from = process.env.TWILIO_FROM?.trim()
  const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim()
  if (!accountSid || !authToken || (!from && !messagingServiceSid)) {
    throw new VerificationError("L’envoi des SMS de vérification n’est pas configuré.", 503)
  }

  const form = new URLSearchParams({
    To: destination,
    Body: `Votre code de vérification HoneyMeet est ${code}. Il expire dans 10 minutes.`,
  })
  if (messagingServiceSid) form.set("MessagingServiceSid", messagingServiceSid)
  else if (from) form.set("From", from)

  let response: Response
  try {
    response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
          "content-type": "application/x-www-form-urlencoded",
        },
        signal: AbortSignal.timeout(10000),
        body: form,
      }
    )
  } catch {
    throw new VerificationError("Le SMS de vérification n’a pas pu être envoyé.", 502)
  }
  if (!response.ok) {
    throw new VerificationError("Le SMS de vérification n’a pas pu être envoyé.", 502)
  }
}

export async function sendContactVerificationCode(
  userId: string,
  channel: ContactChannel,
  destination: string
): Promise<void> {
  if (channel === "PHONE" && !isPhoneOtpEnabled()) {
    throw new VerificationError("La vérification par SMS est temporairement indisponible.", 503)
  }

  const now = new Date()
  const recent = await prisma.contactVerificationCode.findFirst({
    where: {
      channel,
      createdAt: { gte: new Date(now.getTime() - RESEND_DELAY_MS) },
      OR: [{ userId }, { destination }],
    },
    select: { id: true },
  })
  if (recent) {
    throw new VerificationError("Veuillez patienter une minute avant de demander un nouveau code.", 429)
  }

  const sendsInLastHour = await prisma.contactVerificationCode.count({
    where: {
      channel,
      createdAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) },
      OR: [{ userId }, { destination }],
    },
  })
  if (sendsInLastHour >= MAX_SENDS_PER_HOUR) {
    throw new VerificationError("Limite d’envoi atteinte. Réessayez dans une heure.", 429)
  }

  const code = randomInt(100000, 1000000).toString()
  await prisma.contactVerificationCode.create({
    data: {
      userId,
      channel,
      destination,
      codeHash: hashCode(userId, channel, code).toString("hex"),
      expiresAt: new Date(now.getTime() + CODE_TTL_MS),
    },
  })

  if (channel === "EMAIL") await deliverEmailCode(destination, code)
  else await deliverPhoneCode(destination, code)
}

export function isVerificationCodeValid(
  userId: string,
  channel: ContactChannel,
  code: string,
  storedHash: string
): boolean {
  const actual = hashCode(userId, channel, code)
  const expected = Buffer.from(storedHash, "hex")
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export const verificationLimits = { maxAttempts: MAX_ATTEMPTS }
