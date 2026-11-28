import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const prefix = 'scrypt-v1$'

export async function hashPassword(input: string) {
  const salt = randomBytes(16).toString('hex')
  const digest = await derive(input, salt, 64) as Buffer
  return prefix + salt + '$' + digest.toString('hex')
}

export function isHashedPassword(value: string) {
  return /^scrypt-v1\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(value)
}

export async function matchesPassword(input: string, stored: string | null) {
  if (!stored) return false
  if (!isHashedPassword(stored)) {
    const digest = (s: string) => createHash('sha256').update(s).digest()
    return timingSafeEqual(digest(input), digest(stored))
  }
  const [, salt, expected] = stored.split('$')
  const actual = await derive(input, salt, 64) as Buffer
  return timingSafeEqual(actual, Buffer.from(expected, 'hex'))
}
