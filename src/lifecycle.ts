import type { Resource } from './types.js'

/** The chosen date is inclusive in the library host's local time. */
export function isExpired(resource: Pick<Resource, 'expiresOn'>, at?: Date) {
  if (!resource.expiresOn) return false
  const now = at ?? new Date()
  const today = [
    String(now.getFullYear()).padStart(4, '0'),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  return resource.expiresOn < today
}

export type Resolution = {
  keep: string
  keepVersion: number
  other: string
  otherVersion: number
  mode: 'merge' | 'prefer'
}

// Keep case, numbers, operators and negations significant. Only suggest a
// review when a superficial change in phrasing leaves applicability intact.
export function duplicateKey(r: Resource) {
  const rule = r.rule
    .normalize('NFC')
    .trim()
    .replace(
      /^(?:请(?:你)?(?=先|把|在|为|用|给|以|将|保留|按|每|写|让|检查|标注|使用|保持|避免|不要)|please\s+)/i,
      '',
    )
    .replace(/[。.]$/, '')
  return JSON.stringify([r.project, r.scope, rule])
}
