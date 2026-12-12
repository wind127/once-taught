import { createHash, randomUUID } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import {
  applyEdits,
  createScanner,
  findNodeAtLocation,
  modify,
  parse,
  parseTree,
  SyntaxKind,
  type ParseError,
} from 'jsonc-parser'
import { parse as parseToml, stringify as toml } from 'smol-toml'

type Host = 'codex' | 'claude'
type File = { path: string; text: string | null }
type Change = File & { next: string | null }
type Install = { node: string; cli: string; home: string; host: Host }
type Receipt = Install & { createdDir: boolean; files: Undo[] }
type Undo = { offset: number; length: number; original: string | null; applied?: string }
const name = 'once-taught'
const submit = ['hooks', 'UserPromptSubmit']
const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const object = (value: unknown) => !!value && typeof value === 'object' && !Array.isArray(value)

function read(path: string): File {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return { path, text: null }
  if (!stat.isFile() || stat.nlink !== 1) throw Error(`Refusing linked or non-regular file: ${path}`)
  return { path, text: readFileSync(path, 'utf8') }
}

function scope(root: string, host: Host, home: string) {
  if (host !== 'codex' && host !== 'claude') throw Error('Expected codex or claude')
  root = realpathSync.native(root)
  home = resolve(home)
  const dir = join(root, '.' + host)
  const stat = lstatSync(dir, { throwIfNoEntry: false })
  if (stat && !stat.isDirectory()) throw Error(`Refusing non-directory or linked settings: ${dir}`)
  const key = sha(process.platform === 'win32' ? root.toLowerCase() : root)
  const receipt = read(join(home, 'connections', host + '-' + key + '.json'))
  const installation: Receipt | undefined = receipt.text === null ? undefined : JSON.parse(receipt.text)
  if (installation && (installation.host !== host || installation.home !== home))
    throw Error('Connection receipt mismatch')
  return {
    root,
    home,
    host,
    dir,
    receipt,
    installation,
    hook: read(join(dir, host === 'codex' ? 'hooks.json' : 'settings.local.json')),
    mcp: read(host === 'codex' ? join(dir, 'config.toml') : join(root, '.mcp.json')),
  }
}

