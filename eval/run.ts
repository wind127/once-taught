import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { mock } from 'node:test'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { corpus, failures, learning, retrieval, thresholds, type Learning, type Retrieval } from './score.js'
import { guards, submit, type Engine } from './guards.js'

const reference = '5c1d4d47078bb102f5516bd750b8f684174b0c68'
// Code frozen before the corresponding sealed corpus was first scored.
const frozen: Record<string, string> = {
  holdout: '9c5bb81c8a276a8fbc7ff8a73e5f8005d3586577',
  confirmation: 'c21eed5ff9fcd08c216731a599e485401f74ec7e',
  audit: '043c3555405c4a4855420cfa5ffa059c44ed148a',
}
const { values } = parseArgs({
  options: {
    split: { type: 'string' },
    baseline: { type: 'boolean' },
    json: { type: 'boolean' },
    details: { type: 'boolean' },
    report: { type: 'boolean' },
  },
})
const available = ['dev', 'holdout', 'confirmation', 'audit']
const splits = values.split === undefined ? available : [values.split]
if (!splits.every((s) => available.includes(s))) throw Error('Expected --split ' + available.join(', '))
if (values.report && (values.split || values.baseline || values.json)) throw Error('Use --report on its own')

// Never check out or execute a caller-supplied Git reference. Reuse the same
// Node runtime, installed packages, inputs and scoring code for both engines.
async function snapshot(ref = reference): Promise<Engine> {
  const dir = mkdtempSync(join(process.cwd(), '.test-baseline-'))
  const files: string[] = []
  try {
    for (const name of ['rules.ts', 'types.ts', 'store.ts', ...(ref === reference ? [] : ['domains.ts'])]) {
      const raw = execFileSync('git', ['show', ref + ':src/' + name])
      const path = join(dir, name)
      writeFileSync(path, raw, { flag: 'wx' })
      files.push(path)
    }
    return await import(pathToFileURL(join(dir, 'store.ts')).href)
  } finally {
    for (const path of files) unlinkSync(path)
    rmdirSync(dir)
  }
}

function evaluate({ Library, canonical }: Engine, split: string) {
  const raw = readFileSync(new URL('./' + split + '.json', import.meta.url), 'utf8').replaceAll('\r\n', '\n')
  const sha256 = createHash('sha256').update(raw).digest('hex')
  const { resources, queries, learning: lessons } = corpus.parse(JSON.parse(raw))
  const a = canonical('docs'),
    b = canonical('examples')
  const lib = new Library('', true)
  const labels = new Map<string, string>()
  let results: Retrieval[]
  try {
    for (const { id, title, domain, rule, tags } of resources) {
      // Preserve the human labels for the pre-domains baseline too.
      const r = lib.save(
        { title, kind: 'workflow', scope: 'global', domains: [domain], tags: [domain, ...tags], rule },
        a,
      )
      labels.set(r.id, id)
      mock.timers.tick(1)
    }
    results = queries.map((row) => ({
      ...row,
      actual: lib.search(b, row.q, 3).map((m) => labels.get(m.resource.id)!),
    }))
  } finally {
    lib.close()
  }
  const learned = lessons.map((row): Learning => {
    const fresh = new Library('', true)
    try {
      fresh.register(a, 'codex')
      fresh.register(a, 'claude')
      submit(fresh, 'codex', a, row.q)
      const entries = fresh.list()
      const actual = entries.map((r) => r.status).join(',') || 'ignore'
      const task =
        row.expected === 'active' && queries.find((t) => t.domain === row.domain && t.expected.length)
      if (!task) return { ...row, actual }
      // Teaching and reuse are two independent host sessions in the same
      // workspace. A miss on either side is a failed transfer.
      const reply = submit(fresh, 'claude', a, task.q)
      const transfer =
        actual === 'active' && reply.includes(JSON.stringify(entries[0].rule.replace(/\s+/g, ' ').trim()))
      return { ...row, actual, transfer }
    } finally {
      fresh.close()
    }
  })
  const metrics = { ...retrieval(results), ...learning(learned) }
  const domains = [...new Set([...queries, ...lessons].map((r) => r.domain))].map((domain) => {
    const q = results.filter((r) => r.domain === domain)
    const l = learned.filter((r) => r.domain === domain)
    const { hit1, recall3, abstain } = retrieval(q)
    const { learn, transfer } = learning(l)
    return { domain, hit1, recall3, abstain, learn, transfer }
  })
  const misses = [
    ...results.filter(
      (r) => r.actual.length !== r.expected.length || r.expected.some((id) => !r.actual.includes(id)),
    ),
    ...learned.filter((r) => r.actual !== r.expected || r.transfer === false),
  ]
  return {
    split,
    sha256,
    resources: resources.length,
    queries: queries.length,
    lessons: lessons.length,
    metrics,
    domains,
    misses,
    failed: failures(metrics),
  }
}

