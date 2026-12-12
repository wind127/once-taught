import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { Library, canonical, duplicateMap } from '../src/store.js'
import { isExpired, type Resolution } from '../src/lifecycle.js'
import { context, rank, conflictMap } from '../src/rules.js'
import { server } from '../src/http.js'
import { markdown, pack } from '../src/packs.js'
import type { Resource } from '../src/types.js'

function library(t: TestContext) {
  const lib = new Library('', true)
  t.after(() => lib.close())
  return lib
}

const project = canonical('.')
const method = {
  kind: 'workflow' as const,
  scope: 'project' as const,
  title: '决议在前',
  domains: ['会议'],
  rule: '先列出已确定的决议',
  tags: ['会议'],
  checks: ['列出每项决议的负责人。'],
}
const similar = {
  ...method,
  rule: '请先列出已确定的决议。',
  checks: [...method.checks, '未定事项注明待确认。'],
}
function pair(a: Resource, b: Resource, mode: Resolution['mode'] = 'merge'): Resolution {
  return { keep: a.id, keepVersion: a.version, other: b.id, otherVersion: b.version, mode }
}

test('merge appends distinct checks, preserves both histories, keeps private examples separate', (t) => {
  const lib = library(t)
  const a = lib.save({ ...method, after: '主条目的例子' }, project, undefined, 'candidate')
  const b = lib.save({ ...similar, after: '另一条的例子' }, project)
  assert.deepEqual(duplicateMap(lib.list()), { [a.id]: [b.id], [b.id]: [a.id] })
  const retained = lib.resolve(pair(a, b))
  assert.equal(retained.status, 'active')
  assert.equal(retained.rule, method.rule)
  assert.deepEqual(retained.checks, similar.checks)
  assert.equal(retained.after, '主条目的例子')
  const archived = lib.get(b.id)
  assert.equal(archived.status, 'disabled')
  assert.deepEqual(lib.versions(a.id), [retained, a])
  assert.deepEqual(lib.versions(b.id), [archived, b])
  assert.deepEqual(duplicateMap(lib.list()), {})
  assert.throws(() => lib.resolve(pair(a, b)), /更新/)
  const restored = lib.save(b, project, b.id, b.status, archived.version)
  assert.equal(restored.after, '另一条的例子')
  assert.equal(restored.status, 'active')
})

test('a vote after merging does not redirect repeated edits to the archived copy', (t) => {
  const lib = library(t)
  const edit = { before: '**风铃**从街角传来清脆声响。', after: '风铃从街角传来清脆声响。', domain: '写作' }
  const collect = () => lib.collect(edit, project, 'edits', 'manual', ['plain'])[0]
  const other = collect()
  const keep = lib.save({ ...other, checks: [] }, project)
  const merged = lib.resolve(pair(keep, other))
  const archived = lib.get(other.id)
  assert.deepEqual(merged.checks, archived.checks)
  lib.deliver(project, '写一篇文章', 'codex')
  lib.evaluateDelivery(lib.activity()[0].id, true)
  assert.equal(collect().id, keep.id)
  const repeated = lib.observe({ ...other, signal: 'explicit' }, project, 'later', 'codex')
  assert.equal(repeated.id, keep.id)
  assert.equal(repeated.helpful, 1)
  assert.equal(repeated.confirmations, 1)
  assert.deepEqual(lib.get(other.id), archived)
  assert.equal(lib.list().length, 2)
})

test('a global copy cannot override a local decision when learning the same method', (t) => {
  for (const sharedProject of [project, 'other']) {
    for (const expired of [false, true]) {
      const lib = library(t)
      const global = lib.save({ ...method, scope: 'global' }, sharedProject)
      const local = expired
        ? lib.save({ ...method, expiresOn: '2000-01-01' }, project)
        : lib.save(method, project, undefined, 'disabled')
      const result = lib.observe({ ...method, signal: 'explicit', scope: 'global' }, project, 'two', 'codex')
      assert.deepEqual(result, local)
      assert.deepEqual(lib.get(global.id), global)
    }
  }
})

test('no cross-project, cross-scope, unrelated or ambiguous merges, including stale secondary versions', (t) => {
  const lib = library(t)
  const a = lib.save(method, project)
  const other = lib.save(similar, 'outside')
  const global = lib.save({ ...similar, scope: 'global' }, project)
  const wrong = lib.save({ ...similar, domains: ['汇报'] }, project)
  const changed = lib.save({ ...similar, rule: '请先列出未确定的决议。' }, project)
  for (const b of [a, other, global, wrong, changed]) {
    assert.throws(() => lib.resolve(pair(a, b)))
    assert.throws(() => lib.resolve(pair(a, b, 'prefer')))
  }
  assert.deepEqual(duplicateMap(lib.list()), {})
  const stale = lib.save(similar, project)
  const revised = lib.save({ ...stale, avoid: '示例' }, project, stale.id, 'active', stale.version)
  assert.throws(() => lib.resolve(pair(a, stale)), /更新/)
  assert.throws(() => lib.resolve(pair(a, revised)), /避免/)
  const timed = lib.save({ ...similar, expiresOn: '2099-12-01' }, project)
  assert.throws(() => lib.resolve(pair(a, timed)), /有效期/)
  const gone = lib.save({ ...similar, expiresOn: '2000-01-01' }, project)
  assert.throws(() => lib.resolve(pair(a, gone)), /过期/)
  const tooMany = lib.save({ ...similar, checks: Array.from({ length: 8 }, (_, i) => '要求' + i) }, project)
  assert.throws(() => lib.resolve(pair(a, tooMany)), /8/)
  assert.deepEqual(lib.get(a.id), a)
  assert.equal(lib.get(tooMany.id).status, 'active')
})

