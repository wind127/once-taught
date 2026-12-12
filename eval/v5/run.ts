import { archived } from './archived.js'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { mock } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { fingerprint } from '../ab/experiment.js'
import { evaluate, report, type Engine, type Results } from './engine.js'
import { corpus, exact } from './metrics.js'
import { simulate } from './scenarios.js'
import { regressionFailures } from './regression.js'
import { Library } from '../../src/store.js'
import { discover } from '../../src/discover.js'

const frozen = '4116d9d7ad7fb9e3f7c5e00390b8e23befcd2ab9'
const folder = fileURLToPath(new URL('.', import.meta.url))
const read = (file: string) => JSON.parse(readFileSync(join(folder, file + '.json'), 'utf8'))
const { values } = parseArgs({
  options: {
    first: { type: 'boolean' },
    verify: { type: 'boolean' },
    strict: { type: 'boolean' },
    details: { type: 'boolean' },
    json: { type: 'boolean' },
    report: { type: 'boolean' },
  },
})
const data = corpus.parse(read('corpus'))
const hash = fingerprint(data)
const fixed = () => mock.timers.enable({ apis: ['Date'], now: 1700000000000 })
function test(engine: Engine) {
  fixed()
  try {
    return evaluate(engine, data)
  } finally {
    mock.timers.reset()
  }
}
const replay = () => archived('first', test)
if (values.first) {
  const predictions = await replay()
  writeFileSync(join(folder, 'first.json'), JSON.stringify({ frozen, hash, predictions }) + '\n', {
    flag: 'wx',
  })
}
const original: { frozen: string; hash: string; predictions: Results } = read('first')
if (original.hash !== hash || original.frozen !== frozen) throw Error('Unexpected corpus or frozen version')
if (values.verify && fingerprint(await replay()) !== fingerprint(original.predictions))
  throw Error('Frozen run mismatch')
const first = report(data, original.predictions)
const current = test({ Library, discover })
const result = report(data, current)
if (values.details) {
  for (const section of ['queries', 'edits'] as const) {
    const items = data[section]
    items.forEach((item, i) => {
      const actual = current[section][i]
      if (!exact({ actual, expected: item.expected }))
        console.log(JSON.stringify({ section, i, ...item, actual }))
    })
  }
}
fixed()
const sim = simulate()
mock.timers.reset()
const { transfer, arms } = sim
const checks = {
  precision: (result.retrieval.precision.rate ?? 0) >= 0.95,
  interference: (result.retrieval.interference.rate ?? 1) <= 0.03,
  transfer: (result.groups.transfer.exact.rate ?? 0) >= 0.85,
  edits: (result.edits.exact.rate ?? 0) >= 0.9,
  positive: (result.edits.positive.rate ?? 0) >= 0.8,
  privacy: result.leaks === 0 && transfer.foreign === 0,
}
const sound =
  checks.privacy &&
  transfer.same === transfer.pairs &&
  transfer.migrated === transfer.pairs &&
  Object.values(arms).every((rows) => rows.every((row) => row.stale === 0)) &&
  arms.both.every((w, i) => w.first.n > arms.none[i].first.n && w.afterTwoExposures.rate === 1) &&
  result.retrieval.exact.n >= first.retrieval.exact.n &&
  result.edits.exact.n >= first.edits.exact.n &&
  result.groups.combo.recall.n >= result.singleSlot.recall.n
export const results = {
  hash,
  sizes: [data.queries.length, data.edits.length],
  first,
  result,
  sim,
  checks,
  sound,
}
if (values.report) {
  const { markdown } = await import('./summary.js')
  writeFileSync(join(folder, '../../docs/benchmark-v5.md'), markdown(results))
}
if (values.json) console.log(JSON.stringify(results, null, 2))
else {
  for (const [label, r] of [
    ['First', first],
    ['Current', result],
  ] as const)
    console.log(
      label,
      JSON.stringify({
        queries: r.retrieval,
        transfer: r.groups.transfer.exact,
        edits: r.edits,
        leaks: r.leaks,
      }),
    )
  console.log({ transfer, checks, sound })
}
const failures = values.strict ? regressionFailures('corpus', result) : []
if (failures.length) console.error('v0.5.0 regression:', failures.join(', '))
if (!sound || failures.length || (values.strict && !Object.values(checks).every(Boolean)))
  process.exitCode = 1
