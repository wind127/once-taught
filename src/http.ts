import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { join, extname, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, createHash } from 'node:crypto'
import { z } from 'zod'
import { Library, checkAsset, duplicateMap, spec } from './store.js'
import { isExpired } from './lifecycle.js'
import { discover } from './discover.js'
import { extract, redact, conflictMap } from './rules.js'
import { pack, unpack, markdown } from './packs.js'

const ui = fileURLToPath(new URL('../ui/', import.meta.url))
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
}
function format(bytes: Buffer) {
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png'
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg'
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp'
  throw Error('只支持 PNG、JPEG 和 WebP 图片')
}
function media(lib: Library, ref: string, project: string) {
  let path = ''
  if (lib.memory && /^demo:(before|after)$/.test(ref)) path = join(ui, 'coffee-' + ref.slice(5) + '.png')
  else if (/^copy:[0-9a-f]{64}\.(png|jpg|webp)$/.test(ref)) {
    if (lib.memory) return lib.holdCopy(ref)!
    path = join(lib.home, 'media', ref.slice(5))
  } else {
    if (!isAbsolute(project) || !ref) throw Error('原图不可用')
    path = join(project, checkAsset(project, ref))
  }
  if (statSync(path).size > 16 * 1024 * 1024) throw Error('图片不能超过 16 MB')
  return readFileSync(path)
}
async function body(req: IncomingMessage, max: number) {
  let size = 0
  const parts: Buffer[] = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > max) throw Error('文件太大')
    parts.push(chunk)
  }
  return Buffer.concat(parts)
}
export function server(lib: Library) {
  const key = randomBytes(24).toString('hex')
  const app = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const respond = (status: number, data: Buffer | string, mimeType = 'application/json; charset=utf-8') => {
      res.writeHead(status, {
        'Content-Type': mimeType,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Security-Policy':
          "default-src 'self';style-src 'self' 'unsafe-inline'; img-src 'self' blob:;frame-ancestors 'none';base-uri 'none';form-action 'self'",
      })
      res.end(data)
    }
    const json = (input: unknown) => respond(200, JSON.stringify(input))
    try {
      const expected = '127.0.0.1:' + req.socket.localPort
      if (
        req.headers.host !== expected ||
        (req.headers.origin && req.headers.origin !== 'http://' + expected)
      )
        return respond(403, '{}')
      const url = new URL(req.url!, 'http://' + expected)
      const path = url.pathname
      if (path === '/media' && req.method === 'GET' && url.searchParams.get('key') === key) {
        const r = lib.get(url.searchParams.get('id')!)
        const data = media(
          lib,
          url.searchParams.get('side') === 'before' ? r.assetBefore || '' : r.asset,
          r.project,
        )
        return respond(200, data, 'image/' + (format(data) === 'jpg' ? 'jpeg' : format(data)))
      }
      if (req.method === 'GET') {
        if (path === '/')
          return respond(
            200,
            readFileSync(join(ui, 'index.html'), 'utf8').replace('__OT_KEY__', key),
            mime['.html'],
          )
        if (!/^\/(?:assets\/)?[A-Za-z0-9_-]+\.(?:js|css|png|svg)$/.test(path)) return respond(404, '{}')
        return respond(200, readFileSync(join(ui, path)), mime[extname(path)])
      }
      if (req.method !== 'POST' || req.headers['x-once-taught'] !== key) return respond(403, '{}')
      if (path === '/api/copy') {
        const data = await body(req, 16 * 1024 * 1024)
        const file = createHash('sha256').update(data).digest('hex') + '.' + format(data)
        if (lib.memory) lib.holdCopy('copy:' + file, data)
        else {
          mkdirSync(join(lib.home, 'media'), { recursive: true, mode: 0o700 })
          const dest = join(lib.home, 'media', file)
          if (!existsSync(dest)) writeFileSync(dest, data, { mode: 0o600, flag: 'wx' })
        }
        return json({ asset: 'copy:' + file })
      }
      const b = JSON.parse((await body(req, 5 * 1024 * 1024)).toString())
      const workspaces = lib.workspaces()
      const project = String(b.project || '@local')
      if (
        project !== '@local' &&
        !workspaces.some((w) => w.project === project) &&
        !lib.list().some((r) => r.project === project)
      )
        throw Error('没有这个工作区')
      switch (path) {
        case '/api/state': {
          const resources = lib.list()
          const issues = conflictMap(resources)
          return json({
            demo: lib.memory,
            workspaces,
            resources,
            activity: lib.activity(resources),
            impact: lib.impact(resources),
            reuseCounts: lib.reuseCounts(),
            conflicts: issues,
            expired: resources.filter((r) => isExpired(r)).map((r) => r.id),
            duplicates: duplicateMap(resources, issues),
          })
        }
        case '/api/save': {
          const status = z.enum(['active', 'candidate', 'disabled']).parse(b.status)
          return json(lib.save(b.resource, project, b.id, status, b.version))
        }
        case '/api/history':
          return json(lib.versions(b.id))
        case '/api/discover': {
          const input = { domain: b.domain, before: b.before, after: b.after }
          if (b.confirmedCodes === undefined) return json(discover(input))
          const codes = z.array(z.string().min(1).max(40)).min(1).max(24).parse(b.confirmedCodes)
          return json(lib.collect(input, project, 'manual:edits', 'manual', codes))
        }
        case '/api/resolve':
          return json(
            lib.resolve({
              keep: z.uuid().parse(b.keep),
              keepVersion: z.number().int().positive().parse(b.keepVersion),
              other: z.uuid().parse(b.other),
              otherVersion: z.number().int().positive().parse(b.otherVersion),
              mode: z.enum(['merge', 'prefer']).parse(b.mode),
            }),
          )
        case '/api/vote':
          return json(lib.evaluateDelivery(z.uuid().parse(b.event), z.boolean().parse(b.helpful)))
        case '/api/correction':
          return json(lib.correction(z.uuid().parse(b.event), z.boolean().nullable().parse(b.corrected)))
        case '/api/preview':
          return json(lib.search(project, z.string().max(2000).parse(b.prompt)))
        case '/api/replay':
          return json(
            lib.replay(
              z.enum(['claude', 'codex']).parse(b.host),
              z.string().trim().min(1).max(2000).parse(b.prompt),
            ),
          )
        case '/api/export': {
          const rs = z
            .array(z.string())
            .min(1)
            .max(500)
            .parse(b.ids)
            .map((id) => lib.get(id))
          if (rs.some((r) => isExpired(r))) throw Error('请先移除已过期的经验，或在编辑后续期')
          if (b.includeExamples === true && rs.some((r) => r.project !== (b.project ?? rs[0].project)))
            throw Error('请只选择同一项目的资源，或取消包含改前改后文字')
          return json({ text: (b.format === 'md' ? markdown : pack)(rs, b.includeExamples === true) })
        }
        case '/api/import':
          return json(unpack(lib, z.string().parse(b.text), project))
        case '/api/extract': {
          const text = z.string().max(50000).parse(b.text)
          const suggestions = text
            .split(/\n+/)
            .slice(0, 300)
            .filter((line) => !/^\s*(助手|AI|assistant)\s*[:：]/i.test(line))
            .flatMap((line) => extract(line.replace(/^\s*(我|用户|user)\s*[:：]\s*/i, '')))
            .slice(0, 40)
          return json(suggestions.map((o) => spec.parse({ ...o, scope: 'project', rule: redact(o.rule) })))
        }
        default:
          return respond(404, '{}')
      }
    } catch (e) {
      const error =
        e instanceof z.ZodError
          ? '请检查字段长度和格式'
          : e instanceof Error && !('code' in e) && !(e instanceof SyntaxError)
            ? e.message
            : '无法读取文件或数据格式有误'
      respond(400, JSON.stringify({ error }))
    }
  })
  return app
}
