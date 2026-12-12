import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Library, canonical } from '../src/store.js'
import type { Host, Observation } from '../src/types.js'

// Only the existing directory names are used. No assistant configuration or files are read.
const a = canonical(fileURLToPath(new URL('../docs', import.meta.url)))
const b = canonical(fileURLToPath(new URL('../examples', import.meta.url)))
const writing = '写作不要用空泛的开场'
const explicit = '以后写作都从具体事件开头。'

test('total deliveries are not truncated to the 500 most recent activities', (t) => {
  const lib = memory(t)
  const item = lib.save({ kind: 'experience', rule: writing, title: '写作' }, a)
  lib.log('reuse', item, 'codex', '写作')
  for (let i = 0; i < 500; i++) lib.log('edit', item, 'manual', '编辑')
  assert.equal(lib.activity().length, 500)
  assert.equal(lib.reuseCounts()[item.id], 1)
})

test('teaching is not reuse and repeated lookups in one turn share one delivery and one vote', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  lib.register(b, 'claude')
  const teach = submit(lib, 'codex', a, 's1', explicit)
  assert.doesNotMatch(teach.context, /具体事件/)
  const r = lib.list()[0]
  const api = lib.backend('claude')
  const { ticket } = submit(lib, 'claude', b, 's2', '写一篇新文章')
  assert.match(JSON.stringify(api.search(ticket, '写作')), /具体事件/)
  api.search(ticket, '写文章')
  const uses = lib.activity().filter((e) => e.type === 'reuse')
  assert.equal(uses.length, 1)
  assert.equal(uses[0].project, b)
  api.feedback(ticket, r.id, true)
  lib.vote(r.id, false, 'manual', uses[0].id, b, uses[0].digest)
  assert.deepEqual([lib.get(r.id).helpful, lib.get(r.id).unhelpful], [0, 1])
  submit(lib, 'claude', b, 's2', '新任务，设计海报')
  assert.throws(() => api.search(ticket, '写文章'))
})

test('an unrelated correction cannot lend its confirmation to model speculation', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  const api = lib.backend('codex')
  for (const session of ['s1', 's2']) {
    const { ticket } = submit(lib, 'codex', a, session, writing)
    const result = api.record(ticket, {
      kind: 'taste',
      title: '插画配色',
      tags: ['插画'],
      rule: '用高饱和配色绘制插画',
      scope: 'global',
      signal: 'correction',
    })
    assert.equal(result.status, 'candidate')
    assert.equal(lib.get(result.id).confirmations, 0)
  }
  assert.equal(lib.search(a, '画一张插画').length, 0)
  assert.equal(lib.search(a, '写一篇文章').length, 1)
})

test('moving a rule to a different workspace invalidates earlier feedback and resets its evidence count', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  lib.register(b, 'claude')
  submit(lib, 'codex', a, 'first', writing)
  const item = lib.list()[0]
  const moved = lib.save({ ...item, scope: 'project' }, b, item.id, 'candidate', item.version)
  assert.equal(moved.confirmations, 0)
  submit(lib, 'claude', b, 'second', writing)
  assert.equal(lib.get(item.id).status, 'candidate')
})
function memory(t: TestContext) {
  const lib = new Library('', true)
  t.after(() => lib.close())
  return lib
}

function submit(lib: Library, host: Host, cwd: string, session_id: string, prompt: string) {
  const event = { cwd, session_id, prompt, hook_event_name: 'UserPromptSubmit' }
  const context = lib.hook(host, event).hookSpecificOutput?.additionalContext
  assert.ok(context)
  const ticket = /ticket=(\w+)/.exec(context)?.[1]
  assert.ok(ticket)
  return { context, ticket }
}

test('unregistered directories, unrelated events, other hosts and subagents have no side effects', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  const e = { cwd: a, session_id: 'first', prompt: explicit, hook_event_name: 'UserPromptSubmit' }
  assert.deepEqual(lib.hook('codex', { ...e, cwd: b }), {})
  assert.deepEqual(lib.hook('claude', e), {})
  assert.deepEqual(lib.hook('codex', { ...e, hook_event_name: 'Stop' }), {})
  assert.deepEqual(lib.hook('codex', { ...e, agent_id: 'child' }), {})
  assert.deepEqual(lib.list(), [])
  assert.deepEqual(lib.activity(), [])
})

