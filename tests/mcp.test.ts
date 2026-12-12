import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { createMcp, type McpBackend } from '../src/mcp.js'
import { Library, canonical } from '../src/store.js'

const ticket = 'test-session-ticket'
const choice = { kind: 'taste', title: '海报选择', rule: '本次选择第二张海报', signal: 'choice' }

async function fixture(t: TestContext, overrides: Partial<McpBackend> = {}) {
  const calls: unknown[][] = []
  const server = createMcp({
    search(...args) {
      calls.push(['search', ...args])
      return [{ id: 'r1' }]
    },
    record(...args) {
      calls.push(['record', ...args])
      return { status: 'candidate' }
    },
    discover(...args) {
      calls.push(['discover', ...args])
      return []
    },
    examples(...args) {
      calls.push(['examples', ...args])
      return { after: '从事件切入' }
    },
    feedback(...args) {
      calls.push(['feedback', ...args])
      return { ok: true }
    },
    ...overrides,
  })
  const client = new Client({ name: 'once-taught-test', version: '1' })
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
    return { failed: result.isError ?? false, text: first.text }
  }
  return { calls, client, call }
}

test('MCP advertises five tools with a mandatory hook ticket and rejects missing credentials', async (t) => {
  const { client, call, calls } = await fixture(t)
  const { tools } = await client.listTools()
  const samples: Record<string, Record<string, unknown>> = {
    search_resources: { query: '海报构图' },
    record_observation: choice,
    discover_edits: { domain: '写作', before: 'alpha', after: 'beta' },
    get_examples: { id: 'r1' },
    report_feedback: { id: 'r1', helpful: true },
  }
  assert.deepEqual(tools.map((tool) => tool.name).sort(), Object.keys(samples).sort())
  for (const tool of tools) {
    assert.ok(tool.inputSchema.required?.includes('ticket'))
    assert.equal((await call(tool.name, samples[tool.name])).failed, true)
  }
  assert.deepEqual(calls, [])
})

test('MCP dispatches typed calls, keeps a bare choice project-local and preserves negative feedback', async (t) => {
  const { calls, call } = await fixture(t)
  assert.deepEqual(JSON.parse((await call('search_resources', { ticket, query: '  产品海报  ' })).text), [
    { id: 'r1' },
  ])
  assert.deepEqual(JSON.parse((await call('record_observation', { ticket, ...choice })).text), {
    status: 'candidate',
  })
  assert.deepEqual(JSON.parse((await call('get_examples', { ticket, id: 'r1' })).text), {
    after: '从事件切入',
  })
  assert.equal((await call('report_feedback', { ticket, id: 'r1', helpful: false })).failed, false)
  assert.deepEqual(calls, [
    ['search', ticket, '产品海报'],
    ['record', ticket, { ...choice, scope: 'project', tags: [] }],
    ['examples', ticket, 'r1'],
    ['feedback', ticket, 'r1', false],
  ])
})

test('MCP rejects attempts to change workspace or promote a resource and rejects malformed payloads', async (t) => {
  const { calls, call } = await fixture(t)
  for (const invalid of [
    { project: 'other' },
    { status: 'active' },
    { signal: 'auto' },
    { title: ' ' },
    { before: 'x'.repeat(401) },
  ]) {
    assert.equal((await call('record_observation', { ticket, ...choice, ...invalid })).failed, true)
  }
  assert.equal((await call('search_resources', { ticket: ' ', query: 'poster' })).failed, true)
  assert.equal((await call('report_feedback', { ticket, id: 'r1', helpful: 'false' })).failed, true)
  assert.deepEqual(calls, [])
})

test('edit discovery accepts only authorized short edits and never saves either excerpt', async (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  const cwd = canonical('.')
  lib.register(cwd, 'codex')
  const { call } = await fixture(t, lib.backend('codex'))
  function turn(prompt: string) {
    const reply = lib.hook('codex', { cwd, session_id: 'edit', hook_event_name: 'UserPromptSubmit', prompt })
    return /ticket=(\w+)/.exec(reply.hookSpecificOutput?.additionalContext ?? '')![1]
  }
  const data = { domain: '写作', before: '**青山测试稿件**', after: '青山测试稿件' }
  const blocked = turn('不要记录这一轮')
  assert.ok((await call('discover_edits', { ticket: blocked, ...data })).failed)
  const ticket = turn('对比这两段内容')
  for (const bad of [
    { ticket: blocked },
    { project: 'other' },
    { domain: 'invalid' },
    { before: 'x'.repeat(401) },
  ])
    assert.ok((await call('discover_edits', { ticket, ...data, ...bad })).failed)
  for (let i = 0; i < 2; i++) {
    const result = await call('discover_edits', { ticket, ...data })
    assert.equal(result.failed, false)
    assert.equal(JSON.parse(result.text)[0].status, 'candidate')
  }
  assert.equal(lib.list().length, 1)
  assert.deepEqual(lib.search(cwd, '写文章'), [])
  assert.doesNotMatch(
    JSON.stringify([lib.list(), lib.activity(), lib.versions(lib.list()[0].id)]),
    /青山测试稿件/,
  )
})

test('MCP masks backend exceptions and remains available for a later call', async (t) => {
  const { call } = await fixture(t, {
    search(token) {
      throw new Error('Private database path, expired token ' + token)
    },
  })
  const result = await call('search_resources', { ticket, query: '海报' })
  assert.equal(result.failed, true)
  assert.doesNotMatch(result.text, /Private database|test-session-ticket/)
  assert.equal((await call('get_examples', { ticket, id: 'r1' })).failed, false)
})

test('real hook tickets scope examples and prevent a model from promoting an observation', async (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  const project = canonical(process.cwd())
  lib.register(project, 'codex')
  lib.register(project, 'claude')
  const own = lib.save({ kind: 'example', title: '菜单', rule: '保留一段留白。', before: '满版' }, project)
  const foreign = lib.save(
    { kind: 'example', title: '邀请函', rule: '请提前预留时间。', before: '花纹' },
    'other-project',
  )
  const hook = lib.hook('codex', {
    cwd: project,
    session_id: 'session',
    hook_event_name: 'UserPromptSubmit',
    prompt: '做一张产品海报',
  })
  const token = /ticket=(\w+)/.exec(hook.hookSpecificOutput?.additionalContext ?? '')?.[1]
  assert.ok(token)
  const codex = await fixture(t, lib.backend('codex'))
  const claude = await fixture(t, lib.backend('claude'))
  const args = { ticket: token, id: own.id }
  assert.equal((await claude.call('get_examples', args)).failed, true)
  assert.equal((await codex.call('get_examples', { ...args, id: foreign.id })).failed, true)
  assert.equal(JSON.parse((await codex.call('get_examples', args)).text).before, '满版')
  const saved = await codex.call('record_observation', {
    ...choice,
    ticket: token,
    scope: 'global',
    signal: 'explicit',
  })
  const resource = lib.get(JSON.parse(saved.text).id)
  assert.equal(resource.project, project)
  assert.equal(resource.scope, 'project')
  assert.equal(resource.status, 'candidate')
  lib.register(project, 'codex', false)
  assert.equal((await codex.call('get_examples', args)).failed, true)
})
