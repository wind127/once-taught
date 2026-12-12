import { z } from 'zod'

const count = z.number().int().min(0).max(10000).nullable()
const pairs = z
  .array(
    z
      .object({
        id: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
        plain: count,
        guided: count,
      })
      .strict(),
  )
  .min(1)
  .max(10000)
  .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length)

export function pairedTrial(input: unknown) {
  const parsed = pairs.safeParse(input)
  if (!parsed.success) throw Error('请检查试用表。编号必须唯一，纠正次数请填写非负整数，缺失时使用 null。')
  const complete = parsed.data.filter(
    (row): row is { id: string; plain: number; guided: number } => row.plain !== null && row.guided !== null,
  )
  function arm(key: 'plain' | 'guided') {
    const revisited = complete.filter((row) => row[key] > 0).length
    const corrections = complete.reduce((total, row) => total + row[key], 0)
    return { revisited, rate: complete.length ? revisited / complete.length : null, corrections }
  }
  const plain = arm('plain'),
    guided = arm('guided')
  const reduction = (before: number, after: number) => (before ? (before - after) / before : null)
  return {
    complete: complete.length,
    incomplete: parsed.data.length - complete.length,
    plain,
    guided,
    repeatRateReduction: reduction(plain.revisited, guided.revisited),
    correctionCountReduction: reduction(plain.corrections, guided.corrections),
    improved: complete.filter((r) => r.guided < r.plain).length,
    tied: complete.filter((r) => r.guided === r.plain).length,
    worsened: complete.filter((r) => r.guided > r.plain).length,
  }
}
