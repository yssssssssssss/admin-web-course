import { cookies } from 'next/headers'
import { JWT_COOKIE_NAME, verifyJwt } from './jwt'
import type { SessionUser } from './session'

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(JWT_COOKIE_NAME)?.value
  return token ? verifyJwt(token).user : null
}