// Only Codex uses a shell. Keep arguments literal even with spaces, quotes and dollar signs.
function entries({ node, cli, host, home }: Install) {
  const argv = [cli, 'hook', host, '--home', home]
  const words = [node, ...argv]
  if (words.some((s) => /[\r\n\0]|\$\{/.test(s)))
    throw Error('Use paths without line breaks or interpolation placeholders')
  const command =
    process.platform === 'win32'
      ? '& ' + words.map((s) => "'" + s.replaceAll("'", "''") + "'").join(' ')
      : words.map((s) => "'" + s.replaceAll("'", "'\\''") + "'").join(' ')
  const executable = host === 'claude' ? { command: node, args: argv } : { command }
  const hook = { hooks: [{ type: 'command', ...executable, timeout: 5, statusMessage: 'OnceTaught' }] }
  const stdio = { command: node, args: [cli, 'mcp', host, '--home', home] }
  const mcp = host === 'codex' ? stdio : { type: 'stdio', ...stdio }
  return { hook, mcp }
}

function json(file: File) {
  const errors: ParseError[] = []
  const value = parse(file.text?.trim() || '{}', errors, { allowTrailingComma: true })
  if (errors.length || !object(value)) throw Error(`Invalid configuration: ${file.path}`)
  return value
}

function inspect(s: ReturnType<typeof scope>) {
  const groups = json(s.hook).hooks
  if (groups !== undefined && !object(groups)) throw Error('Invalid hooks object')
  const hooks = groups?.UserPromptSubmit ?? []
  if (!Array.isArray(hooks)) throw Error('Invalid UserPromptSubmit hooks')
  const mcp = s.host === 'codex' ? parseToml(s.mcp.text ?? '').mcp_servers : json(s.mcp).mcpServers
  if (mcp !== undefined && !object(mcp)) throw Error('Invalid MCP server table')
  const handler = s.installation && entries(s.installation).hook.hooks[0]
  const owned = hooks.filter(
    (g) =>
      Array.isArray(g?.hooks) &&
      g.hooks.some(
        (h: any) =>
          h?.statusMessage === 'OnceTaught' ||
          (handler &&
            handler.command === h?.command &&
            (!('args' in handler) || isDeepStrictEqual(handler.args, h.args))),
      ),
  )
  const server = mcp?.[name]
  // smol-toml uses null-prototype objects; compare only the actual configuration.
  return { hooks, owned, server: object(server) ? { ...server } : server }
}

function edit(file: File, path: (number | string)[], value: unknown) {
  const raw = file.text ?? ''
  const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : ''
  const text = raw.trim() ? raw.slice(bom.length) : '{}'
  const updated =
    value === undefined ? removeEntry(text, path) : applyEdits(text, modify(text, path, value, {}))
  if (!raw.trim()) return raw + JSON.stringify(JSON.parse(updated), null, 2) + '\n'
  return bom + updated
}

// jsonc-parser's delete edit may consume comments next to an adjacent item. Remove only
// the managed node and its comma, even if another editor reordered or reformatted the file.
function removeEntry(text: string, path: (number | string)[]) {
  const tree = parseTree(text, [], { allowTrailingComma: true })
  const value = tree && findNodeAtLocation(tree, path)
  const node = value?.parent?.type === 'property' ? value.parent : value
  if (!node || !node.parent?.children) throw Error('Cannot locate managed JSON entry')
  const siblings = node.parent.children
  const prev = siblings[siblings.indexOf(node) - 1]
  const scanner = createScanner(text, true)
  scanner.setPosition(prev ? prev.offset + prev.length : node.offset + node.length)
  const edits = [{ offset: node.offset, length: node.length, content: '' }]
  if (scanner.scan() === SyntaxKind.CommaToken)
    edits.push({ offset: scanner.getTokenOffset(), length: 1, content: '' })
  const result = applyEdits(text, edits)
  const errors: ParseError[] = []
  parse(result, errors, { allowTrailingComma: true })
  if (errors.length) throw Error('Cannot safely remove managed JSON entry')
  return result
}

function block(install: Install, eol: string) {
  const table = toml({ mcp_servers: { [name]: entries(install).mcp } }).trimEnd()
  return ('\n# OnceTaught begin\n' + table + '\n# OnceTaught end\n').replaceAll('\n', eol)
}

function removeBlock(text: string, install: Install) {
  for (const eol of ['\r\n', '\n']) {
    const part = block(install, eol)
    const start = text.indexOf(part)
    if (start < 0) continue
    const before = text.slice(0, start)
    const after = text.slice(start + part.length)
    const separator = before && after && !before.endsWith('\n') && !/^\r?\n/.test(after) ? eol : ''
    const updated = before + separator + after
    parseToml(updated)
    return updated
  }
  throw Error('Managed TOML block changed. Review configuration manually.')
}

// Each operation is an insertion. Save offsets and a digest, never copies of user settings.
function undo({ text, next }: Change): Undo {
  const before = text ?? ''
  if (next === null) throw Error('Expected an insertion')
  let offset = 0
  while (offset < before.length && before[offset] === next[offset]) offset++
  const length = next.length - before.length
  if (next.slice(offset + length) !== before.slice(offset)) throw Error('Cannot safely extend configuration')
  return { offset, length, original: text === null ? null : sha(text), applied: sha(next) }
}

function restore(file: File, saved: Undo, fallback: (text: string) => string): string | null {
  if (file.text === null) return null
  // Offsets alone cannot distinguish an unchanged file from a shorter, edited one.
  if (sha(file.text) !== saved.applied) return fallback(file.text)
  const { offset, length, original } = saved
  const prior = file.text.slice(0, offset) + file.text.slice(offset + length)
  if (original === null && prior === '') return null
  return sha(prior) === original ? prior : fallback(file.text)
}

function replace(file: Change) {
  if (read(file.path).text !== file.text) throw Error(`Settings changed concurrently: ${file.path}`)
  if (file.next === null) return unlinkSync(file.path)
  mkdirSync(dirname(file.path), { recursive: true, mode: 0o700 })
  const tmp = file.path + '.' + randomUUID() + '.tmp'
  const mode = file.text === null ? 0o600 : statSync(file.path).mode
  try {
    writeFileSync(tmp, file.next, { mode, flag: 'wx' })
    renameSync(tmp, file.path)
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp)
  }
}

