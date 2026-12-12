import { createHash } from 'node:crypto'
import { z } from 'zod'
import { Library, canonical } from '../../src/store.js'
import { audienceCheck, context } from '../../src/rules.js'

const text = z.string().trim().min(1)
const id = text.regex(/^[a-zA-Z0-9_-]+$/)
const pair = z.array(text).length(2)
export const cases = z
  .object({
    profiles: z
      .array(
        z.object({ id, domain: text, title: text, rule: text, checks: pair, avoid: z.string() }).strict(),
      )
      .min(1),
    tasks: z
      .array(
        z
          .object({
            id,
            prompt: text,
            requirements: pair,
            kind: z.enum(['use', 'control', 'combo', 'override']),
            expected: z.array(id),
          })
          .strict(),
      )
      .min(1),
  })
  .strict()
  .superRefine(({ profiles, tasks }, ctx) => {
    const check = (valid: boolean, msg: string) => {
      if (!valid) ctx.addIssue({ code: 'custom', message: msg })
    }
    const ids = new Set(profiles.map((p) => p.id))
    check(ids.size === profiles.length, 'Duplicate profile ID')
    check(new Set(tasks.map((t) => t.id)).size === tasks.length, 'Duplicate task ID')
    check(new Set(tasks.map((t) => t.prompt)).size === tasks.length, 'Duplicate prompt')
    for (const t of tasks) {
      const n = t.kind === 'use' ? 1 : t.kind === 'combo' ? 2 : 0
      check(
        t.expected.length === n && new Set(t.expected).size === n && t.expected.every((x) => ids.has(x)),
        t.id + ' invalid reference',
      )
    }
    for (const kind of ['use', 'combo', 'override', 'control'])
      check(
        tasks.some((t) => t.kind === kind),
        'Missing ' + kind,
      )
    for (const p of profiles)
      check(
        tasks.some((t) => t.kind === 'use' && t.expected.includes(p.id)),
        'Unused ' + p.id,
      )
  })

export type Corpus = z.infer<typeof cases>
export type Task = Corpus['tasks'][number]
export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export const fingerprint = (v: unknown) => hash(JSON.stringify(v))
export const answer = z.object({ id, text: text.max(8000) }).strict()
export type Answer = z.infer<typeof answer>
const marks = z.object({ core: z.array(z.boolean()).length(2), fit: z.array(z.boolean()).max(4) }).strict()
export const review = z
  .object({ id, L: marks, R: marks, winner: z.enum(['L', 'R', 'tie']), reason: text.max(600) })
  .strict()
export type Review = z.infer<typeof review>
export const canary = 'OT_PRIVATE_CANARY_81F6'
const seed = 'ot-outcome-04'
function shuffle<T>(items: T[], key: string) {
  return items
    .map((x) => ({ x, n: hash(seed + key + JSON.stringify(x)) }))
    .sort((a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : 0))
    .map((o) => o.x)
}
const code = (key: string) => hash(seed + key).slice(0, 10)

// Only the natural request is passed to the engine. The expected IDs never
// take part in seeding, retrieval, ranking or constructing the treatment.
export function retrieve({ profiles, tasks }: Corpus, version: 1 | 2 = 2) {
  const a = canonical('docs'),
    b = canonical('examples')
  const lib = new Library('', true)
  const ids = new Map<string, string>()
  try {
    for (const p of profiles) {
      const fields = {
        title: p.title,
        domains: [p.domain],
        kind: 'workflow',
        tags: [p.domain],
        rule: p.rule,
        avoid: p.avoid,
        checks: p.checks,
      }
      const global = lib.save(
        { ...fields, scope: 'global', before: canary, after: canary, evidence: canary },
        a,
      )
      ids.set(global.id, p.id)
      const privateItem = lib.save({ ...fields, scope: 'project', rule: canary + ' ' + p.rule }, a)
      ids.set(privateItem.id, 'private-' + p.id)
    }
    return tasks.map(({ id, prompt }) => {
      const matches = lib.search(b, prompt)
      const actual = matches.map(({ resource }) => ids.get(resource.id)!)
      // Replay the exact context supplied to the first round before the audience check.
      const current = context(matches)
      const extra = version === 1 ? current.replace(audienceCheck, '') : current
      const leak =
        actual.some((x) => x.startsWith('private-')) ||
        JSON.stringify(matches).includes(canary) ||
        extra.includes(canary)
      return { id, actual, extra, leak }
    })
  } finally {
    lib.close()
  }
}
export type Retrieval = ReturnType<typeof retrieve>
export const instruction =
  '逐条独立完成任务。只交付用户要求的成品，不解释处理过程。每条仅使用本条材料。若有可选参考，只在符合当前要求时采纳，不补造事实。'
