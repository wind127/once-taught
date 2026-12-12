import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import test, { type TestContext } from 'node:test'
import { parse as parseJsonc } from 'jsonc-parser'
import { parse as parseToml } from 'smol-toml'
import { connect, disconnect, doctor } from '../src/connections.js'

const text = (file: string) => readFileSync(file, 'utf8')
const json = (file: string) => JSON.parse(text(file))
function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "once-taught 试验 O'Neil $5 "))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const home = join(root, '个人 数据')
  const cli = join(root, '测试 CLI.mjs')
  writeFileSync(
    cli,
    `import { readFileSync } from 'node:fs'
    process.stdout.write(JSON.stringify([process.argv.slice(1), readFileSync(0, "utf8")]))`,
  )
  return { root, home, cli }
}

for (const host of ['codex', 'claude'] as const) {
  test(host + ' project configuration launches both commands and removes only owned files', (t) => {
    const { root, home, cli } = fixture(t)
    assert.equal(doctor(root, host, home).configured, false)
    assert.equal(existsSync(home), false)
    const result = connect(root, host, cli, home)
    assert.ok(result.configured)
    assert.deepEqual(connect(root, host, cli, home), result)
    const [hooks, mcp] = result.files
    const group = json(hooks).hooks.UserPromptSubmit
    assert.equal(group.length, 1)
    const hook = group[0].hooks[0]
    const service =
      host === 'codex'
        ? (parseToml(text(mcp)).mcp_servers as any)['once-taught']
        : json(mcp).mcpServers['once-taught']
    const opts = { input: '{"prompt":"确认"}', encoding: 'utf8', windowsHide: true, timeout: 30_000 } as const
    const output =
      host === 'claude'
        ? spawnSync(hook.command, hook.args, opts)
        : process.platform === 'win32'
          ? spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', hook.command], opts)
          : spawnSync('/bin/sh', ['-c', hook.command], opts)
    assert.equal(output.status, 0, output.error?.message || output.stderr)
    assert.deepEqual(JSON.parse(output.stdout), [[cli, 'hook', host, '--home', home], opts.input])
    const server = spawnSync(service.command, service.args, opts)
    assert.equal(server.status, 0, server.stderr)
    assert.deepEqual(JSON.parse(server.stdout), [[cli, 'mcp', host, '--home', home], opts.input])
    assert.equal(disconnect(root, host, home).configured, false)
    assert.equal(disconnect(root, host, home).configured, false)
    assert.ok(!existsSync(hooks) && !existsSync(mcp))
    assert.ok(!existsSync(join(root, '.' + host)))
  })

  test(host + ' restores untouched settings byte-for-byte and preserves concurrent user edits', (t) => {
    const { root, home, cli } = fixture(t)
    const [hooks, mcp] = doctor(root, host, home).files
    mkdirSync(join(root, '.' + host))
    const before =
      '{\n  "hooks": {"UserPromptSubmit":[{"hooks":[{"type":"command","command":"echo ok"}]}]}\n}\n'
    const server =
      host === 'codex'
        ? '# preserved\r\n[mcp_servers.local]\r\ncommand="node"'
        : '{"mcpServers":{"local": {"command":"node"}}}'
    writeFileSync(hooks, before)
    writeFileSync(mcp, server)
    connect(root, host, cli, home)
    assert.equal(json(hooks).hooks.UserPromptSubmit.length, 2)
    disconnect(root, host, home)
    assert.equal(text(hooks), before)
    assert.equal(text(mcp), server)
    connect(root, host, cli, home)
    writeFileSync(hooks, JSON.stringify({ ...json(hooks), extra: 'keep' }, null, 2))
    writeFileSync(
      mcp,
      host === 'codex'
        ? text(mcp) + '\n[another]\nok = true'
        : JSON.stringify({ ...json(mcp), another: { ok: true } }, null, 2),
    )
    disconnect(root, host, home)
    assert.deepEqual(json(hooks), { ...JSON.parse(before), extra: 'keep' })
    const parse = host === 'codex' ? parseToml : JSON.parse
    assert.deepEqual(structuredClone(parse(text(mcp))), {
      ...structuredClone(parse(server)),
      another: { ok: true },
    })
  })

  test(host + ' refuses malformed, conflicting or edited settings without overwriting them', (t) => {
    const { root, home, cli } = fixture(t)
    const [hooks, mcp] = doctor(root, host, home).files
    mkdirSync(join(root, '.' + host))
    const conflict =
      host === 'codex'
        ? '[mcp_servers.once-taught]\ncommand="custom"'
        : '{"mcpServers":{"once-taught":{"command":"custom"}}}'
    writeFileSync(mcp, conflict)
    assert.throws(() => connect(root, host, cli, home))
    assert.ok(!existsSync(hooks))
    assert.equal(text(mcp), conflict)
    writeFileSync(mcp, host === 'codex' ? '' : '{}')
    writeFileSync(hooks, '{ invalid')
    assert.throws(() => connect(root, host, cli, home))
    assert.equal(text(hooks), '{ invalid')
    writeFileSync(hooks, '{}')
    connect(root, host, cli, home)
    writeFileSync(mcp, conflict)
    assert.equal(doctor(root, host, home).configured, false)
    assert.throws(() => disconnect(root, host, home))
    assert.equal(text(mcp), conflict)
    assert.equal(json(hooks).hooks.UserPromptSubmit.length, 1)
  })
}

