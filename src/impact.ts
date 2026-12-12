import type { Activity, Counts, Impact, Summary } from './types.js'

const counts = (): Counts => ({ delivered: 0, helpful: 0, unhelpful: 0, corrected: 0, unchanged: 0 })

function increment(bucket: Counts, event: Activity) {
  bucket.delivered++
  if (typeof event.helpful === 'boolean') bucket[event.helpful ? 'helpful' : 'unhelpful']++
  if (typeof event.corrected === 'boolean') bucket[event.corrected ? 'corrected' : 'unchanged']++
}

function add(map: Map<string, Counts>, domain: string, event: Activity) {
  const bucket = map.get(domain) ?? counts()
  increment(bucket, event)
  map.set(domain, bucket)
}

function windowStats() {
  const total = counts()
  const domains = new Map<string, Counts>()
  const current = new Map<string, Map<string, Counts>>()
  return {
    accept(event: Activity) {
      const domain = event.domain || '未分类'
      increment(total, event)
      add(domains, domain, event)
      // Retain history in totals, but only suggest reviewing active, current methods.
      if (event.outdated) return
      const byDomain = current.get(event.resourceId) ?? new Map<string, Counts>()
      add(byDomain, domain, event)
      current.set(event.resourceId, byDomain)
    },
    summarize(): Summary {
      const review: Summary['review'] = []
      for (const [resourceId, byDomain] of current) {
        for (const [domain, c] of byDomain) {
          const negative = c.unhelpful >= 2 && c.unhelpful > c.helpful
          const revision = c.corrected >= 2 && c.corrected > c.unchanged
          if (!negative && !revision) continue
          const mixed =
            domain !== '未分类' &&
            [...byDomain].some(
              ([name, other]) =>
                name !== domain && name !== '未分类' && other.helpful >= 2 && other.helpful > other.unhelpful,
            )
          review.push({
            resourceId,
            domain,
            ...c,
            reason: mixed ? 'mixed' : negative ? 'negative' : 'correction',
          })
        }
      }
      return {
        ...total,
        domains: [...domains]
          .map(([domain, c]) => ({ domain, ...c }))
          .sort((a, b) => b.delivered - a.delivered),
        review: review.sort((a, b) => b.unhelpful + b.corrected - a.unhelpful - a.corrected),
      }
    },
  }
}

// One unit is one delivery of one method. Never infer an outcome from silence.
export function impact(events: Iterable<Activity>, now = Date.now()): Impact {
  const all = windowStats(),
    week = windowStats(),
    fortnight = windowStats()
  for (const event of events) {
    if (event.type !== 'reuse') continue
    all.accept(event)
    const elapsed = now - Date.parse(event.time)
    if (elapsed >= 0 && elapsed < 14 * 86400000) fortnight.accept(event)
    if (elapsed >= 0 && elapsed < 7 * 86400000) week.accept(event)
  }
  return { all: all.summarize(), week: week.summarize(), fortnight: fortnight.summarize() }
}
