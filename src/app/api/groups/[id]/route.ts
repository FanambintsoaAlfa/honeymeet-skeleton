import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { NextResponse } from "next/server"

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: "Non autorisé." }, { status: 401 })

  const { id } = await params
  const group = await prisma.interestGroup.findFirst({
    where: { id, isActive: true },
  })
  if (!group) return NextResponse.json({ error: "Groupe introuvable." }, { status: 404 })

  const membership = await prisma.interestGroupMember.upsert({
    where: { groupId_userId: { groupId: id, userId: session.user.id } },
    create: { groupId: id, userId: session.user.id, role: "MEMBER" },
    update: {},
  })

  return NextResponse.json({ joined: true, membershipId: membership.id })
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: "Non autorisé." }, { status: 401 })

  const { id } = await params
  const membership = await prisma.interestGroupMember.findUnique({
    where: { groupId_userId: { groupId: id, userId: session.user.id } },
  })
  if (!membership) return NextResponse.json({ error: "Vous ne faites pas partie de ce groupe." }, { status: 404 })
  if (membership.role === "CREATOR") {
    return NextResponse.json({ error: "Le créateur ne peut pas quitter son propre groupe." }, { status: 409 })
  }

  await prisma.interestGroupMember.delete({
    where: { id: membership.id },
  })
  return NextResponse.json({ joined: false })
}
