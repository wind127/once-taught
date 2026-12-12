import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { createMcp } from '../src/mcp.js'
import { markdown, pack, unpack } from '../src/packs.js'
import { Library, canonical } from '../src/store.js'
import type { Observation } from '../src/types.js'

const a = canonical(fileURLToPath(new URL('../docs', import.meta.url)))
const b = canonical(fileURLToPath(new URL('../examples', import.meta.url)))
const method: Observation = {
  kind: 'workflow',
  title: '交付复核',
  rule: '先比对清单，再确认变更。',
  tags: [],
  domains: ['编程'],
  checks: ['至少核对一个失败分支'],
  scope: 'project',
  signal: 'explicit',
}

test('checks respect current constraints and distinct exclusions survive a pack round trip', (t) => {
  const lib = memory(t)
  const base = { ...method, rule: '导出前检查视频画面', domains: ['视频'], checks: ['成片必须包含字幕'] }
  const first = lib.save({ ...base, avoid: '不要配乐' }, a)
  const second = lib.save({ ...base, avoid: '不要转场' }, a)
  assert.equal(lib.search(a, '这次视频不要字幕').length, 0)
  assert.equal(lib.search(a, '剪辑视频').length, 2)
  const imported = unpack(memory(t), pack([first, second]), b)
  assert.deepEqual(
    imported.map((r) => r.avoid),
    [first.avoid, second.avoid],
  )
})

test('private identifier values cannot escape through checks in a default export', (t) => {
  const lib = memory(t)
  const r = lib.save({ ...method, checks: ['验证码为654321', 'Verification code is 222333'] }, a)
  assert.doesNotMatch(JSON.stringify(r) + pack([r]) + markdown([r]), /654321|222333/)
})

function memory(t: TestContext) {
  const lib = new Library('', true)
  t.after(() => lib.close())
  lib.register(a, 'codex')
  lib.register(b, 'codex')
  return lib
}

function turn(lib: Library, cwd: string, prompt: string) {
  const hook = lib.hook('codex', { cwd, prompt, session_id: 'session', hook_event_name: 'UserPromptSubmit' })
  const context = hook.hookSpecificOutput?.additionalContext
  assert.ok(context)
  const ticket = /ticket=(\w+)/.exec(context)?.[1]
  assert.ok(ticket)
  return { ticket, context }
}

test('v2 upgrade rebuilds search, preserves disabled rules and expires old tickets once', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ot-workflows-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  const old = new Library(dir)
  let activeId: string, disabledId: string, stale: string
  const rule = '做会议纪要时，先核对决议'
  try {
    old.register(a, 'codex')
    activeId = old.save({ kind: 'lesson', title: '编程', rule: '代码修改要附上验证结果。' }, a).id
    disabledId = old.save(
      { kind: 'workflow', title: '讨论', rule, scope: 'global' },
      a,
      undefined,
      'disabled',
    ).id
    stale = turn(old, a, '修改代码').ticket
    old.backend('codex').feedback(stale, activeId, true)
    // A v2 file has no applicability fields or domain table. Seed a stale full-text index.
    old.db.exec(
      "UPDATE resources SET data=json_remove(data,'$.domains','$.checks');" +
        "UPDATE revisions SET data=json_remove(data,'$.domains','$.checks');" +
        "UPDATE terms SET words='stale'; DROP TABLE resource_domains; PRAGMA user_version=2",
    )
  } finally {
    old.close()
  }
  const upgraded = new Library(dir)
  let fresh: string
  try {
    assert.equal(upgraded.db.prepare('PRAGMA user_version').get()?.user_version, 4)
    assert.throws(() => upgraded.backend('codex').search(stale, 'code'))
    assert.equal(upgraded.get(activeId).helpful, 1)
    assert.equal(upgraded.reuseCounts()[activeId], 1)
    assert.equal(upgraded.search(a, 'Refactor this code')[0]?.resource.id, activeId)
    const disabled = upgraded.get(disabledId)
    assert.equal(disabled.status, 'disabled')
    assert.equal(disabled.domains, undefined)
    fresh = turn(upgraded, a, '以后' + rule + '。').ticket
    assert.equal(upgraded.list().length, 2)
    assert.deepEqual(upgraded.versions(disabledId), [disabled])
    assert.deepEqual(upgraded.search(a, '整理会议纪要'), [])
  } finally {
    upgraded.close()
  }
  const reopened = new Library(dir)
  try {
    assert.equal(reopened.backend('codex').search(fresh, 'code')[0]?.id, activeId)
  } finally {
    reopened.close()
  }
})