test('suggestions keep thresholds, operators, identifier case and task subtypes separate', (t) => {
  const lib = library(t)
  const methods = ['Keep N > 1.5', 'Keep N > 15', 'Keep n > 1.5', 'Keep N >= 1.5']
  const rows = methods.map((rule) => lib.save({ ...method, domains: ['编程'], rule }, project))
  const image = { ...method, domains: ['绘图'], rule: '保留原有画幅。' }
  lib.save({ ...image, title: '人像摄影' }, project)
  lib.save({ ...image, title: '产品摄影' }, project)
  assert.deepEqual(duplicateMap(lib.list()), {})
  const first = rows[0]
  const copy = lib.save({ ...first, rule: 'Please Keep N > 1.5.' }, project)
  assert.deepEqual(duplicateMap(lib.list()), { [first.id]: [copy.id], [copy.id]: [first.id] })
})

test('conflicts only permit an explicit choice, both saves roll back on a failed second write', (t) => {
  const lib = library(t)
  const a = lib.save({ ...method, rule: '写逐字稿' }, project)
  const b = lib.save({ ...method, rule: '只记录决议，只保留决议' }, project)
  assert.deepEqual(conflictMap(lib.list())[a.id], [b.id])
  assert.throws(() => lib.resolve(pair(a, b)), /冲突/)
  const events = lib.activity()
  lib.db.exec(
    "CREATE TRIGGER fail_second BEFORE INSERT ON resources WHEN json_extract(NEW.data,'$.status')='disabled' BEGIN SELECT RAISE(ABORT,'write failed');END",
  )
  assert.throws(() => lib.resolve(pair(a, b, 'prefer')), /write failed/)
  assert.deepEqual(lib.versions(a.id), [a])
  assert.deepEqual(lib.versions(b.id), [b])
  assert.deepEqual(lib.activity(), events)
  lib.db.exec('DROP TRIGGER fail_second')
  lib.resolve(pair(a, b, 'prefer'))
  assert.equal(lib.get(b.id).status, 'disabled')
  assert.equal(lib.get(a.id).rule, '写逐字稿')
  assert.deepEqual(conflictMap(lib.list()), {})
})

test('local expiry survives old clients and blocks hooks, live tickets, votes, revision feedback and exports', (t) => {
  const lib = library(t)
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 12, 23, 59).getTime() })
  lib.register(project, 'codex')
  for (const expiresOn of ['2026-02-29', '2026-13-01', '2026-12-12 11:00', '12/12/26', true])
    assert.throws(() => lib.save({ ...method, expiresOn }, project))
  let a = lib.save({ ...method, expiresOn: '2026-12-12', after: '旧短例' }, project)
  a = lib.save({ ...method, after: '旧短例' }, project, a.id, 'active', a.version)
  assert.equal(a.expiresOn, '2026-12-12')
  assert.equal(isExpired(a), false)
  assert.doesNotMatch(pack([a]), /expiresOn/)
  const hook = lib.hook('codex', {
    cwd: project,
    session_id: 'one',
    hook_event_name: 'UserPromptSubmit',
    prompt: '请整理会议纪要',
  })
  const ticket = /ticket=(\w+)/.exec(hook.hookSpecificOutput?.additionalContext ?? '')?.[1]
  assert.ok(ticket)
  const api = lib.backend('codex')
  assert.equal(api.examples(ticket, a.id).after, '旧短例')
  assert.equal(api.search(ticket, '请整理会议纪要')[0]?.id, a.id)
  const delivery = lib.activity().find((e) => e.type === 'reuse')!
  api.feedback(ticket, a.id, true)
  t.mock.timers.tick(60000)
  assert.equal(isExpired(a), true)
  assert.equal(lib.list().length, 1)
  assert.deepEqual(api.search(ticket, '请整理会议纪要'), [])
  assert.deepEqual(rank('请整理会议纪要', [a]), [])
  assert.equal(context([{ resource: a, reason: '会议' }]), '')
  assert.throws(() => api.examples(ticket, a.id), /过期/)
  assert.throws(() => api.feedback(ticket, a.id, false), /过期/)
  assert.throws(() => lib.evaluateDelivery(delivery.id, false), /过期/)
  assert.throws(() => lib.correction(delivery.id, false), /过期/)
  assert.deepEqual(JSON.parse(pack([a])).resources, [])
  assert.ok(!markdown([a]).includes(a.rule))
  assert.equal(lib.impact().all.helpful, 1)
  assert.equal(lib.observe({ ...method, signal: 'explicit' }, project, 'two', 'codex').version, a.version)
  assert.deepEqual(lib.search(project, '请整理会议纪要'), [])
  const renewed = lib.save({ ...a, expiresOn: '' }, project, a.id, 'active', a.version)
  assert.equal(renewed.expiresOn, undefined)
  assert.equal(lib.search(project, '请整理会议纪要')[0].resource.id, a.id)
  assert.throws(() => lib.evaluateDelivery(delivery.id, false), /已改写/)
})

