import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/server-session'

export async function GET() {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ user: null })
  }
  return NextResponse.json({ user: session })
}