test('v2 JSON and Markdown preserve independent domains and checks, including alongside a v1 method', (t) => {
  const src = memory(t)
  const variants = [
    { ...method, checks: [], domains: [] },
    { ...method, domains: ['编程', '发布校验'] },
    { ...method, domains: ['视频'] },
    { ...method, domains: ['视频'], checks: ['核对时间码', '复核帧率'] },
  ].map((item) => src.save(item, a))
  assert.equal(JSON.parse(pack([variants[0]])).version, 1)
  assert.equal(JSON.parse(pack(variants)).version, 2)
  for (const encode of [pack, markdown]) {
    const dest = memory(t)
    const imported = unpack(dest, encode(variants), b)
    assert.equal(imported.length, variants.length)
    assert.equal(pack(imported), pack(variants))
    assert.ok(imported.every((r) => r.scope === 'project' && r.project === b && r.status === 'candidate'))
    const [legacy, first, second, third] = imported
    const disabled = dest.save(first, b, first.id, 'disabled', first.version)
    const reordered = { ...variants[1], domains: ['发布校验', '编程'] }
    assert.deepEqual(unpack(dest, encode([reordered, ...variants]), b), [])
    assert.deepEqual(dest.get(first.id), disabled)
    for (const item of [second, third]) dest.save(item, b, item.id, 'active', item.version)
    const found = dest.search(b, '剪一段视频')
    assert.deepEqual(new Set(found.map((hit) => hit.resource.id)), new Set([second.id, third.id]))
    assert.equal(dest.get(legacy.id).status, 'candidate')
    assert.deepEqual(dest.search(a, '剪一段视频'), [])
  }
})

test('invalid v2 entries cannot partially import or smuggle new fields through the v1 format', (t) => {
  const lib = memory(t)
  const [entry] = JSON.parse(pack([lib.save(method, a)])).resources
  const dest = memory(t)
  for (const fields of [{ checks: [' '] }, { domains: ['x'] }, { status: 'active' }, { scope: 'global' }]) {
    const invalid = { ...entry, ...fields }
    const payload = { format: 'once-taught', version: 2, resources: [entry, invalid] }
    assert.throws(() => unpack(dest, JSON.stringify(payload), b))
  }
  assert.throws(() =>
    unpack(dest, JSON.stringify({ format: 'once-taught', version: 1, resources: [entry] }), b),
  )
  assert.deepEqual(dest.list(), [])
  assert.deepEqual(dest.activity(), [])
})

test('corroboration stays with the exact workflow even when other methods have the same rule', (t) => {
  const lib = memory(t)
  const correction = { ...method, signal: 'correction' } as const
  const first = lib.observe(correction, a, 'one', 'codex')
  const otherDomain = lib.observe({ ...correction, domains: ['教学'] }, a, 'two', 'claude')
  const otherCheck = lib.observe({ ...correction, checks: ['复核路径'] }, a, 'three', 'codex')
  assert.equal(lib.list().length, 3)
  assert.ok(lib.list().every((r) => r.status === 'candidate' && r.confirmations === 1))
  const confirmed = lib.observe(correction, a, 'four', 'claude')
  assert.equal(confirmed.id, first.id)
  assert.equal(confirmed.status, 'active')
  assert.deepEqual(lib.get(otherDomain.id), otherDomain)
  assert.deepEqual(lib.get(otherCheck.id), otherCheck)
})

test('declared domains are alternatives and exclude unrelated matches even on identical wording', (t) => {
  const lib = memory(t)
  const saved = lib.save({ ...method, domains: ['编程', '电子表格', 'Press QA'] }, a)
  for (const prompt of ['Refactor this code', '做一份工作簿', 'Run PRESS QA']) {
    assert.equal(lib.search(a, prompt)[0]?.resource.id, saved.id)
  }
  for (const prompt of [method.rule, '写一篇交付复核文章', 'Express QA', 'without Press QA']) {
    assert.deepEqual(lib.search(a, prompt), [])
  }
  assert.deepEqual(lib.search(b, 'Run Press QA'), [])
})

