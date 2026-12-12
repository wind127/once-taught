import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import {
  answer,
  cases,
  fingerprint,
  inputs,
  judging,
  plan,
  retrieve,
  review,
  verifyIds,
} from './experiment.js'

const folder = fileURLToPath(new URL('.', import.meta.url))
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    dir: { type: 'string' },
    json: { type: 'boolean' },
    strict: { type: 'boolean' },
  },
})
const command = positionals[0] ?? 'score'
if (positionals.length > 1 || !['inspect', 'prepare', 'blind', 'score', 'report'].includes(command))
  throw Error('Use inspect, prepare, blind, score or report')
const record = join(folder, 'record')
const dir = values.dir ? resolve(values.dir) : record
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
const files = (label: string, i: number) => label + '-' + (i + 1) + '.json'
const corpus = cases.parse(read(join(folder, 'cases.json')))
const version = dir === record && command !== 'inspect' ? 1 : 2
const hits = retrieve(corpus, version)
const assignment = plan(corpus, hits)
const batches = inputs(assignment)
const manifest = { version, corpus: fingerprint(corpus), inputs: fingerprint(batches), hits }
function write(file: string, data: unknown) {
  writeFileSync(join(dir, file), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
}

if (command === 'inspect') {
  const differences = hits.filter((hit, i) => {
    const expected = corpus.tasks[i].expected
    return (
      hit.leak || hit.actual.length !== expected.length || expected.some((id) => !hit.actual.includes(id))
    )
  })
  console.log(
    JSON.stringify(
      {
        corpus: manifest.corpus,
        inputs: manifest.inputs,
        tasks: hits.length,
        different: differences.map(({ id, actual, leak }) => ({
          id,
          actual,
          leak,
          expected: corpus.tasks.find((t) => t.id === id)!.expected,
        })),
      },
      null,
      2,
    ),
  )
} else if (command === 'prepare') {
  if (!values.dir || dir === record) throw Error('Choose a fresh output directory with --dir')
  if (hits.some((r) => r.leak)) throw Error('Isolation failure. No request files were written.')
  mkdirSync(dir, { recursive: true })
  write('manifest.json', manifest)
  batches.forEach((rows, i) => write(files('input', i), rows))
  console.log('Prepared ' + batches.length + ' independent generation batches.')
} else {
  if (fingerprint(read(join(dir, 'manifest.json'))) !== fingerprint(manifest))
    throw Error('Frozen inputs no longer match retrieval. Use a new directory to run the experiment again.')
  const answers = batches.flatMap(({ items }, i) => {
    const rows = answer.array().parse(read(join(dir, files('answers', i))))
    verifyIds(items, rows)
    return rows
  })
  const packs = judging(assignment, answers)
  const evidence = { answers: fingerprint(answers), packs: fingerprint(packs) }
  if (command === 'blind') {
    if (!values.dir || dir === record) throw Error('Use the same --dir as prepare')
    write('seal.json', evidence)
    packs.forEach((p, i) => write(files('blind', i), p))
    console.log('Prepared ' + packs.length + ' independent judging batches.')
  } else {
    if (fingerprint(read(join(dir, 'seal.json'))) !== fingerprint(evidence))
      throw Error('Answers changed after blinding')
    const reviews = packs.flatMap(({ items }, i) => {
      const rows = review.array().parse(read(join(dir, files('reviews', i))))
      verifyIds(items, rows)
      return rows
    })
    const { score, markdown, casebook } = await import('./score.js')
    const result = score(corpus, hits, assignment, answers, reviews)
    if (command === 'report') {
      if (values.dir) throw Error('Only committed records may supply the published report')
      writeFileSync(join(folder, '../../docs/outcomes.md'), markdown(result), 'utf8')
      writeFileSync(
        join(folder, '../../docs/outcome-cases.md'),
        casebook(corpus, assignment, answers, reviews),
        'utf8',
      )
    }
    console.log(values.json ? JSON.stringify(result, null, 2) : JSON.stringify(result.summary, null, 2))
    if (!result.summary.integrity || (values.strict && !result.summary.measuredGoalsMet)) process.exitCode = 1
  }
}