test('explicit writing and image preferences travel in both directions, without raw prompts or private examples', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  lib.register(b, 'claude')
  submit(lib, 'codex', a, 'c1', explicit)
  const [original] = lib.list()
  assert.equal(original.status, 'active')
  assert.equal(original.scope, 'global')
  const shared = lib.save(
    {
      ...original,
      before: '原文隐私',
      after: '改后隐私',
      evidence: '原因隐私',
      asset: 'demo:after',
      assetBefore: 'demo:before',
    },
    a,
    original.id,
    'active',
    original.version,
  )
  const local = lib.save({ kind: 'example', title: '写作', rule: '写作沿用内部项目暗号。' }, a)
  const { context, ticket } = submit(lib, 'claude', b, 'b1', '写一篇文章介绍新的主题。')
  assert.match(context, /具体事件/)
  assert.doesNotMatch(context, /以后写作|隐私|项目暗号|demo:/)
  const visible = lib.search(b, '写作')[0].resource
  for (const k of ['asset', 'assetBefore', 'before', 'after', 'evidence', 'project', 'source'] as const) {
    assert.equal(visible[k], '')
  }
  const backend = lib.backend('claude')
  assert.deepEqual(backend.examples(ticket, shared.id), { before: '', after: '', evidence: '', asset: '' })
  assert.throws(() => backend.examples(ticket, local.id))
  assert.throws(() => backend.feedback(ticket, local.id, true))
  assert.equal(lib.get(local.id).helpful, 0)
  submit(lib, 'claude', b, 'b2', '以后产品海报用自然光，右侧留白。')
  const reverse = submit(lib, 'codex', a, 'c2', '画一张茶具产品海报')
  assert.match(reverse.context, /自然光/)
  assert.match(reverse.context, /右侧留白/)
  const override = submit(lib, 'codex', a, 'c3', '这次茶具海报用满版构图。')
  assert.doesNotMatch(override.context, /右侧留白/)
})

test('temporary requirements are ignored, selections remain candidates and only independent corrections count', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  lib.register(a, 'claude')
  submit(lib, 'codex', a, 'one', '这次海报改用高饱和配色。')
  assert.deepEqual(lib.list(), [])
  submit(lib, 'codex', a, 'one', '喜欢第二张。')
  submit(lib, 'codex', a, 'two', '喜欢第二张。')
  const [selection] = lib.list()
  assert.equal(selection.status, 'candidate')
  assert.equal(selection.confirmations, 0)
  const earlier = submit(lib, 'codex', a, 'first', writing)
  const item = lib.list().find((r) => r.rule === writing)!
  const correction: Observation = {
    kind: item.kind,
    title: item.title,
    rule: item.rule,
    tags: item.tags,
    scope: 'project',
    signal: 'correction',
  }
  for (let n = 0; n < 5; n++) {
    const { ticket } = submit(lib, 'codex', a, 'first', writing + '。')
    lib.backend('codex').record(ticket, correction)
  }
  assert.throws(() => lib.backend('codex').record(earlier.ticket, correction))
  assert.equal(lib.get(item.id).confirmations, 1)
  assert.equal(lib.get(item.id).status, 'candidate')
  assert.deepEqual(lib.search(a, writing), [])
  submit(lib, 'claude', a, 'independent', writing)
  assert.equal(lib.get(item.id).confirmations, 2)
  assert.equal(lib.get(item.id).status, 'active')
  assert.equal(lib.search(a, writing)[0].resource.id, item.id)
})

test('global corrections combine across workspaces, and a disabled global rule cannot be silently relearned elsewhere', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  lib.register(b, 'claude')
  submit(lib, 'codex', a, 's1', writing)
  const { ticket } = submit(lib, 'claude', b, 's2', writing)
  lib.backend('claude').record(ticket, {
    kind: 'lesson',
    title: '写作经验',
    rule: writing,
    tags: ['写作'],
    signal: 'correction',
    scope: 'project',
    evidence: '项目 B 的具体证据',
  })
  assert.equal(lib.list().length, 1)
  const [rule] = lib.list()
  assert.doesNotMatch(rule.evidence, /项目 B/)
  assert.equal(rule.confirmations, 2)
  assert.equal(rule.status, 'active')
  const disabled = lib.save(rule, rule.project, rule.id, 'disabled', rule.version)
  submit(lib, 'codex', a, 's3', '以后' + writing)
  submit(lib, 'claude', b, 's4', writing)
  assert.deepEqual(lib.list(), [disabled])
  assert.deepEqual(lib.search(b, writing), [])
})

