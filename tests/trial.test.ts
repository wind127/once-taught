import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pairedTrial } from '../src/trial.js'

test('trial separates any rework from number of corrections and uses complete pairs only', () => {
  const result = pairedTrial([
    { id: 'a', plain: 2, guided: 1 },
    { id: 'b', plain: 2, guided: 0 },
    { id: 'c', plain: 0, guided: 0 },
    { id: 'd', plain: 4, guided: null },
  ])
  assert.deepEqual(result, {
    complete: 3,
    incomplete: 1,
    plain: { revisited: 2, rate: 2 / 3, corrections: 4 },
    guided: { revisited: 1, rate: 1 / 3, corrections: 1 },
    repeatRateReduction: 0.5,
    correctionCountReduction: 0.75,
    improved: 2,
    tied: 1,
    worsened: 0,
  })
  const zero = pairedTrial([{ id: 'e', plain: 0, guided: 1 }])
  assert.equal(zero.repeatRateReduction, null)
  assert.equal(zero.correctionCountReduction, null)
  assert.equal(zero.worsened, 1)
  assert.equal(pairedTrial([{ id: 'a', plain: 1, guided: 3 }]).correctionCountReduction, -2)
})

test('an optional audit measures only explicitly reviewed repeats of the same known error', () => {
  const paired = [
    [true, false],
    [true, true],
    [false, false],
    [true, null],
  ].map(([plain, guided], i) => ({
    id: 'k' + i,
    plain: 0,
    guided: 0,
    knownError: { plain, guided },
  }))
  const result = pairedTrial([...paired, { id: 'x', plain: 3, guided: 1 }])
  assert.deepEqual(result.recurrence, {
    complete: 3,
    incomplete: 1,
    plain: 2,
    guided: 1,
    relativeReduction: 0.5,
  })
  assert.equal(result.complete, 5)
  assert.equal(pairedTrial(paired.slice(2)).recurrence?.relativeReduction, null)
  assert.throws(() => pairedTrial([{ ...paired[0], knownError: { plain: 'customer', guided: true } }]))
})

test('trial rejects duplicates and raw material without echoing it', () => {
  const item = { id: 'p', plain: 1, guided: 0 }
  for (const bad of [
    [item, item],
    [{ ...item, prompt: 'sensitive data' }],
    [{ ...item, guided: -1 }],
    [{ ...item, guided: 1.5 }],
    [],
  ]) {
    assert.throws(
      () => pairedTrial(bad),
      (e) => e instanceof Error && !e.message.includes('sensitive data'),
    )
  }
})

test('bundled trial sheet reports no fabricated results and never opens a database', () => {
  const template = 'examples/trial.json'
  const home = '.test-never-create-trial-' + Date.now()
  const expected = pairedTrial(JSON.parse(readFileSync(template, 'utf8')))
  assert.equal(expected.complete, 0)
  assert.equal(expected.incomplete, 14)
  assert.equal(expected.plain.rate, null)
  const result = JSON.parse(
    execFileSync(process.execPath, ['dist/cli.js', 'trial', template, '--home', home], { encoding: 'utf8' }),
  )
  assert.deepEqual(result, expected)
  assert.equal(existsSync(home), false)
})