function apply(changes: Change[]) {
  const completed: Change[] = []
  try {
    for (const change of changes) {
      if (change.text === change.next) continue
      replace(change)
      completed.push(change)
    }
  } catch (error) {
    for (const c of completed.reverse()) replace({ path: c.path, text: c.next, next: c.text })
    throw error
  }
}

export function doctor(root: string, host: Host, home: string) {
  const s = scope(root, host, home)
  const { owned, server } = inspect(s)
  const expected = s.installation && entries(s.installation)
  const hook = !!expected && owned.length === 1 && isDeepStrictEqual(owned[0], expected.hook)
  const mcp = !!expected && isDeepStrictEqual(server, expected.mcp)
  const cli = !!s.installation && existsSync(s.installation.node) && existsSync(s.installation.cli)
  return {
    root: s.root,
    host,
    hook,
    mcp,
    cli,
    configured: hook && mcp && cli,
    files: [s.hook.path, s.mcp.path],
    hint: !s.installation
      ? 'Not connected'
      : !hook || !mcp || !cli
        ? 'Check local settings and installation paths'
        : 'Restart the assistant, review trusted workspace, hooks and MCP permissions',
  }
}

export function connect(root: string, host: Host, cliPath: string, home: string) {
  const s = scope(root, host, home)
  const install = { host, home: s.home, node: process.execPath, cli: resolve(cliPath) }
  if (!statSync(install.cli).isFile()) throw Error('Missing OnceTaught executable')
  if (s.installation) {
    const current = doctor(root, host, home)
    if (current.configured && s.installation.cli === install.cli && s.installation.node === install.node)
      return current
    throw Error('Existing OnceTaught configuration changed. Check doctor before reconnecting.')
  }
  const { owned, server } = inspect(s)
  if (owned.length || server !== undefined) throw Error('Refusing to overwrite existing OnceTaught settings')
  const target = entries(install)
  const hook = { ...s.hook, next: edit(s.hook, [...submit, -1], target.hook) }
  const mcp = {
    ...s.mcp,
    next:
      host === 'codex'
        ? (s.mcp.text ?? '') + block(install, s.mcp.text?.includes('\r\n') ? '\r\n' : '\n')
        : edit(s.mcp, ['mcpServers', name], target.mcp),
  }
  const check = inspect({ ...s, hook: { ...hook, text: hook.next }, mcp: { ...mcp, text: mcp.next } })
  if (!isDeepStrictEqual(check.owned, [target.hook]) || !isDeepStrictEqual(check.server, target.mcp))
    throw Error('Cannot safely extend existing assistant configuration')
  const receipt: Receipt = { ...install, createdDir: !existsSync(s.dir), files: [undo(hook), undo(mcp)] }
  apply([{ ...s.receipt, next: JSON.stringify(receipt) }, hook, mcp])
  return doctor(root, host, home)
}

export function disconnect(root: string, host: Host, home: string) {
  const s = scope(root, host, home)
  const install = s.installation
  if (!install) return doctor(root, host, home)
  const { hooks, owned, server } = inspect(s)
  const expected = entries(install)
  if (
    (owned.length && !isDeepStrictEqual(owned, [expected.hook])) ||
    (server !== undefined && !isDeepStrictEqual(server, expected.mcp))
  ) {
    throw Error('Managed settings changed. Review OnceTaught entries before disconnecting.')
  }
  const hook = owned.length
    ? restore(s.hook, install.files[0], () => edit(s.hook, [...submit, hooks.indexOf(owned[0])], undefined))
    : s.hook.text
  const mcp = server
    ? restore(s.mcp, install.files[1], (text) => {
        if (host === 'claude') return edit(s.mcp, ['mcpServers', name], undefined)
        return removeBlock(text, install)
      })
    : s.mcp.text
  apply([
    { ...s.hook, next: hook },
    { ...s.mcp, next: mcp },
    { ...s.receipt, next: null },
  ])
  if (install.createdDir && existsSync(s.dir)) {
    try {
      rmdirSync(s.dir)
    } catch {
      /* Keep the directory when it contains other files. */
    }
  }
  return doctor(root, host, home)
}
