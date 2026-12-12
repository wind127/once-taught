import { z } from 'zod'
import { domainNames } from '../../src/types.js'
const domain = z.enum(domainNames)
const text = z.string().trim().min(1).max(4000)
export const groups = ['single', 'transfer', 'combo', 'control', 'override'] as const
const edit = z
  .object({
    domain,
    before: text,
    after: text,
    expected: z.array(z.enum(['bullets', 'ordered', 'headings', 'noHype', 'noEmoji', 'plain', 'concise'])),
  })
  .strict()
export const query = z.object({ q: text, expected: z.array(domain), group: z.enum(groups) }).strict()
export const corpus = z
  .object({ queries: query.array().min(900), edits: edit.array().min(240) })
  .strict()
  .superRefine((data, ctx) => {
    const check = (ok: boolean, message: string) => {
      if (!ok) ctx.addIssue({ code: 'custom', message })
    }
    const unique = (x: string[]) => new Set(x).size === x.length
    check(
      unique(data.queries.map((t) => t.q.normalize('NFKC').toLowerCase().replace(/\s+/g, ' '))),
      'Duplicate queries',
    )
    check(unique(data.edits.map((t) => JSON.stringify([t.before, t.after]))), 'Duplicate revision pairs')
    for (const type of groups)
      check(
        data.queries.some((t) => t.group === type),
        'Missing ' + type,
      )
    for (const d of domainNames)
      check(
        data.queries.some((t) => t.expected.includes(d)),
        'Missing ' + d,
      )
    for (const { expected, group } of data.queries) {
      const n = group === 'control' || group === 'override' ? 0 : group === 'combo' ? 2 : 1
      check(expected.length === n && unique(expected), 'Bad query labels')
    }
    for (const { expected } of data.edits) check(unique(expected), 'Duplicate edit labels')
  })
export type Dataset = z.infer<typeof corpus>
export type Row = { expected: string[]; actual: string[] }
export const count = (n: number, total: number) => ({ n, total, rate: total ? n / total : null })
export const exact = ({ expected, actual }: Row) =>
  expected.length === actual.length && expected.every((x) => actual.includes(x))
export function metrics(rows: Row[]) {
  const positives = rows.filter((r) => r.expected.length > 0)
  const negatives = rows.filter((r) => !r.expected.length)
  const hit = rows.reduce((sum, r) => sum + r.expected.filter((x) => r.actual.includes(x)).length, 0)
  return {
    exact: count(rows.filter(exact).length, rows.length),
    positive: count(positives.filter(exact).length, positives.length),
    abstain: count(negatives.filter((r) => !r.actual.length).length, negatives.length),
    precision: count(
      hit,
      rows.reduce((sum, r) => sum + r.actual.length, 0),
    ),
    recall: count(
      hit,
      rows.reduce((sum, r) => sum + r.expected.length, 0),
    ),
    interference: count(
      rows.filter((r) => r.actual.some((x) => !r.expected.includes(x))).length,
      rows.length,
    ),
  }
}
