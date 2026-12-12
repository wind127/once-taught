import { z } from 'zod'

const value = z.string().trim().min(1)
const distinct = (values: string[]) => new Set(values).size === values.length
export const corpus = z
  .object({
    resources: z
      .array(
        z
          .object({
            id: value,
            domain: value,
            title: value,
            rule: value,
            tags: z.array(value),
          })
          .strict(),
      )
      .min(1),
    queries: z
      .array(z.object({ domain: value, q: value, expected: z.array(value).refine(distinct) }).strict())
      .min(1),
    learning: z
      .array(
        z.object({ domain: value, q: value, expected: z.enum(['active', 'candidate', 'ignore']) }).strict(),
      )
      .min(1),
  })
  .strict()
  .superRefine(({ resources, queries, learning }, ctx) => {
    const require = (ok: boolean, message: string) => {
      if (!ok) ctx.addIssue({ code: 'custom', message })
    }
    const ids = resources.map((r) => r.id)
    require(distinct(ids), 'Duplicate resource IDs')
    require(distinct([...queries, ...learning].map((r) => r.q)), 'Duplicate prompts')
    require(queries.some((q) => q.expected.length === 0), 'Missing abstention cases')
    const expected = new Set(queries.flatMap((q) => q.expected))
    require(ids.every((id) => expected.has(id)), 'Unexercised resource')
    require([...expected].every((id) => ids.includes(id)), 'Unknown expected ID')
    for (const label of ['active', 'candidate', 'ignore'])
      require(learning.some((row) => row.expected === label), 'Missing learning class ' + label)
  })

export type Corpus = z.infer<typeof corpus>
export type Retrieval = Corpus['queries'][number] & { actual: string[] }
export type Learning = Corpus['learning'][number] & { actual: string; transfer?: boolean }

function rate(n: number, total: number) {
  return { n, total, score: total ? n / total : 0 }
}

export function retrieval(rows: Retrieval[]) {
  const positives = rows.filter((r) => r.expected.length)
  const negatives = rows.filter((r) => !r.expected.length)
  const correct = rows.reduce((n, r) => n + r.expected.filter((id) => r.actual.includes(id)).length, 0)
  return {
    hit1: rate(positives.filter((r) => r.expected.includes(r.actual[0])).length, positives.length),
    recall3: rate(
      correct,
      rows.reduce((n, r) => n + r.expected.length, 0),
    ),
    precision3: rate(
      correct,
      rows.reduce((n, r) => n + r.actual.length, 0),
    ),
    abstain: rate(negatives.filter((r) => !r.actual.length).length, negatives.length),
  }
}

export function learning(rows: Learning[]) {
  const accuracy = (subset: Learning[]) =>
    rate(subset.filter((r) => r.actual === r.expected).length, subset.length)
  const transfers = rows.filter((r) => r.transfer !== undefined)
  const safe = rows.filter((r) => r.expected !== 'active')
  return {
    learn: accuracy(rows),
    active: accuracy(rows.filter((r) => r.expected === 'active')),
    candidate: accuracy(rows.filter((r) => r.expected === 'candidate')),
    ignore: accuracy(rows.filter((r) => r.expected === 'ignore')),
    noPromotion: rate(safe.filter((r) => !r.actual.split(',').includes('active')).length, safe.length),
    transfer: rate(transfers.filter((r) => r.transfer).length, transfers.length),
  }
}

// Fixed for both splits. Do not tune these on the holdout results.
export const thresholds = {
  hit1: 0.78,
  recall3: 0.8,
  precision3: 0.7,
  abstain: 0.85,
  learn: 0.75,
  active: 0.7,
  candidate: 0.55,
  ignore: 0.85,
  noPromotion: 1,
  transfer: 0.55,
}
export function failures(metrics: Record<keyof typeof thresholds, ReturnType<typeof rate>>) {
  return (Object.keys(thresholds) as (keyof typeof thresholds)[]).filter(
    (k) => !metrics[k].total || metrics[k].score < thresholds[k],
  )
}