test('linked settings folders are never traversed', (t) => {
  const { root, home, cli } = fixture(t)
  mkdirSync(home)
  symlinkSync(home, join(root, '.codex'), process.platform === 'win32' ? 'junction' : 'dir')
  assert.throws(() => connect(root, 'codex', cli, home))
  assert.equal(existsSync(join(home, 'hooks.json')), false)
})

for (const host of ['codex', 'claude'] as const) {
  test(host + ' keeps new settings added to a freshly created file even after minification', (t) => {
    const { root, home, cli } = fixture(t)
    const [hooks, mcp] = connect(root, host, cli, home).files
    writeFileSync(hooks, JSON.stringify({ ...json(hooks), retain: true }))
    if (host === 'claude') writeFileSync(mcp, JSON.stringify({ ...json(mcp), retain: true }))
    disconnect(root, host, home)
    assert.equal(json(hooks).retain, true)
    assert.ok(!text(hooks).includes('OnceTaught'))
    if (host === 'claude') {
      assert.equal(json(mcp).retain, true)
      assert.ok(!text(mcp).includes('once-taught'))
    }
  })

  test(host + ' preserves annotated JSONC settings, trailing commas and BOM across concurrent edits', (t) => {
    const { root, home, cli } = fixture(t)
    const [hooks, mcp] = doctor(root, host, home).files
    mkdirSync(join(root, '.' + host))
    const initial =
      '\uFEFF{\r\n  // old\r\n  "hooks": { "UserPromptSubmit": [\r\n    {"hooks":[]}, // retained\r\n  ], },\r\n}\r\n'
    writeFileSync(hooks, initial)
    if (host === 'claude')
      writeFileSync(mcp, '\uFEFF{\r\n  "mcpServers": {"first": {"command":"node"}, // first\r\n  },\r\n}\r\n')
    connect(root, host, cli, home)
    assert.equal(parseJsonc(text(hooks).trim()).hooks.UserPromptSubmit.length, 2)
    writeFileSync(hooks, text(hooks).replace('// old', '// changed'))
    if (host === 'claude') writeFileSync(mcp, text(mcp).replace('// first', '// changed'))
    disconnect(root, host, home)
    assert.equal(text(hooks), initial.replace('// old', '// changed'))
    if (host === 'claude') {
      assert.match(text(mcp), /\/\/ changed/)
      assert.equal(parseJsonc(text(mcp).trim()).mcpServers.first.command, 'node')
    }
  })
}

test('Codex respects CRLF in existing mcp_servers and preserves user edits after EOL conversion', (t) => {
  const { root, home, cli } = fixture(t)
  const [, mcp] = doctor(root, 'codex', home).files
  mkdirSync(join(root, '.codex'))
  const original = '# preserve\r\n[mcp_servers]\r\n[mcp_servers.local]\r\ncommand = "node"\r\n'
  writeFileSync(mcp, original)
  connect(root, 'codex', cli, home)
  assert.doesNotMatch(text(mcp), /(?<!\r)\n/)
  const extra = '\n[features]\nhooks = true\n'
  writeFileSync(mcp, text(mcp).replaceAll('\r\n', '\n') + extra)
  disconnect(root, 'codex', home)
  assert.equal(text(mcp), original.replaceAll('\r\n', '\n') + extra)
})

test('Codex can remove a managed block after Windows checkout converts LF to CRLF', (t) => {
  const { root, home, cli } = fixture(t)
  const [, mcp] = doctor(root, 'codex', home).files
  mkdirSync(join(root, '.codex'))
  writeFileSync(mcp, '[mcp_servers]\n')
  connect(root, 'codex', cli, home)
  writeFileSync(mcp, text(mcp).replaceAll('\n', '\r\n') + '[features]\r\nhooks = true\r\n')
  disconnect(root, 'codex', home)
  assert.equal(text(mcp), '[mcp_servers]\r\n[features]\r\nhooks = true\r\n')
})

test('Codex leaves a line break between old and newly appended TOML without a final newline', (t) => {
  const { root, home, cli } = fixture(t)
  const [, mcp] = doctor(root, 'codex', home).files
  mkdirSync(join(root, '.codex'))
  const original = '[mcp_servers]\r\n[mcp_servers.local]\r\ncommand = "node"'
  writeFileSync(mcp, original)
  connect(root, 'codex', cli, home)
  writeFileSync(mcp, text(mcp) + '[features]\r\nhooks = true\r\n')
  disconnect(root, 'codex', home)
  assert.equal(text(mcp), original + '\r\n[features]\r\nhooks = true\r\n')
})

test('Codex retains the UTF-8 BOM of a Windows TOML file', (t) => {
  const { root, home, cli } = fixture(t)
  const [, mcp] = doctor(root, 'codex', home).files
  mkdirSync(join(root, '.codex'))
  const original = '\uFEFF[mcp_servers]\r\n'
  writeFileSync(mcp, original)
  connect(root, 'codex', cli, home)
  assert.ok(text(mcp).startsWith(original))
  disconnect(root, 'codex', home)
  assert.equal(text(mcp), original)
})
