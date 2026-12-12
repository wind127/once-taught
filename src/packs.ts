import { z } from 'zod'
import { clean, methodKey, spec, type Library } from './store.js'
import type { Kind, Resource } from './types.js'
import { isExpired } from './lifecycle.js'

// This allowlist also keeps future private fields out of portable resources.
const entry = spec
  .pick({
    kind: true,
    title: true,
    rule: true,
    tags: true,
    avoid: true,
    before: true,
    after: true,
  })
  .strict()
const legacy = z
  .object({
    format: z.literal('once-taught'),
    version: z.literal(1),
    resources: z.array(entry),
  })
  .strict()
const extended = entry.extend({ domains: spec.shape.domains, checks: spec.shape.checks })
const envelope = z.discriminatedUnion('version', [
  legacy,
  legacy.extend({ version: z.literal(2), resources: z.array(extended) }),
])

function portable(resources: Resource[], includeExamples: boolean) {
  resources = resources.filter((r) => !isExpired(r))
  return {
    format: 'once-taught',
    version: resources.some((r) => r.domains?.length || r.checks?.length) ? 2 : 1,
    resources: resources.map((resource) => {
      const { kind, title, rule, tags, avoid, before, after, domains, checks } = clean(resource)
      return {
        kind,
        title,
        rule,
        tags,
        avoid,
        ...(domains.length ? { domains } : {}),
        ...(checks.length ? { checks } : {}),
        ...(includeExamples ? { before, after } : {}),
      }
    }),
  }
}

export function pack(resources: Resource[], includeExamples = false): string {
  return JSON.stringify(portable(resources, includeExamples), null, 2) + '\n'
}

const names: Record<Kind, string> = {
  prompt: '提示词',
  experience: '经验',
  lesson: '教训',
  taste: '审美',
  habit: '习惯',
  workflow: '工作方法',
  example: '范例',
}
const heading = '# OnceTaught 资源包'
const begin = '<details>\n<summary>导入数据（JSON）</summary>\n\n~~~json\n'
const end = '\n~~~\n\n</details>'
const inline = (s: string) => s.replace(/\s+/g, ' ').replace(/[\\`*_~<>#[\]()!|&]/g, '\\$&')
const block = (s: string) =>
  s
    .split(/\r\n?|\n/)
    .map((line) => '    ' + line)
    .join('\n')

export function markdown(resources: Resource[], includeExamples = false): string {
  const data = portable(resources, includeExamples)
  const parts = [heading, '导入时读取文末的 JSON 数据。请在目标项目确认适用的经验。']
  for (const r of data.resources) {
    parts.push('## ' + inline(r.title), [names[r.kind], ...r.tags.map(inline)].join(' · '), block(r.rule))
    if (r.domains) parts.push('适用任务 · ' + r.domains.map(inline).join(' / '))
    if (r.checks) parts.push('验收标准', block(r.checks.join('\n')))
    if (r.avoid) parts.push('注意事项', block(r.avoid))
    if (r.before) parts.push('修改前', block(r.before))
    if (r.after) parts.push('修改后', block(r.after))
  }
  parts.push(begin + JSON.stringify(data, null, 2) + end)
  return parts.join('\n\n') + '\n'
}

function parse(text: string) {
  let input = text.trim().replace(/\r\n?/g, '\n')
  if (input.startsWith(heading)) {
    const index = input.lastIndexOf('\n' + begin)
    if (index < 0 || !input.endsWith(end)) throw Error('Markdown 缺少完整的资源包导入数据')
    input = input.slice(index + 1 + begin.length, -end.length)
  }
  try {
    return envelope.parse(JSON.parse(input)).resources.map(clean)
  } catch {
    throw Error('资源包格式无效，请检查版本号和每条资源的字段')
  }
}

/** New items only. Imports cannot change a recorded decision or corroborate a correction. */
export function unpack(lib: Library, text: string, project: string): Resource[] {
  if (!project.trim()) throw Error('请为导入的资源选择工作区')
  const items = parse(text)
  return lib.transaction(() => {
    const seen = new Set(
      lib
        .list()
        .filter((r) => r.project === project || r.scope === 'global')
        .map(methodKey),
    )
    const added: Resource[] = []
    for (const item of items) {
      const key = methodKey(item)
      if (seen.has(key)) continue
      seen.add(key)
      added.push(lib.observe({ ...item, signal: 'inferred', scope: 'project' }, project, 'pack', 'import'))
    }
    return added
  })
}
