#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { Library, canonical } from './store.js'
import { connect, doctor, disconnect } from './connections.js'
import { pack, markdown, unpack } from './packs.js'
import { version } from './version.js'
import { pairedTrial } from './trial.js'
import { discover, revisionInput } from './discover.js'
import { isExpired } from './lifecycle.js'

const help = [
  'OnceTaught · v' + version,
  '  init | serve [--port 4272] [--demo]',
  '  connect|doctor|disconnect codex|claude [--workspace PATH]',
  '  export FILE.json|FILE.md [--examples] [--workspace PATH]',
  '  import FILE [--workspace PATH]',
  '  trial FILE.json  (summarize paired correction counts offline)',
  '  discover FILE.json  (preview methods from a revision offline)',
  '  --home PATH overrides ONCE_TAUGHT_HOME and ~/.once-taught',
  '  Run only in trusted workspaces. Review installed hooks and MCP settings in each assistant.',
].join('\n')
const print = (value: unknown) => console.log(JSON.stringify(value, null, 2))
async function main() {
  const {
    positionals: [action, arg],
    values,
  } = parseArgs({
    allowPositionals: true,
    options: {
      workspace: { type: 'string' },
      home: { type: 'string' },
      port: { type: 'string' },
      demo: { type: 'boolean' },
      examples: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  })
  if (values.version) return console.log(version)
  if (values.help || !action) return console.log(help)
  if (action === 'trial' || action === 'discover') {
    if (!arg) throw Error(action === 'trial' ? '请指定试用记录文件' : '请指定修改前后的 JSON 文件')
    let data: unknown
    try {
      data = JSON.parse(readFileSync(arg, 'utf8').replace(/^\uFEFF/, ''))
    } catch {
      throw Error(
        action === 'trial'
          ? '无法读取试用记录，请使用 UTF-8 JSON 文件'
          : '无法读取改稿，请使用 UTF-8 JSON 文件',
      )
    }
    if (action === 'discover') {
      const parsed = revisionInput.safeParse(data)
      if (!parsed.success) throw Error('请指定内置任务领域和两段不超过 4000 字的文本')
      return print(discover(parsed.data))
    }
    return print(pairedTrial(data))
  }
  const home = resolve(values.home || process.env.ONCE_TAUGHT_HOME || join(homedir(), '.once-taught'))
  const demo = action === 'serve' && values.demo === true
  const lib = new Library(home, demo)
  let live = false
  try {
    if (action === 'init') return print({ home, ready: true, connections: lib.workspaces() })
    if (action === 'serve') {
      const { server } = await import('./http.js')
      if (demo) (await import('./demo.js')).seed(lib)
      const port = Number(values.port ?? (demo ? 4273 : 4272))
      if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid port')
      const http = server(lib)
      http.once('error', (err) => {
        console.error(err.message)
        lib.close()
        process.exitCode = 1
      })
      http.listen(port, '127.0.0.1', () => {
        const addr = http.address()
        if (addr && typeof addr === 'object')
          console.log('OnceTaught' + (demo ? ' · demo' : '') + ' http://127.0.0.1:' + addr.port)
      })
      live = true
      return
    }
    if (action === 'export' || action === 'import') {
      if (!arg) throw Error('Specify a file path')
      const project = values.workspace ? canonical(values.workspace) : '@local'
      if (action === 'import')
        return print({ imported: unpack(lib, readFileSync(arg, 'utf8'), project).length })
      const resources = lib
        .list()
        .filter(
          (r) => r.status === 'active' && !isExpired(r) && (r.project === project || r.scope === 'global'),
        )
        .map((r) => lib.visible(r, project))
      const text = (arg.endsWith('.md') ? markdown : pack)(resources, values.examples)
      writeFileSync(arg, text, { flag: 'wx', mode: 0o600 })
      return print({ exported: resources.length, file: arg })
    }
    if (arg !== 'codex' && arg !== 'claude') throw Error(help)
    if (action === 'hook') {
      const event = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''))
      return print(lib.hook(arg, event))
    }
    if (action === 'mcp') {
      await (await import('./mcp.js')).serveMcp(lib.backend(arg))
      live = true
      return
    }
    const root = canonical(values.workspace ?? '.')
    if (action === 'connect') {
      const result = connect(root, arg, fileURLToPath(import.meta.url), home)
      lib.register(root, arg)
      return print(result)
    }
    if (action === 'disconnect') {
      lib.register(root, arg, false)
      return print(disconnect(root, arg, home))
    }
    if (action === 'doctor') {
      const registered = lib.workspaces().some((w) => w.host === arg && w.project === root)
      return print({ ...doctor(root, arg, home), registered })
    }
    throw Error(help)
  } finally {
    if (!live) lib.close()
  }
}
main().catch((err: unknown) => {
  if (process.argv[2] === 'hook') return print({})
  console.error(err instanceof Error ? err.message : 'OnceTaught failed')
  process.exitCode = 1
})
