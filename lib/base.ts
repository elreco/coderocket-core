import { createHash } from 'node:crypto'
export class Problem extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message)
  }
}
export function ensure(v: unknown, message: string, status = 400): asserts v {
  if (!v) throw new Problem(message, status)
}
export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
