import { test } from 'node:test'
import assert from 'node:assert/strict'
import { corpus, failures, learning, retrieval } from '../eval/score.js'
import { Library } from '../src/store.js'
import { readFileSync } from 'node:fs'
import { domainNames } from '../src/types.js'

test('published suites have disjoint prompts, complete task coverage and transfer pairs', () => {
  const prompts = new Set<string>()
  for (const split of ['dev', 'holdout', 'confirmation', 'audit']) {
    const file = new URL('../eval/' + split + '.json', import.meta.url)
    const { resources, queries, learning } = corpus.parse(JSON.parse(readFileSync(file, 'utf8')))
    for (const name of domainNames) assert.ok(resources.some((r) => r.domain === name))
    for (const row of [...queries, ...learning]) {
      const q = row.q.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
      assert.ok(!prompts.has(q), 'Repeated prompt in ' + split)
      prompts.add(q)
    }
    for (const row of learning.filter((r) => r.expected === 'active'))
      assert.ok(queries.some((q) => q.domain === row.domain && q.expected.length))
  }
})

const rows = [
  { domain: '多任务', q: 'a', expected: ['x', 'y'], actual: ['x', 'z'] },
  { domain: '学习', q: 'b', expected: ['y'], actual: ['z', 'y'] },
  { domain: '无关', q: 'c', expected: [], actual: ['y'] },
  { domain: '无关', q: 'd', expected: [], actual: [] },
]
const lessons = [
  { domain: '学习', q: 'e', expected: 'active', actual: 'active', transfer: true },
  { domain: '学习', q: 'f', expected: 'candidate', actual: 'candidate' },
  { domain: '学习', q: 'g', expected: 'ignore', actual: 'active,candidate' },
] as const

test('evaluation uses item recall and includes false deliveries on negatives in precision', () => {
  const m = retrieval(rows)
  assert.deepEqual(m.hit1, { n: 1, total: 2, score: 0.5 })
  assert.deepEqual(m.recall3, { n: 2, total: 3, score: 2 / 3 })
  assert.deepEqual(m.precision3, { n: 2, total: 5, score: 0.4 })
  assert.deepEqual(m.abstain, { n: 1, total: 2, score: 0.5 })
  const l = learning([...lessons])
  assert.equal(l.learn.score, 2 / 3)
  assert.equal(l.noPromotion.score, 0.5)
  assert.deepEqual(l.transfer, { n: 1, total: 1, score: 1 })
  assert.ok(failures({ ...m, ...l }).includes('noPromotion'))
  const perfect = {
    ...retrieval(rows.map((r) => ({ ...r, actual: r.expected }))),
    ...learning(lessons.map((r) => ({ ...r, actual: r.expected }))),
  }
  assert.deepEqual(failures(perfect), [])
  assert.deepEqual(
    failures({
      ...perfect,
      ...learning(lessons.map((r) => ({ ...r, actual: r.expected, transfer: undefined }))),
    }),
    ['transfer'],
  )
})

test('bad or ambiguous benchmark labels fail validation before scoring', () => {
  const resources = ['x', 'y'].map((id) => ({ id, domain: '任务', rule: '示例', title: id, tags: [] }))
  const queries = rows.map(({ actual, ...r }) => r)
  const learning = lessons.map(({ q, expected, domain }) => ({ q, expected, domain }))
  const valid = { resources, queries, learning }
  corpus.parse(valid)
  for (const change of [
    { queries: [...queries, queries[0]] },
    { queries: queries.slice(0, 2) },
    { resources: [...resources, resources[0]] },
    { learning: learning.slice(0, 2) },
    { queries: [...queries, { q: 'bad', domain: '任务', expected: ['missing'] }] },
    { queries: [...queries, { q: 'bad', domain: '任务', expected: ['x', 'x'] }] },
  ])
    assert.equal(corpus.safeParse({ ...valid, ...change }).success, false)
})

test('different thresholds, operators and case-sensitive identifiers must not corroborate one another', (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  const rules = ['阈值为 1.5', '阈值为 15', 'x != y', 'x = y', '调用 parseID', '调用 parseId']
  for (const rule of rules) {
    const item = lib.observe(
      {
        title: rule,
        rule,
        tags: [],
        scope: 'project',
        signal: 'correction',
        domains: ['编程'],
        kind: 'lesson',
      },
      'a',
      rule,
      'codex',
    )
    assert.equal(item.status, 'candidate')
    assert.equal(item.confirmations, 1)
  }
  assert.equal(lib.list().length, rules.length)
})
