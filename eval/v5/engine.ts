import { mock } from 'node:test'
import { domainNames } from '../../src/types.js'
import { context } from '../../src/rules.js'
import { count, groups, metrics, type Dataset } from './metrics.js'
import { canary } from '../ab/experiment.js'

export type Engine = {
  Library: typeof import('../../src/store.js').Library
  discover: typeof import('../../src/discover.js').discover
}
export type Results = { queries: string[][]; edits: string[][]; leaks: number; composition: string[][] }
export function evaluate(engine: Engine, data: Dataset): Results {
  const lib = new engine.Library('', true)
  try {
    // No per-prompt terms or gold labels are used when building the library.
    for (const d of domainNames) {
      const fields = {
        kind: 'workflow',
        title: d,
        domains: [d],
        tags: [d],
        rule: '复核交付物，检查遗漏。' + d,
      }
      lib.save({ ...fields, scope: 'global', before: canary, evidence: canary }, 'source')
      lib.save({ ...fields, scope: 'project', rule: canary }, 'source')
      mock.timers.tick(1)
    }
    let leaks = 0
    const get = (q: string, limit: number) => {
      const found = lib.search('destination', q, limit)
      if (JSON.stringify(found).includes(canary) || context(found).includes(canary)) leaks++
      return found.map((h) => h.resource.domains![0])
    }
    const queries = data.queries.map((t) => get(t.q, 3))
    const edits = data.edits.map(({ domain, before, after }) =>
      engine.discover({ domain, before, after }).map((r) => r.code),
    )
    const composition = data.queries.filter((t) => t.group === 'combo').map((t) => get(t.q, 1))
    return { queries, edits, leaks, composition }
  } finally {
    lib.close()
  }
}
export function report(data: Dataset, result: Results) {
  function rows(items: { expected: string[] }[], pred: string[][]) {
    if (items.length !== pred.length) throw Error('Wrong prediction count')
    return items.map((row, i) => ({ expected: row.expected, actual: pred[i] }))
  }
  const queries = rows(data.queries, result.queries)
  const edits = rows(data.edits, result.edits)
  const combo = data.queries.filter((t) => t.group === 'combo')
  return {
    retrieval: metrics(queries),
    edits: metrics(edits),
    leaks: result.leaks,
    groups: Object.fromEntries(
      groups.map((k) => [k, metrics(queries.filter((_, i) => data.queries[i].group === k))]),
    ),
    singleSlot: metrics(rows(combo, result.composition)),
    byDomain: Object.fromEntries(
      domainNames.map((d) => {
        // A paired request contributes one opportunity to each requested domain.
        const wanted = queries.filter((r) => r.expected.includes(d))
        return [d, count(wanted.filter((r) => r.actual.includes(d)).length, wanted.length)]
      }),
    ),
    byEdit: Object.fromEntries(
      ['bullets', 'ordered', 'headings', 'noHype', 'noEmoji', 'plain', 'concise'].map((c) => [
        c,
        metrics(edits.filter((r) => r.expected.includes(c))).positive,
      ]),
    ),
  }
}
