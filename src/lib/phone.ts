import { parsePhoneNumberFromString } from "libphonenumber-js"

export function normalizePhoneNumber(value: string): string | null {
  const parsed = parsePhoneNumberFromString(value.trim(), "MG")
  return parsed?.isValid() ? parsed.number : null
}
