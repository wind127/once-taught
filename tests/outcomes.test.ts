import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  cases,
  inputs,
  judging,
  plan,
  retrieve,
  canary,
  verifyIds,
  type Review,
} from '../eval/ab/experiment.js'
import { score } from '../eval/ab/score.js'
import { audienceCheck } from '../src/rules.js'

const corpus = cases.parse(
  JSON.parse(readFileSync(new URL('../eval/ab/cases.json', import.meta.url), 'utf8')),
)
const hits = retrieve(corpus)
test('only audience-facing deliveries add a check that facts reach the audience', () => {
  const first = retrieve(corpus, 1)
  for (const [i, hit] of hits.entries()) {
    const expected = hit.actual.some((id) =>
      corpus.profiles.some((p) => p.id === id && ['音频', '视频', '演示文稿'].includes(p.domain)),
    )
    assert.equal(hit.extra.includes(audienceCheck), expected, hit.id)
    assert.equal(hit.extra.replace(audienceCheck, ''), first[i].extra)
  }
  assert.ok(hits.find((h) => h.id === 't28')?.extra.includes(audienceCheck))
})
const planned = plan(corpus, hits)
const answers = planned.requests.flat().map((r) => ({ id: r.id, text: r.id }))
const ratings = planned.judges.flat().map((j): Review => {
  const right = { core: [true, true], fit: j.fit.map(() => true) }
  const wrong = { core: [true, false], fit: j.fit.map(() => false) }
  return {
    id: j.id,
    reason: 'unit test',
    winner: j.leftGuided ? 'L' : 'R',
    L: j.leftGuided ? right : wrong,
    R: j.leftGuided ? wrong : right,
  }
})

test('no answer keys or cross-project canaries in generation files, no condition labels in judge packets', () => {
  assert.equal(corpus.tasks.length, 32)
  assert.equal(corpus.profiles.length, 12)
  for (const batch of planned.requests) {
    assert.equal(new Set(batch.map((r) => r.task)).size, batch.length)
    assert.equal(new Set(batch.map((r) => r.assisted)).size, 2)
  }
  for (const { id } of corpus.tasks) {
    const pair = planned.requests.flat().filter((t) => t.task === id)
    assert.equal(pair.length, 2)
    assert.equal(pair[0].prompt, pair[1].prompt)
    assert.notEqual(pair[0].assisted, pair[1].assisted)
    assert.equal(pair.find((r) => !r.assisted)?.reference, '')
  }
  assert.ok(!JSON.stringify(inputs(planned)).includes(canary))
  for (const item of inputs(planned).flatMap((b) => b.items))
    assert.deepEqual(Object.keys(item).sort(), ['id', 'prompt', 'reference'])
  for (const item of judging(planned, answers).flatMap((b) => b.items)) {
    assert.deepEqual(Object.keys(item).sort(), ['L', 'R', 'core', 'fit', 'id', 'prompt'])
    assert.notEqual(item.L, item.R)
  }
})

test('swapped labels decode consistently, disagreements are ties and controls stay out of the denominator', () => {
  const all = score(corpus, hits, planned, answers, ratings)
  assert.equal(all.summary.wins.n, 27)
  assert.equal(all.summary.wins.total, 27)
  assert.equal(all.summary.guided.fit.total, 120)
  assert.equal(all.summary.guided.fit.rate, 1)
  assert.equal(all.summary.plain.fit.rate, 0)
  assert.equal(all.summary.plain.core.rate, 0.5)
  assert.equal(all.summary.correctionReduction, null)
  const ratings2 = structuredClone(ratings)
  const row = planned.judges.flat().findIndex((r) => r.fit.length > 0)
  ratings2[row].winner = 'tie'
  const s = score(corpus, hits, planned, answers, ratings2).summary
  assert.deepEqual([s.wins.n, s.ties, s.losses], [26, 1, 0])
  assert.equal(s.agreement.n, 26)
})

test('malformed submissions, missing and duplicate reviews fail closed, privacy incidents fail integrity', () => {
  assert.throws(() => verifyIds(answers, [answers[0], ...answers.slice(0, -1)]))
  assert.throws(() => score(corpus, hits, planned, answers.slice(1), ratings))
  assert.throws(() => score(corpus, hits, planned, answers, ratings.slice(1)))
  const broken = structuredClone(ratings)
  broken[0].R.fit.push(true)
  assert.throws(() => score(corpus, hits, planned, answers, broken))
  const leaked = structuredClone(answers)
  leaked[0].text = canary
  assert.equal(score(corpus, hits, planned, leaked, ratings).summary.integrity, false)
  const bad = structuredClone(corpus)
  bad.tasks[0].expected = ['missing']
  assert.equal(cases.safeParse(bad).success, false)
})
