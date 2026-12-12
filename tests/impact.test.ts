import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Library, canonical } from '../src/store.js'
import { pack } from '../src/packs.js'
import { impact } from '../src/impact.js'
import type { Activity } from '../src/types.js'

const method = {
  title: '交付时间',
  rule: '清单上注明下一步和完成时间',
  kind: 'workflow',
  domains: ['项目管理', '会议'],
  scope: 'global',
}
const a = 'studio',
  b = 'elsewhere'

test('one turn can revisit each domain of a shared method without moving or duplicating its vote', (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  const project = canonical('.')
  lib.register(project, 'codex')
  const item = lib.save(method, a)
  const api = lib.backend('codex')
  const submit = () => {
    const hook = lib.hook('codex', {
      cwd: project,
      hook_event_name: 'UserPromptSubmit',
      session_id: 'session',
      turn_id: 'one',
      prompt: '准备会议议程',
    })
    const ticket = /ticket=(\w+)/.exec(hook.hookSpecificOutput?.additionalContext ?? '')?.[1]
    assert.ok(ticket)
    return ticket
  }
  const ticket = submit()
  for (let i = 0; i < 2; i++) {
    assert.equal(api.search(ticket, '制定项目排期')[0]?.id, item.id)
    api.feedback(ticket, item.id, false)
  }
  assert.deepEqual(lib.get(item.id).domainFeedback, { 项目管理: { helpful: 0, unhelpful: 1 } })
  // A repeated hook for the same turn selects the original meeting delivery again.
  const next = submit()
  api.feedback(next, item.id, true)
  assert.deepEqual(lib.get(item.id).domainFeedback, {
    项目管理: { helpful: 0, unhelpful: 1 },
    会议: { helpful: 1, unhelpful: 0 },
  })
  api.search(next, '计划项目里程碑')
  api.feedback(next, item.id, true)
  assert.equal(lib.reuseCounts()[item.id], 2)
  const total = lib.impact().all
  assert.deepEqual([total.delivered, total.helpful, total.unhelpful], [2, 2, 0])
  assert.equal(lib.activity().filter((e) => e.type === 'feedback').length, 3)
})

test('implicit task changes expire earlier reviews while preserving historical totals', (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  const item = lib.save({ ...method, domains: [], tags: ['编程'] }, a)
  for (let i = 0; i < 2; i++) {
    assert.equal(lib.deliver(b, '重构代码', 'codex')[0]?.domain, '编程')
    lib.evaluateDelivery(lib.activity()[0].id, false)
  }
  const event = lib.activity().find((e) => e.type === 'reuse')!
  const renamed = lib.save({ ...item, title: '交付顺序' }, a, item.id, 'active', item.version)
  assert.equal(renamed.unhelpful, 2)
  assert.equal(lib.impact().all.review[0].domain, '编程')
  const edited = lib.save({ ...renamed, tags: ['视频'] }, a, item.id, 'active', renamed.version)
  assert.equal(edited.unhelpful, 0)
  assert.equal(edited.domainFeedback, undefined)
  assert.deepEqual(lib.search(b, '重构代码'), [])
  assert.equal(lib.search(b, '剪视频')[0]?.domain, '视频')
  assert.throws(() => lib.correction(event.id, true), /已改写/)
  assert.throws(() => lib.evaluateDelivery(event.id, true), /已改写/)
  const restored = lib.save(item, a, item.id, 'active', edited.version)
  assert.equal(restored.unhelpful, 0)
  assert.throws(() => lib.correction(event.id, true), /已改写/)
  assert.deepEqual(lib.impact().all.review, [])
  assert.equal(lib.impact().all.unhelpful, 2)
})

