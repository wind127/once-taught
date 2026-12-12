import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { parse as toml } from 'smol-toml'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { Library, canonical } from '../src/store.js'

const script = fileURLToPath(new URL('../dist/cli.js', import.meta.url))
type Host = 'codex' | 'claude'
type Command = { command: string; args: string[] }
const text = (file: string) => readFileSync(file, 'utf8')

test('CLI export keeps shared methods but limits examples to the selected workspace', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ot-export-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  const home = join(dir, 'library')
  const project = join(dir, 'project A')
  const other = join(dir, 'project B')
  mkdirSync(project)
  mkdirSync(other)
  const lib = new Library(home)
  try {
    for (const [origin, label] of [
      [canonical(project), 'A'],
      [canonical(other), 'B'],
      ['@local', 'Local'],
    ]) {
      lib.save(
        {
          kind: 'habit',
          title: label,
          rule: 'Shared-' + label,
          scope: 'global',
          before: 'Before-' + label,
          after: 'After-' + label,
        },
        origin,
      )
    }
    lib.save({ kind: 'habit', title: 'Private', rule: 'Project-only-B' }, canonical(other))
  } finally {
    lib.close()
  }
  for (const ext of ['md', 'json']) {
    for (const local of [true, false]) {
      const path = join(dir, String(local) + '.' + ext)
      const run = spawnSync(
        process.execPath,
        [script, 'export', path, '--home', home, '--examples', ...(local ? [] : ['--workspace', project])],
        { encoding: 'utf8', windowsHide: true, timeout: 30000 },
      )
      assert.equal(run.status, 0, run.stderr)
      assert.equal(JSON.parse(run.stdout).exported, 3)
      const result = text(path)
      assert.doesNotMatch(result, /Project-only-B/)
      for (const label of ['A', 'B', 'Local']) {
        assert.ok(result.includes('Shared-' + label))
        for (const side of ['Before-', 'After-']) {
          assert.equal(result.includes(side + label), label === (local ? 'Local' : 'A'), side + label)
        }
      }
    }
  }
})

test('built CLI transfers guidance both ways via installed hooks and gates live MCP tools by host', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'once-taught-cli-'))
  const home = join(dir, 'isolated home')
  const workspace = join(dir, '图文 studio')
  mkdirSync(workspace)
  const clients: Client[] = []
  t.after(async () => {
    await Promise.all(clients.map((client) => client.close()))
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const run = (cmd: string, args: string[], input = '') => {
    const out = spawnSync(cmd, args, {
      cwd: workspace,
      windowsHide: true,
      encoding: 'utf8',
      timeout: 30_000,
      input,
    })
    assert.equal(out.status, 0, out.error?.message || out.stderr)
    return JSON.parse(out.stdout)
  }
  const cli = (...args: string[]) =>
    run(process.execPath, [script, ...args, '--home', home, '--workspace', workspace])
  assert.equal(cli('init').ready, true)

  async function install(host: Host) {
    const {
      files: [hooks, mcp],
      configured,
    } = cli('connect', host)
    assert.equal(configured, true)
    assert.equal(cli('doctor', host).registered, true)
    const action = JSON.parse(text(hooks)).hooks.UserPromptSubmit[0].hooks[0]
    const server: Command =
      host === 'codex'
        ? (toml(text(mcp)).mcp_servers as any)['once-taught']
        : JSON.parse(text(mcp)).mcpServers['once-taught']
    const hook = (session: string, prompt: string, cwd = workspace) => {
      const event = JSON.stringify({ hook_event_name: 'UserPromptSubmit', cwd, prompt, session_id: session })
      if (host === 'claude') return run(action.command, action.args, event)
      return process.platform === 'win32'
        ? run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', action.command], event)
        : run('/bin/sh', ['-c', action.command], event)
    }
    const client = new Client({ name: 'isolated-' + host, version: '1' })
    clients.push(client)
    await client.connect(new StdioClientTransport({ ...server, cwd: workspace, stderr: 'ignore' }))
    const call = async (name: string, args: Record<string, unknown>) => {
      const response = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }))
      const result = response.content[0]
      assert.equal(result.type, 'text')
      return response.isError ? null : JSON.parse(result.text)
    }
    return { hook, call }
  }

  const codex = await install('codex')
  const claude = await install('claude')
  codex.hook('a', '以后写产品介绍时从具体事件开头。')
  const writing = claude.hook('b', '请写一段茶具产品介绍。').hookSpecificOutput.additionalContext
  assert.match(writing, /具体事件/)
  claude.hook('c', '以后绘制海报用柔和侧光。')
  const poster = codex.hook('d', '绘制一张咖啡海报。').hookSpecificOutput.additionalContext
  assert.match(poster, /柔和侧光/)
  assert.doesNotMatch(poster, /具体事件/)
  assert.deepEqual(claude.hook('e', '绘制一张海报。', dir), {})

  const ticket = /ticket=([a-f0-9]+)/.exec(poster)?.[1]
  assert.ok(ticket)
  const search = { ticket, query: '绘制海报' }
  assert.equal(await claude.call('search_resources', search), null)
  const [match] = await codex.call('search_resources', search)
  assert.match(match.rule, /柔和侧光/)
  assert.equal((await codex.call('get_examples', { ticket, id: match.id })).before, '')
  const choice = await codex.call('record_observation', {
    ticket,
    title: '选择海报',
    kind: 'example',
    rule: '选择了第二张海报',
    signal: 'choice',
  })
  assert.equal(choice.status, 'candidate')
  assert.deepEqual(await codex.call('report_feedback', { ticket, id: match.id, helpful: true }), { ok: true })

  assert.equal(cli('disconnect', 'codex').configured, false)
  assert.equal(await codex.call('search_resources', search), null)
  assert.deepEqual(codex.hook('f', '请画一张海报。'), {})
  assert.match(claude.hook('g', '写产品介绍。').hookSpecificOutput.additionalContext, /具体事件/)
  assert.equal(cli('disconnect', 'claude').configured, false)
  assert.deepEqual(cli('init').connections, [])
})