const engine = values.baseline ? await snapshot() : await import('../src/store.js')
const version = values.baseline
  ? '0.2.0'
  : JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
mock.timers.enable({ apis: ['Date'], now: 1700000000000 })
try {
  const results = splits.map((split) => evaluate(engine, split))
  const probes = guards(engine)
  const broken = Object.keys(probes).filter((k) => !probes[k])
  const pass = results.every((s) => !s.failed.length) && !broken.length
  if (values.report) {
    const previous = await snapshot()
    const before = splits.map((split) => evaluate(previous, split))
    const first: Record<string, { ref: string; result: Result }> = {}
    for (const [split, ref] of Object.entries(frozen)) {
      first[split] = { ref, result: evaluate(await snapshot(ref), split) }
    }
    const { markdown } = await import('./report.js')
    writeFileSync(
      new URL('../docs/benchmark.md', import.meta.url),
      markdown(version, before, results, guards(previous), probes, first),
      'utf8',
    )
  }
  if (values.json) {
    console.log(
      JSON.stringify(
        { version, reference: values.baseline ? reference : undefined, thresholds, results, probes, pass },
        null,
        2,
      ),
    )
  } else {
    console.log('OnceTaught ' + version + (values.baseline ? ' (reference engine)' : ''))
    for (const s of results) {
      console.log(
        '\n' +
          s.split +
          ' | ' +
          s.resources +
          ' resources, ' +
          s.queries +
          ' queries, ' +
          s.lessons +
          ' lessons | ' +
          s.sha256,
      )
      for (const [name, m] of Object.entries(s.metrics)) {
        const min = thresholds[name as keyof typeof thresholds]
        console.log(
          name.padEnd(13),
          (100 * m.score).toFixed(1).padStart(5) + '%',
          (m.n + '/' + m.total).padStart(7),
          '  min ' + Math.round(100 * min) + '%',
          s.failed.includes(name as keyof typeof thresholds) ? 'FAIL' : '',
        )
      }
      if (values.details) {
        for (const d of s.domains)
          console.log(
            d.domain,
            ...['recall3', 'abstain', 'learn', 'transfer'].flatMap((k) => {
              const m = d[k as 'learn' | 'recall3' | 'abstain' | 'transfer']
              return m.total ? [k + ' ' + m.n + '/' + m.total] : []
            }),
          )
        for (const miss of s.misses) console.log(JSON.stringify(miss))
      }
    }
    console.log(
      '\nGuardrails ' + (Object.keys(probes).length - broken.length) + '/' + Object.keys(probes).length,
      ...broken,
    )
    console.log(pass ? 'PASS' : values.baseline ? 'BASELINE BELOW TARGET' : 'FAIL')
  }
  if (!pass && !values.baseline) process.exitCode = 1
} finally {
  mock.timers.reset()
}

export type Result = ReturnType<typeof evaluate>
