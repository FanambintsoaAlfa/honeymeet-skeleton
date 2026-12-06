import { PrismaClient } from "@prisma/client"
import { parsePhoneNumberFromString } from "libphonenumber-js"

const prisma = new PrismaClient()

function findDuplicateGroups(entries) {
  const grouped = new Map()
  for (const [userId, normalizedValue] of entries) {
    const userIds = grouped.get(normalizedValue) ?? []
    userIds.push(userId)
    grouped.set(normalizedValue, userIds)
  }
  return [...grouped.values()].filter((userIds) => userIds.length > 1)
}

try {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, phone: true },
  })

  const emailDuplicates = findDuplicateGroups(
    users.filter((user) => user.email)
      .map((user) => [user.id, user.email.trim().toLowerCase()])
  )

  const invalidPhoneIds = []
  const phoneEntries = users.flatMap((user) => {
    if (!user.phone) return []
    const parsedPhone = parsePhoneNumberFromString(user.phone, "MG")
    if (!parsedPhone?.isValid()) {
      invalidPhoneIds.push(user.id)
      return []
    }
    return [[user.id, parsedPhone.number]]
  })
  const phoneDuplicates = findDuplicateGroups(phoneEntries)

  console.log(`Comptes analysés : ${users.length}`)
  console.log(`Groupes d’e-mails en doublon : ${emailDuplicates.length}`)
  emailDuplicates.forEach((ids) => console.log(`  IDs concernés : ${ids.join(", ")}`))
  console.log(`Groupes de téléphones E.164 en doublon : ${phoneDuplicates.length}`)
  phoneDuplicates.forEach((ids) => console.log(`  IDs concernés : ${ids.join(", ")}`))
  console.log(`Téléphones invalides à vérifier : ${invalidPhoneIds.length}`)
  invalidPhoneIds.forEach((id) => console.log(`  ID concerné : ${id}`))
  console.log("Aucune donnée n’a été modifiée ni supprimée.")

  if (emailDuplicates.length || phoneDuplicates.length || invalidPhoneIds.length) {
    process.exitCode = 1
  }
} catch (error) {
  console.error("Échec du contrôle des doublons d’identifiants.")
  if (error instanceof Error) console.error(error.message)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
