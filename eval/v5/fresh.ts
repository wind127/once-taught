import { readFileSync, writeFileSync } from 'node:fs'
import { mock } from 'node:test'
import { parseArgs } from 'node:util'
import { Library } from '../../src/store.js'
import { discover } from '../../src/discover.js'
import { fingerprint } from '../ab/experiment.js'
import { query, groups, exact } from './metrics.js'
import { evaluate, report } from './engine.js'
import { archived } from './archived.js'
import { regressionFailures } from './regression.js'

const { values } = parseArgs({
  options: {
    first: { type: 'boolean' },
    verify: { type: 'boolean' },
    strict: { type: 'boolean' },
  },
})
const read = (name: string) => JSON.parse(readFileSync(new URL(name + '.json', import.meta.url), 'utf8'))
const queries = query.array().length(120).parse(read('fresh'))
const seen = new Set<string>(
  query
    .array()
    .parse(read('corpus').queries)
    .map((t) => t.q.toLowerCase()),
)
for (const t of queries) {
  if (seen.has(t.q.toLowerCase())) throw Error('Duplicate validation prompt')
  seen.add(t.q.toLowerCase())
  const n = t.group === 'control' || t.group === 'override' ? 0 : t.group === 'combo' ? 2 : 1
  if (t.expected.length !== n || new Set(t.expected).size !== n) throw Error('Bad validation labels')
}
for (const [i, k] of groups.entries())
  if (queries.filter((q) => q.group === k).length !== [45, 30, 15, 15, 15][i]) throw Error('Unexpected split')
const data = { queries, edits: [] }
mock.timers.enable({ apis: ['Date'], now: 1700000000000 })
const live = evaluate({ Library, discover }, data)
mock.timers.reset()
const evidence = { hash: fingerprint(data), live }
if (values.first)
  writeFileSync(new URL('validation.json', import.meta.url), JSON.stringify(evidence) + '\n', { flag: 'wx' })
const record = read('validation')
if (values.verify) {
  mock.timers.enable({ apis: ['Date'], now: 1700000000000 })
  const checked = await archived('fresh', (engine) => evaluate(engine, data))
  mock.timers.reset()
  if (fingerprint(checked) !== fingerprint(record.live)) throw Error('Archived validation differs')
}
if (record.hash !== evidence.hash) throw Error('Validation inputs changed')
const initial = report(data, record.live)
const result = report(data, live)
const errors = queries.flatMap((q, i) =>
  exact({ expected: q.expected, actual: live.queries[i] }) ? [] : [{ ...q, actual: live.queries[i] }],
)
console.log(
  JSON.stringify(
    {
      initial: initial.retrieval,
      initialGroups: Object.fromEntries(groups.map((k) => [k, initial.groups[k].exact])),
      retrieval: result.retrieval,
      groups: Object.fromEntries(groups.map((k) => [k, result.groups[k].exact])),
      leaks: result.leaks,
      errors,
    },
    null,
    2,
  ),
)
const failures = values.strict ? regressionFailures('fresh', result) : []
if (failures.length) console.error('v0.5.0 regression:', failures.join(', '))
if (
  failures.length ||
  result.leaks !== 0 ||
  result.retrieval.exact.n < initial.retrieval.exact.n ||
  result.groups.override.exact.n < initial.groups.override.exact.n
)
  process.exitCode = 1
