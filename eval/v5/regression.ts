import type { report } from './engine.js'
import type { count } from './metrics.js'

// These floors describe the published v0.5.0 regression runs. Never use them
// to score the original unseen predictions or replace the study's targets.
const floors = {
  corpus: { single: 420, transfer: 240, combo: 180, control: 119, override: 180 },
  fresh: { single: 45, transfer: 30, combo: 14, control: 15, override: 15 },
}

export function regressionFailures(suite: keyof typeof floors, result: ReturnType<typeof report>) {
  const failed: string[] = []
  function minimum(label: string, actual: number, required: number) {
    if (actual < required) failed.push(label + ' ' + actual + ' < ' + required)
  }
  function extras(label: string, precision: ReturnType<typeof count>, allowed: number) {
    const n = precision.total - precision.n
    if (n > allowed) failed.push(label + ' ' + n + ' > ' + allowed)
  }
  for (const [group, required] of Object.entries(floors[suite]))
    minimum(group + ' exact', result.groups[group].exact.n, required)
  // An already imperfect request can lose a second hit or gain a wrong
  // recommendation without changing the number of exact matches.
  minimum('retrieved', result.retrieval.recall.n, suite === 'fresh' ? 104 : 1020)
  extras('extra recommendations', result.retrieval.precision, suite === 'fresh' ? 0 : 1)
  if (suite === 'corpus') {
    minimum('edits exact', result.edits.exact.n, 268)
    minimum('edit signals', result.edits.recall.n, 298)
    extras('extra edit signals', result.edits.precision, 0)
  }
  return failed
}
