import crypto from 'crypto'

export const hashPassword = (input: string) => {
  return crypto.createHash('sha256').update(input).digest('hex')
}
