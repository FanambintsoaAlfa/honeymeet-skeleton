export function getUniqueContactField(error: unknown): "email" | "phone" | undefined {
  if (typeof error !== "object" || error === null || !("meta" in error)) return undefined
  const meta = error.meta
  if (typeof meta !== "object" || meta === null || !("target" in meta)) return undefined

  const target = meta.target
  if (Array.isArray(target)) {
    if (target.includes("email")) return "email"
    if (target.includes("phone")) return "phone"
  } else if (typeof target === "string") {
    if (target.includes("email")) return "email"
    if (target.includes("phone")) return "phone"
  }
  return undefined
}