test('same project-private rule in different workspaces keeps separate evidence and counts', (t) => {
  const lib = memory(t)
  const fields: Observation = {
    kind: 'example',
    title: '写作规范',
    rule: writing,
    tags: ['写作'],
    scope: 'global',
    signal: 'correction',
  }
  const first = lib.observe({ ...fields, before: '例子A' }, a, '1', 'codex')
  const second = lib.observe({ ...fields, before: '例子B' }, b, '2', 'claude')
  assert.notEqual(first.id, second.id)
  assert.equal(first.scope, 'project')
  assert.equal(second.scope, 'project')
  assert.equal(lib.get(first.id).confirmations, 1)
  assert.equal(lib.get(second.id).before, '例子B')
  assert.throws(() => lib.visible(first, b))
})

test('rewriting a candidate starts a new confirmation count, preserves snapshots and rejects stale edits', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  submit(lib, 'codex', a, 'one', writing)
  const [original] = lib.list()
  const changed = lib.save(
    { ...original, rule: '写作不要用过于繁复的措辞' },
    a,
    original.id,
    'candidate',
    original.version,
  )
  assert.deepEqual(lib.versions(original.id), [changed, original])
  assert.throws(() => lib.save(original, a, original.id, 'active', original.version))
  assert.deepEqual(lib.get(original.id), changed)
  assert.equal(changed.confirmations, 0)
  submit(lib, 'codex', a, 'two', changed.rule)
  const next = lib.get(original.id)
  assert.equal(next.confirmations, 1)
  assert.equal(next.status, 'candidate')
})

test('delivery is distinct from feedback and changing a vote adjusts both counters once', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  const r = lib.save({ title: '写作经验', kind: 'experience', rule: writing }, a)
  const { ticket } = submit(lib, 'codex', a, 's1', '写一篇文章')
  const mcp = lib.backend('codex')
  assert.ok(lib.activity().some((entry) => entry.type === 'reuse' && entry.resourceId === r.id))
  assert.equal(lib.get(r.id).helpful, 0)
  mcp.feedback(ticket, r.id, true)
  mcp.feedback(ticket, r.id, true)
  assert.equal(lib.get(r.id).helpful, 1)
  mcp.feedback(ticket, r.id, false)
  assert.equal(lib.get(r.id).helpful, 0)
  assert.equal(lib.get(r.id).unhelpful, 1)
  const next = submit(lib, 'codex', a, 's2', '写一篇文章')
  mcp.feedback(next.ticket, r.id, true)
  assert.equal(lib.get(r.id).helpful, 1)
  assert.equal(lib.get(r.id).unhelpful, 1)
  assert.equal(lib.activity().filter((entry) => entry.type === 'feedback').length, 3)
})

test('tickets are host-bound, expire, and remain revoked after disconnect and reconnect', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  lib.register(a, 'claude')
  const codex = lib.backend('codex')
  const claude = lib.backend('claude')
  const old = submit(lib, 'codex', a, 's1', '写一篇文章').ticket
  const other = submit(lib, 'claude', a, 's2', '写一篇文章').ticket
  assert.throws(() => claude.search(old, writing))
  assert.throws(() => codex.search(other, writing))
  lib.register(a, 'codex', false)
  lib.register(a, 'codex')
  assert.throws(() => codex.search(old, writing))
  assert.deepEqual(claude.search(other, writing), [])
  lib.db.exec('UPDATE tickets SET expires = 0')
  assert.throws(() => claude.search(other, writing))
})

test('tickets do not persist raw turns and imported observation snippets are sanitized before storage', (t) => {
  const lib = memory(t)
  lib.register(a, 'codex')
  const { ticket, context } = submit(
    lib,
    'codex',
    a,
    'synthetic-private-session',
    '请把这段写作示例给 testperson@example.invalid，编号 ORCHID.',
  )
  assert.doesNotMatch(context, /testperson|ORCHID/)
  assert.deepEqual(lib.list(), [])
  const rows = lib.db.prepare('SELECT * FROM tickets').all()
  const serialized = JSON.stringify(rows)
  assert.doesNotMatch(serialized, /testperson|ORCHID|synthetic-private-session/)
  assert.ok(!serialized.includes(ticket))
  const observation: Observation = {
    kind: 'example',
    title: '段落开头',
    tags: ['写作'],
    rule: writing,
    signal: 'inferred',
    scope: 'project',
    before: '请联系 testperson@example.invalid 查看明细。',
    evidence: '机密字段 password=sample-private-value',
  }
  const api = lib.backend('codex')
  assert.throws(() => api.record(ticket, observation), /不记录/)
  assert.deepEqual(lib.list(), [])
  const cleanTurn = submit(lib, 'codex', a, 'ordinary', '比较这两个开头。')
  const { id } = api.record(cleanTurn.ticket, observation)
  assert.doesNotMatch(
    JSON.stringify([lib.get(id), lib.versions(id), lib.activity()]),
    /testperson|sample-private-value/,
  )
})
