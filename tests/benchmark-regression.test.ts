import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { report, type Results } from '../eval/v5/engine.js'
import { corpus, query, type Dataset } from '../eval/v5/metrics.js'
import { regressionFailures } from '../eval/v5/regression.js'

// Exercise the scoring gates independently of the live matcher. All changes
// below are to in-memory predictions, never the archived inputs or labels.
function fixture(suite: 'fresh' | 'corpus') {
  const raw = JSON.parse(readFileSync(new URL('../eval/v5/' + suite + '.json', import.meta.url), 'utf8'))
  const data: Dataset =
    suite === 'fresh' ? { queries: query.array().parse(raw), edits: [] } : corpus.parse(raw)
  const predicted: Results = {
    queries: data.queries.map((q) => [...q.expected]),
    edits: data.edits.map((e) => [...e.expected]),
    composition: data.queries.filter((q) => q.group === 'combo').map((q) => q.expected.slice(0, 1)),
    leaks: 0,
  }
  const score = () => report(data, predicted)
  return { data, predicted, score, failures: () => regressionFailures(suite, score()) }
}

test('a partial paired match counts one hit for the correct domain and one miss for the other', () => {
  const { data, predicted, score } = fixture('corpus')
  const pair = predicted.queries[data.queries.findIndex((q) => q.group === 'combo')]
  const missed = pair.pop()!
  const result = score()
  assert.deepEqual(result.byDomain[pair[0]], { n: 68, total: 68, rate: 1 })
  assert.equal(result.byDomain[missed].n, 67)
  for (const key of ['n', 'total'] as const)
    assert.equal(
      Object.values(result.byDomain).reduce((sum, r) => sum + r[key], 0),
      result.retrieval.recall[key],
    )
})

test('fresh gates catch lost or extra labels even when exact matches remain at 119', () => {
  const { data, predicted, score, failures } = fixture('fresh')
  const pair = predicted.queries[data.queries.findIndex((q) => q.group === 'combo')]
  pair.pop()
  assert.deepEqual(failures(), [])
  pair.push('unrelated')
  assert.equal(score().retrieval.exact.n, 119)
  assert.deepEqual(failures(), ['extra recommendations 1 > 0'])
  pair.length = 0
  assert.equal(score().retrieval.exact.n, 119)
  assert.deepEqual(failures(), ['retrieved 103 < 104'])
})

test('matching an opt-out fails each suite even if another prompt improves', () => {
  for (const suite of ['fresh', 'corpus'] as const) {
    const { data, predicted, failures } = fixture(suite)
    assert.deepEqual(failures(), [])
    predicted.queries[data.queries.findIndex((q) => q.group === 'override')].push('写作')
    assert.match(failures()[0], /^override exact/)
  }
})

test('the first suite rejects fewer matches or spurious edit candidates above study targets', () => {
  const { data, predicted, failures } = fixture('corpus')
  predicted.queries[data.queries.findIndex((q) => q.group === 'control')].push('写作')
  const edits = predicted.edits.filter((e) => e.length === 1)
  edits[0].pop()
  edits[1].pop()
  assert.deepEqual(failures(), [])
  edits[0].push('unrelated')
  assert.deepEqual(failures(), ['extra edit signals 1 > 0'])
  edits[0].pop()
  edits[2].pop()
  assert.deepEqual(failures(), ['edits exact 267 < 268', 'edit signals 297 < 298'])
})
