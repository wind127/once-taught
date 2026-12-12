import { mock } from 'node:test'
import { Library, canonical } from '../../src/store.js'
import { pack, unpack } from '../../src/packs.js'
import { submit } from '../guards.js'
import { count } from './metrics.js'
import { canary } from '../ab/experiment.js'

const tasks = [
  ['会议', '整理会议纪要'],
  ['视频', '剪一段短视频'],
  ['教学', '准备教案'],
  ['编程', '重构代码'],
  ['写作', '写一篇文章'],
  ['项目管理', '制定项目排期'],
]
const dayMs = 86400000
const start = new Date(2026, 0, 1, 12).getTime()
function date(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
const modes = ['none', 'votes', 'corrections', 'both'] as const

// Identical, scripted feedback from a simulated user for all arms.
// Reward is defined by the user's hidden target and never enters a query.
function longitudinal(mode: (typeof modes)[number]) {
  const lib = new Library('', true)
  try {
    mock.timers.setTime(start)
    const pairs = tasks.map(([domain]) =>
      [0, 1].map((j) => {
        mock.timers.tick(1)
        return lib.save(
          { title: domain, kind: 'workflow', domains: [domain], rule: j ? '先列关键限制' : '先列可行方案' },
          'here',
        )
      }),
    )
    const windows = []
    let seen = 0,
      success = 0,
      stale = 0,
      warmed = 0,
      post = 0
    for (let day = 1; day <= 180; day++) {
      mock.timers.setTime(start + day * dayMs)
      const i = (day - 1) % tasks.length
      const [domain, query] = tasks[i]
      // Day 91 marks a revision of every method, not a silent system reset.
      // The user now prefers the other ordering in each domain.
      if (day === 91)
        for (const pair of pairs)
          for (const r of pair) {
            mock.timers.tick(1)
            lib.save({ ...r, rule: r.rule + '，附一个例子' }, 'here', r.id, 'active', r.version)
          }
      lib.save(
        {
          title: domain,
          kind: 'workflow',
          domains: [domain],
          rule: '已过期备忘 ' + day,
          expiresOn: date(new Date(Date.now() - dayMs)),
        },
        'here',
      )
      lib.save(
        { title: '资料' + day, kind: 'workflow', domains: ['场景' + day], rule: '保留编号 ' + day },
        'here',
      )
      const target = pairs[i][(i + Number(day > 90)) % 2].id
      const hits = lib.deliver('here', query, day % 2 ? 'codex' : 'claude')
      const events = lib.activity().slice(0, hits.length)
      const win = hits[0]?.resource.id === target
      seen++
      if (win) success++
      if ((day - 1) % 90 >= 12) {
        warmed++
        if (win) post++
      }
      stale += hits.filter((h) => !pairs[i].some((r) => r.id === h.resource.id)).length
      for (const e of events) {
        const good = e.resourceId === target
        if (mode === 'votes' || mode === 'both') lib.evaluateDelivery(e.id, good)
        if (mode === 'corrections' || mode === 'both') lib.correction(e.id, !good)
      }
      if ([30, 90, 180].includes(day)) {
        windows.push({
          day,
          resources: lib.list().length,
          first: count(success, seen),
          afterTwoExposures: count(post, warmed),
          stale,
        })
        seen = success = stale = warmed = post = 0
      }
    }
    return windows
  } finally {
    lib.close()
  }
}

export function transfer() {
  const a = canonical('docs'),
    b = canonical('examples')
  const libs = [new Library('', true), new Library('', true)]
  const [origin, dest] = libs
  try {
    origin.register(a, 'codex')
    origin.register(a, 'claude')
    origin.register(b, 'claude')
    dest.register(b, 'claude')
    const rules: string[] = []
    for (const [i, [domain]] of tasks.entries()) {
      const input = { domain, before: '**' + canary + '** 保留原始口径。', after: canary + ' 保留原始口径。' }
      const hook = submit(origin, 'codex', a, '查看改稿', 'turn' + i)
      const token = /ticket=(\w+)/.exec(hook)?.[1] ?? ''
      const [saved] = origin.backend('codex').discover(token, input)
      const candidate = origin.get(saved.id)
      if (candidate.status !== 'candidate') throw Error('Unapproved preference')
      if (origin.search(a, tasks[i][1]).length) throw Error('Candidate delivered')
      const approved = origin.save(candidate, a, candidate.id, 'active', candidate.version)
      rules.push('"domain":' + JSON.stringify(domain) + ',"preference":' + JSON.stringify(approved.rule))
    }
    let same = 0,
      foreign = 0,
      migrated = 0
    for (const [i, [, query]] of tasks.entries()) {
      if (submit(origin, 'claude', a, query).includes(rules[i])) same++
      if (submit(origin, 'claude', b, query).includes('"preference":')) foreign++
    }
    const bundle = pack(origin.list())
    const imported = unpack(dest, bundle, b)
    if (
      bundle.includes(canary) ||
      JSON.stringify(origin.list()).includes(canary) ||
      imported.length !== tasks.length ||
      imported.some((r) => r.status !== 'candidate') ||
      tasks.some(([, q]) => dest.search(b, q).length)
    )
      throw Error('Transfer boundary failed')
    for (const r of imported) dest.save(r, b, r.id, 'active', r.version)
    for (const [i, [, query]] of tasks.entries()) {
      if (submit(dest, 'claude', b, query).includes(rules[i])) migrated++
    }
    return { pairs: tasks.length, same, foreign, migrated }
  } finally {
    libs.forEach((l) => l.close())
  }
}
export function simulate() {
  return { transfer: transfer(), arms: Object.fromEntries(modes.map((m) => [m, longitudinal(m)])) }
}