test('an explicitly taught custom task applies to a new turn without leaking its teaching evidence', (t) => {
  const lib = memory(t)
  const taught = turn(lib, a, '以后做【丝网印刷】时，先确认网版编号。')
  const [item] = lib.list()
  assert.equal(item.status, 'active')
  assert.deepEqual(item.domains, ['丝网印刷'])
  assert.doesNotMatch(taught.context, /网版编号/)
  assert.deepEqual(lib.backend('codex').search(taught.ticket, '丝网印刷'), [])
  assert.deepEqual(lib.search(b, '核对网版编号'), [])
  const next = turn(lib, b, '丝网印刷怎么准备？')
  assert.match(next.context, /网版编号/)
  assert.equal(lib.search(b, '丝网印刷')[0]?.resource.evidence, '')
})

for (const [change, fields, query] of [
  ['domains', { domains: ['视频'] }, '剪一条视频'],
  ['checks', { checks: ['核对全部失败分支'] }, '修改代码'],
  ['scope', { scope: 'global' }, '修改代码'],
] as const) {
  test(
    'changing ' + change + ' invalidates previous confirmations and votes even inside one workspace',
    (t) => {
      const lib = memory(t)
      const item = lib.observe(method, a, 'teaching', 'codex')
      const api = lib.backend('codex')
      const { ticket } = turn(lib, a, '修改代码')
      api.feedback(ticket, item.id, true)
      const voted = lib.get(item.id)
      assert.deepEqual([voted.confirmations, voted.helpful], [1, 1])
      const edited = lib.save({ ...voted, ...fields }, a, item.id, 'active', voted.version)
      assert.throws(() => api.feedback(ticket, item.id, false), /已改写/)
      assert.deepEqual([edited.confirmations, edited.helpful, edited.unhelpful], [0, 0, 0])
      if (change === 'domains') assert.deepEqual(lib.search(a, '修改代码'), [])
      assert.equal(api.search(ticket, query)[0]?.id, item.id)
      api.feedback(ticket, item.id, false)
      assert.equal(lib.get(item.id).unhelpful, 1)
      assert.equal(lib.reuseCounts()[item.id], 2)
    },
  )
}

test('an identifying check confines an otherwise shareable observation to its source workspace', (t) => {
  const lib = memory(t)
  const local = lib.observe({ ...method, scope: 'global', checks: ['与客户约定的版本一致'] }, a, 's', 'codex')
  assert.equal(local.scope, 'project')
  assert.equal(lib.search(a, '修改代码')[0]?.resource.id, local.id)
  assert.deepEqual(lib.search(b, '修改代码'), [])
})

test('MCP preserves validated checks, rejects overlong lists and cannot publish model observations', async (t) => {
  const lib = memory(t)
  const server = createMcp(lib.backend('codex'))
  const client = new Client({ name: 'workflow-test', version: '1' })
  const [left, right] = InMemoryTransport.createLinkedPair()
  t.after(async () => {
    await client.close()
    await server.close()
  })
  await server.connect(left)
  await client.connect(right)
  async function call(name: string, args: Record<string, unknown>) {
    const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }))
    const first = result.content[0]
    assert.equal(first.type, 'text')
    return { failed: !!result.isError, text: first.text }
  }
  const { ticket } = turn(lib, a, '修改代码')
  const args = { ticket, ...method, scope: 'global', domains: ['编程', '发布校验'] }
  for (const invalid of [{ domains: [' '] }, { checks: Array(9).fill('检查') }]) {
    assert.equal((await call('record_observation', { ...args, ...invalid })).failed, true)
  }
  assert.deepEqual(lib.list(), [])
  const saved = await call('record_observation', args)
  assert.equal(saved.failed, false)
  const item = lib.get(JSON.parse(saved.text).id)
  assert.deepEqual([item.status, item.scope, item.confirmations], ['candidate', 'project', 0])
  assert.deepEqual(item.domains, args.domains)
  assert.deepEqual(item.checks, args.checks)
  lib.save(item, a, item.id, 'active', item.version)
  const next = turn(lib, a, '做一次发布校验')
  assert.match(next.context, /至少核对一个失败分支/)
  const result = await call('search_resources', { ticket: next.ticket, query: '修改代码' })
  assert.equal(result.failed, false)
  const [hit] = JSON.parse(result.text)
  assert.deepEqual(hit.domains, args.domains)
  assert.deepEqual(hit.checks, args.checks)
  const other = turn(lib, b, '做一次发布校验')
  assert.doesNotMatch(other.context, /至少核对一个失败分支/)
  assert.equal(
    (await call('report_feedback', { ticket: other.ticket, id: item.id, helpful: true })).failed,
    true,
  )
  assert.equal(lib.get(item.id).helpful, 0)
})
