import { NextResponse } from "next/server"

export async function POST() {
  return NextResponse.json(
    { error: "Les paiements Mobile Money passent désormais par le lien de paiement PAPI." },
    { status: 410 }
  )
}