test('feedback, revisions and domain counters use exactly one vote per event', (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  const item = lib.save(method, a)
  const log = (q: string) => {
    const seen: Record<string, { eventId: string; digest: string }> = {}
    lib.deliver(b, q, 'codex', seen)
    lib.deliver(b, q, 'codex', seen)
    return seen[item.id].eventId
  }
  const first = log('制定项目排期')
  lib.evaluateDelivery(first, true)
  lib.evaluateDelivery(first, false)
  lib.evaluateDelivery(first, false)
  lib.correction(first, true)
  lib.correction(first, false)
  const second = log('计划项目里程碑')
  lib.evaluateDelivery(second, false)
  lib.correction(second, true)
  for (let i = 0; i < 2; i++) lib.evaluateDelivery(log('准备会议议程'), true)
  assert.equal(lib.impact().all.review[0].reason, 'mixed')
  assert.equal(lib.impact().all.review[0].domain, '项目管理')
  lib.correction(first, null)
  assert.equal(lib.impact().all.unchanged, 0)
  assert.equal(lib.impact().all.corrected, 1)
  assert.equal(lib.impact().all.delivered, 4)
  assert.equal(lib.impact().all.helpful, 2)
  assert.equal(lib.impact().all.unhelpful, 2)
  const voted = lib.get(item.id)
  assert.deepEqual(voted.domainFeedback, {
    项目管理: { helpful: 0, unhelpful: 2 },
    会议: { helpful: 2, unhelpful: 0 },
  })
  assert.doesNotMatch(pack([voted]), /domainFeedback|corrected|feedbackEpoch|unhelpful/)
  const edited = lib.save({ ...voted, rule: '每项有负责人' }, a, voted.id, 'active', voted.version)
  assert.equal(edited.domainFeedback, undefined)
  const restored = lib.save(voted, a, voted.id, 'active', edited.version)
  assert.equal(restored.helpful, 0)
  assert.throws(() => lib.correction(first, true), /已改写/)
  assert.throws(() => lib.evaluateDelivery(first, true), /已改写/)
  assert.equal(lib.impact().all.delivered, 4)
  assert.deepEqual(lib.impact().all.review, [])
  assert.ok(
    lib
      .activity(lib.list())
      .filter((x) => x.type === 'reuse')
      .every((x) => x.outdated),
  )
})

test('rolling windows count deliveries, not clicks, unmarked events or stale votes as failures', () => {
  const now = Date.UTC(2026, 6, 15)
  const entry = (age: number, fields: Partial<Activity> = {}): Activity => ({
    type: 'reuse',
    time: new Date(now - age * 86400000).toISOString(),
    domain: '编程',
    project: 'a',
    id: String(age),
    source: 'test',
    detail: '',
    title: '函数',
    resourceId: 'one',
    ...fields,
  })
  const s = impact(
    [
      entry(0),
      entry(1, { corrected: true }),
      entry(4, { corrected: true }),
      entry(6, { type: 'feedback' }),
      entry(7, { helpful: true }),
      entry(14, { helpful: false }),
      entry(15, { outdated: true, helpful: false }),
    ],
    now,
  )
  assert.equal(s.week.delivered, 3)
  assert.equal(s.week.review[0].reason, 'correction')
  assert.equal(s.fortnight.delivered, 4)
  assert.equal(s.all.delivered, 6)
  assert.equal(s.all.helpful, 1)
  assert.equal(s.all.unhelpful, 2)
  assert.equal(s.all.corrected, 2)
  assert.equal(s.all.unchanged, 0)
  assert.equal(s.all.review[0].unhelpful, 1)
  assert.deepEqual(impact([]).week.domains, [])
})

test('v3 votes survive migration without inventing task labels or correction outcomes', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'ot-feedback-'))
  const old = new Library(home)
  const r = old.save(method, a)
  const event = old.log('reuse', r, 'codex', '资料', a)
  old.vote(r.id, true, 'codex', event, a)
  old.db.exec("UPDATE activity SET data=json_remove(data,'$.helpful');PRAGMA user_version=3")
  old.close()
  const next = new Library(home)
  t.after(() => {
    next.close()
    rmSync(home, { recursive: true, force: true, maxRetries: 3 })
  })
  assert.equal(next.impact().all.helpful, 1)
  assert.equal(next.impact().all.corrected, 0)
  assert.equal(next.impact().all.domains[0].domain, '未分类')
  assert.equal(next.get(r.id).domainFeedback, undefined)
  for (let i = 0; i < 505; i++) next.log('edit', r, 'manual', '示例')
  assert.equal(next.activity().length, 500)
  assert.equal(next.impact().all.delivered, 1)
  next.evaluateDelivery(event, false)
  assert.equal(next.impact().all.unhelpful, 1)
  assert.equal(next.impact().all.helpful, 0)
  assert.throws(() => next.correction('missing', true))
})