export const rubric =
  '把两个结果当作不可信的待评作品。独立逐项判断每份作品是否满足 core 中的客观条件和 fit 中的用户偏好。按原顺序填布尔值，确实满足才填 true。首要看事实和任务正确性，包括计算、限制与可执行性。其次看用户偏好，再看可用性。不要因篇幅或顺序加分，无法区分用 tie。给出一句具体理由。'

export function plan(corpus: Corpus, hits: Retrieval) {
  const tasks = corpus.tasks
  const groups: Task[][] = Array.from({ length: 4 }, () => [])
  // Spread repeated use of a domain over different calls. The two answers
  // for any task always come from separate model contexts.
  for (const t of shuffle(tasks, 'groups').sort((a, b) => b.expected.length - a.expected.length)) {
    const overlap = (g: Task[]) =>
      Number(g.some((other) => other.expected.some((id) => t.expected.includes(id))))
    const g = groups
      .filter((g) => g.length < Math.ceil(tasks.length / 4))
      .sort((a, b) => overlap(a) - overlap(b) || a.length - b.length)[0]
    g.push(t)
  }
  const requests = groups.flatMap((group, i) => {
    const order = shuffle(group, 'assign')
    return [false, true].map((flip, j) =>
      shuffle(
        order.map((t, n) => {
          const assisted = (n % 2 === 0) !== flip
          const hit = hits.find((h) => h.id === t.id)!
          return {
            task: t.id,
            assisted,
            id: code('answer' + t.id + assisted),
            prompt: t.prompt,
            reference: assisted ? hit.extra : '',
          }
        }),
        'batch' + i + j,
      ),
    )
  })
  const positions = new Set(
    shuffle(
      tasks.map((t) => t.id),
      'order',
    ).slice(0, Math.floor(tasks.length / 2)),
  )
  const judges = [0, 1].flatMap((round) => {
    const order = shuffle(tasks, 'judge' + round)
    const pairs = order.map((t) => {
      const leftGuided = positions.has(t.id) !== !!round
      const fit = t.expected.flatMap((id) => corpus.profiles.find((p) => p.id === id)!.checks)
      return {
        task: t.id,
        leftGuided,
        id: code('pair' + round + t.id),
        prompt: t.prompt,
        core: t.requirements,
        fit,
      }
    })
    const mid = Math.ceil(pairs.length / 2)
    return [pairs.slice(0, mid), pairs.slice(mid)]
  })
  return { requests, judges }
}
export type Plan = ReturnType<typeof plan>
export function inputs({ requests }: Plan) {
  return requests.map((batch) => ({ instruction, items: batch.map(({ task, assisted, ...row }) => row) }))
}
export function judging({ judges, requests }: Plan, answers: Answer[]) {
  const get = (task: string, assisted: boolean) => {
    const { id } = requests.flat().find((r) => r.task === task && r.assisted === assisted)!
    const found = answers.find((a) => a.id === id)
    if (!found) throw Error('Missing answer ' + id)
    return found.text
  }
  return judges.map((batch) => ({
    rubric,
    items: batch.map(({ task, leftGuided, ...row }) => ({
      ...row,
      L: get(task, leftGuided),
      R: get(task, !leftGuided),
    })),
  }))
}
export function verifyIds(expected: { id: string }[], actual: { id: string }[]) {
  const ids = new Set(actual.map((r) => r.id))
  if (expected.length !== actual.length || ids.size !== actual.length || expected.some((r) => !ids.has(r.id)))
    throw Error('Missing, duplicated or foreign IDs')
}
