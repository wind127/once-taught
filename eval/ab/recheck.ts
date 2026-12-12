import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import {
  answer,
  cases,
  fingerprint,
  instruction,
  judging,
  plan,
  retrieve,
  review,
  rubric,
  verifyIds,
} from './experiment.js'
import { score } from './score.js'

// Only the context changed. Compare the first treatment to a fresh draw on
// every affected task. This is a regression check, outside the primary A/B.
const folder = fileURLToPath(new URL('.', import.meta.url))
const { values, positionals } = parseArgs({ allowPositionals: true, options: { dir: { type: 'string' } } })
const command = positionals[0] ?? 'score'
const saved = join(folder, 'recheck')
const dir = values.dir ? resolve(values.dir) : saved
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
function write(name: string, data: unknown) {
  if (dir === saved) throw Error('Choose a new directory with --dir')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
}
const corpus = cases.parse(read(join(folder, 'cases.json')))
const first = retrieve(corpus, 1)
const current = retrieve(corpus)
if (current.some((h) => h.leak)) throw Error('Isolation failure')
const hits = current.filter((h, i) => h.extra !== first[i].extra)
const subset = { ...corpus, tasks: corpus.tasks.filter((t) => hits.some((h) => h.id === t.id)) }
if (!hits.length || subset.tasks.some((t) => !t.expected.length)) throw Error('Unexpected regression scope')
const assignment = plan(subset, hits)
const requests = assignment.requests.flat()
const items = requests
  .filter((r) => r.assisted)
  .map(({ id, prompt, reference }) => ({ id, prompt, reference }))
const input = { instruction, items }
if (command === 'prepare') {
  write('input.json', input)
  console.log(
    'Changed tasks:',
    hits.map((h) => h.id),
  )
} else if (command === 'blind' || command === 'score') {
  const old = plan(corpus, first)
  const originals = old.requests.flatMap((batch, i) => {
    const rows = answer.array().parse(read(join(folder, 'record', 'answers-' + (i + 1) + '.json')))
    verifyIds(batch, rows)
    return rows
  })
  if (fingerprint(originals) !== read(join(folder, 'record', 'seal.json')).answers)
    throw Error('Primary answers changed')
  const previous = requests
    .filter((r) => !r.assisted)
    .map(({ id, task }) => {
      const ref = old.requests.flat().find((x) => x.task === task && x.assisted)!
      return { id, text: originals.find((a) => a.id === ref.id)!.text }
    })
  const fresh = answer.array().parse(read(join(dir, 'answers.json')))
  verifyIds(items, fresh)
  const answers = previous.concat(fresh)
  const batches = judging(assignment, answers)
  const packs = [0, 2].map((i) => ({ rubric, items: batches.slice(i, i + 2).flatMap((b) => b.items) }))
  const seal = { input: fingerprint(input), answers: fingerprint(answers), packs: fingerprint(packs) }
  if (command === 'blind') {
    if (fingerprint(read(join(dir, 'input.json'))) !== seal.input) throw Error('Input changed')
    write('seal.json', seal)
    packs.forEach((pack, i) => write('blind-' + (i + 1) + '.json', pack))
  } else {
    if (fingerprint(read(join(dir, 'seal.json'))) !== fingerprint(seal))
      throw Error('Recheck evidence changed')
    const reviews = packs.flatMap((pack, i) => {
      const rows = review.array().parse(read(join(dir, 'reviews-' + (i + 1) + '.json')))
      verifyIds(pack.items, rows)
      return rows
    })
    const { summary: s, rows } = score(subset, hits, assignment, answers, reviews)
    console.log(
      JSON.stringify(
        {
          tasks: s.tasks,
          before: { core: s.plain.core, fit: s.plain.fit },
          after: { core: s.guided.core, fit: s.guided.fit },
          wins: s.wins.n,
          ties: s.ties,
          losses: s.losses,
          leaks: s.leaks,
          details: rows.map((r) => ({
            id: r.id,
            ratings: r.ratings.map((v) => ({
              winner: v.winner === 'guided' ? 'after' : v.winner === 'plain' ? 'before' : 'tie',
              before: v.plain,
              after: v.guided,
              reason: v.reason,
            })),
          })),
        },
        null,
        2,
      ),
    )
    if (!s.integrity || s.missed.n || s.interference.n) process.exitCode = 1
  }
} else throw Error('Use prepare, blind or score')
