import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { mock } from 'node:test'
import { Library, canonical } from '../../src/store.js'
import { context } from '../../src/rules.js'
import { discover } from '../../src/discover.js'
import {
  canary,
  instruction,
  rubric,
  plan,
  fingerprint,
  judging,
  verifyIds,
  answer,
  review,
  type Corpus,
  type Retrieval,
} from '../ab/experiment.js'
import { score, casebook } from '../ab/score.js'

const root = fileURLToPath(new URL('.', import.meta.url))
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { dir: { type: 'string' }, json: { type: 'boolean' } },
})
const command = positionals[0] ?? 'score'
if (positionals.length > 1 || !['prepare', 'blind', 'score', 'report'].includes(command))
  throw Error('Use prepare, blind, score or report')
const record = join(root, 'record')
const dir = values.dir ? resolve(values.dir) : record
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
const get = (file: string) => read(join(dir, file + '.json'))
function write(file: string, x: unknown) {
  if (dir === record) throw Error('Choose a fresh --dir')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, file + '.json'), JSON.stringify(x, null, 2) + '\n', { flag: 'wx' })
}
const text = z.string().min(1)
const cases = z
  .object({
    edits: z.array(z.tuple([text, text, text, text, text, text])).length(12),
    requests: z.array(z.tuple([text, text, text]).rest(z.number().int().min(0).max(11))).length(16),
  })
  .parse(read(join(root, 'tasks.json')))
mock.timers.enable({ apis: ['Date'], now: 1700000000000 })
const lib = new Library('', true)
const project = canonical('docs')
const foreign = canonical('examples')
const ids = new Map<string, string>()
const profiles = cases.edits.map(([domain, before, after, label, first, second], i) => {
  mock.timers.tick(1)
  const input = { domain, before, after }
  const codes = discover(input).map((row) => row.code)
  const saved = lib.collect(input, project, 'draft-' + i, 'codex')
  const id = 'p' + (i + 1)
  for (const candidate of saved) {
    if (
      candidate.status !== 'candidate' ||
      candidate.before ||
      candidate.after ||
      candidate.scope !== 'project'
    )
      throw Error('Unsafe promotion')
    // A simulated reviewer accepts every candidate without editing its text.
    const active = lib.save(candidate, project, candidate.id, 'active', candidate.version)
    ids.set(active.id, id)
  }
  lib.save({ title: 'private', rule: canary, domains: [domain], kind: 'workflow' }, foreign)
  if (!codes.some((c) => c === label)) console.warn('Missing edit feature ' + id)
  return {
    id,
    domain,
    title: domain,
    rule: saved.map((s) => s.rule).join('\n'),
    avoid: '',
    checks: [first, second],
  }
})
const tasks: Corpus['tasks'] = cases.requests.map(([prompt, a, b, ...indices], i) => ({
  id: 's' + String(i + 1).padStart(2, '0'),
  prompt,
  requirements: [a, b],
  expected: indices.map((n) => profiles[n].id),
  kind: indices.length === 2 ? 'combo' : indices.length ? 'use' : i === 15 ? 'override' : 'control',
}))
const corpus = { profiles, tasks }
const hits: Retrieval = tasks.map((t) => {
  const found = lib.deliver(project, t.prompt, 'claude')
  const extra = context(found)
  return {
    id: t.id,
    actual: [...new Set(found.map((h) => ids.get(h.resource.id) ?? 'foreign'))],
    extra,
    leak: JSON.stringify(found).includes(canary) || extra.includes(canary),
  }
})
lib.close()
mock.timers.reset()
if (hits.some((h) => h.leak)) throw Error('Private decoy leaked')
const schedule = plan(corpus, hits)
const inputs = [0, 1, 4, 5].map((i) => ({
  instruction,
  items: [...schedule.requests[i], ...schedule.requests[i + 2]].map(({ id, prompt, reference }) => ({
    id,
    prompt,
    reference,
  })),
}))
const manifest = { version: 1, cases: fingerprint(cases), inputs: fingerprint(inputs), hits }
if (command === 'prepare') {
  write('manifest', manifest)
  inputs.forEach((batch, i) => write('input-' + (i + 1), batch))
  console.log(
    'Four balanced packets per generator. Matched domains:',
    hits.map((h) => h.actual.join('+') || '-'),
  )
  process.exit(0)
}
if (fingerprint(get('manifest')) !== fingerprint(manifest))
  throw Error('Study retrieval changed. Prepare a fresh run.')
const results = []
const wins: string[][] = []
for (const model of ['a', 'b']) {
  const answers = inputs.flatMap(({ items }, i) => {
    const rows = answer.array().parse(get(model + '-answers-' + (i + 1)))
    verifyIds(items, rows)
    return rows
  })
  const groups = judging(schedule, answers)
  const packs = [0, 2].map((i) => ({ rubric, items: groups.slice(i, i + 2).flatMap((b) => b.items) }))
  const seal = { answers: fingerprint(answers), packs: fingerprint(packs) }
  if (command === 'blind') {
    write(model + '-seal', seal)
    packs.forEach((p, i) => write(model + '-blind-' + (i + 1), p))
    continue
  }
  if (fingerprint(get(model + '-seal')) !== fingerprint(seal)) throw Error('Answers changed after blinding')
  const reviews = packs.flatMap(({ items }, i) => {
    const rows = review.array().parse(get(model + '-reviews-' + (i + 1)))
    verifyIds(items, rows)
    return rows
  })
  const result = score(corpus, hits, schedule, answers, reviews)
  const s = result.summary
  wins.push(result.rows.filter((r) => r.expected.length && r.winner === 'guided').map((r) => r.id))
  if (command === 'report') {
    if (dir !== record) throw Error('Publish only committed records')
    writeFileSync(
      join(root, '../../docs/study-' + model + '.md'),
      casebook(corpus, schedule, answers, reviews).replace(
        '[查看总分](outcomes.md) · [实验方法](ab.md)',
        '[实验结果与方法](study.md) · 生成组 ' + model.toUpperCase(),
      ),
    )
  }
  if (!s.integrity) process.exitCode = 1
  results.push({
    model,
    ...(values.json
      ? result
      : {
          wins: s.wins.n,
          ties: s.ties,
          losses: s.losses,
          agreement: s.agreement.n,
          goals: s.goals,
          plain: s.plain,
          guided: s.guided,
          leaks: s.leaks,
          extra: s.interference.n,
          missed: s.missed.n,
          byTask: result.rows.map((r) => r.id + ' ' + (r.agreed ? r.winner : 'split')),
        }),
  })
}
if (results.length)
  console.log(
    JSON.stringify(
      {
        results,
        sharedWins: wins[0].filter((id) => wins[1].includes(id)),
        primary: tasks.filter((t) => t.expected.length).length,
      },
      null,
      2,
    ),
  )