test('correction counts follow one domain and method version, including edits of existing v4 marks', (t) => {
  const lib = library(t)
  const a = lib.save({ ...method, scope: 'global', domains: ['会议', '项目管理'] }, project)
  function event(q: string, p = project) {
    lib.deliver(p, q, 'codex')
    return lib.activity()[0].id
  }
  const old = event('整理会议纪要')
  lib.db
    .prepare(
      "UPDATE activity SET data=json_set(data,'$.corrected',json('true')) WHERE json_extract(data,'$.id')=?",
    )
    .run(old)
  const current = event('准备会议议程', 'other')
  const second = event('制定项目排期')
  lib.correction(current, true)
  lib.correction(current, true)
  lib.correction(second, false)
  assert.deepEqual(lib.get(a.id).domainCorrections, {
    会议: { corrected: 2, unchanged: 0 },
    项目管理: { corrected: 0, unchanged: 1 },
  })
  lib.correction(current, false)
  lib.correction(old, null)
  lib.correction(old, null)
  assert.deepEqual(lib.get(a.id).domainCorrections?.会议, { corrected: 0, unchanged: 1 })
  assert.doesNotMatch(pack([lib.get(a.id)]), /domainCorrections|corrected|unchanged/)
  lib.correction(second, null)
  const edited = lib.save({ ...a, rule: '改为明确起止时间' }, project, a.id, 'active', a.version)
  assert.equal(edited.domainCorrections, undefined)
  assert.throws(() => lib.correction(current, true))
  lib.correction(event('安排会议议程'), true)
  assert.deepEqual(lib.get(a.id).domainCorrections, { 会议: { corrected: 1, unchanged: 0 } })
})

test('HTTP preview stores nothing, repeated confirmation keeps the decision, resolving is version-checked', async (t) => {
  const lib = library(t)
  const app = server(lib).listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => {
    app.close()
    app.closeAllConnections()
  })
  const addr = app.address()
  assert.ok(addr && typeof addr !== 'string')
  const url = 'http://127.0.0.1:' + addr.port
  const key = /name="ot-key"\s+content="([a-f0-9]+)"/.exec(await (await fetch(url)).text())?.[1]
  assert.ok(key)
  async function post(path: string, body: unknown, status = 200) {
    const res = await fetch(url + '/api/' + path, {
      method: 'POST',
      headers: { 'x-once-taught': key! },
      body: JSON.stringify(body),
    })
    const text = await res.text()
    assert.equal(res.status, status, text.slice(0, 150))
    return JSON.parse(text)
  }
  const edit = { before: '**风铃**从街角传来清脆声响。', after: '风铃从街角传来清脆声响。', domain: '写作' }
  assert.equal((await post('discover', edit))[0]?.code, 'plain')
  assert.equal(lib.list().length, 0)
  await post('discover', { ...edit, confirmedCodes: ['noEmoji'] }, 400)
  await post('discover', { ...edit, confirmedCodes: ['plain', 'plain'] }, 400)
  assert.equal(lib.list().length, 0)
  const save = { ...edit, confirmedCodes: ['plain'] }
  const [a] = await post('discover', save)
  assert.equal(a.status, 'candidate')
  assert.equal(a.scope, 'project')
  assert.equal(a.project, '@local')
  assert.deepEqual(await post('discover', save), [a])
  const state = await post('state', {})
  assert.doesNotMatch(JSON.stringify(state), /风铃/)
  assert.equal(state.resources.length, 1)
  const disabled = lib.save(a, a.project, a.id, 'disabled', a.version)
  assert.deepEqual(await post('discover', save), [disabled])
  const main = lib.save(method, '@local')
  const other = lib.save(similar, '@local')
  const expired = lib.save({ ...method, expiresOn: '2000-02-29' }, '@local')
  const next = await post('state', {})
  assert.deepEqual(next.expired, [expired.id])
  assert.deepEqual(next.duplicates[main.id], [other.id])
  await post('export', { ids: [expired.id] }, 400)
  const resolution = pair(main, other)
  assert.deepEqual((await post('resolve', resolution)).checks, similar.checks)
  await post('resolve', resolution, 400)
})
