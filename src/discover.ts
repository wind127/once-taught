import { z } from 'zod'
import { blockObservation } from './rules.js'
import { domainNames, type Observation } from './types.js'

export const revisionInput = z
  .object({
    domain: z.enum(domainNames),
    before: z.string().trim().min(1).max(4000),
    after: z.string().trim().min(1).max(4000),
  })
  .strict()

// Only static, reviewable descriptions can leave this module. The excerpts
// must never be used as a title, a piece of evidence or a suggested method.
const catalog = {
  concise: [
    '精简措辞',
    '文字明显缩短，主要用词仍有重合。',
    '直接写重点，精简铺垫和重复措辞。',
    '省去寒暄和同义反复，保留所有必要事实和限制。',
  ],
  bullets: [
    '并列要点分行',
    '定稿增加了无序列表。',
    '并列事项使用无序列表，每项单独一行。',
    '每个并列项以短横线开头，不在一行堆叠多项。',
  ],
  ordered: [
    '步骤依次编号',
    '定稿将多个条目改为编号形式。',
    '有先后顺序的步骤使用连续编号列表。',
    '步骤从 1 开始逐行编号，顺序与实际操作一致。',
  ],
  headings: [
    '按主题分节',
    '定稿增加了 Markdown 标题。',
    '长内容按主题分节，使用 Markdown 小标题。',
    '各节有简洁明确的 Markdown 标题，标题下有对应内容。',
  ],
  noEmoji: [
    '省略装饰表情',
    '定稿去掉了表情符号。',
    '不用装饰性表情符号，用文字表达语气。',
    '正文和标题中没有额外的装饰表情。',
  ],
  plain: [
    '不使用粗体',
    '定稿去掉了 Markdown 加粗。',
    '不使用 Markdown 粗体强调，重点通过语序表达。',
    '没有用双星号或双下划线加粗。',
  ],
  noHype: [
    '避免夸大承诺',
    '定稿删去了绝对化宣传用语。',
    '以可核实的事实说明特点，避免无依据的最高级和绝对承诺。',
    '没有无来源的排名、效果保证或绝对化宣传。',
  ],
  timecodes: [
    '按时间码定位',
    '定稿给多个片段补了时间码。',
    '有时间信息的片段按时间码定位，缺失时标为待确认。',
    '每一处时间码都有素材或给定时长支持。',
  ],
  tests: [
    '提供可执行断言',
    '定稿为程序增加了多个断言。',
    '提供可运行的测试断言，覆盖常用输入和边界情况。',
    '至少有一个常规用例和一个边界用例，注明是否实际运行。',
  ],
  table: [
    '横向比较',
    '定稿使用 Markdown 表格组织对照。',
    '对多项同类数据用表格比较，列名写清指标和单位。',
    '每列只有一种含义，缺少的值明确标记。',
  ],
  owner: [
    '行动项明确责任与期限',
    '定稿补充了负责人和期限两个字段。',
    '每项后续行动列出负责人和截止时间，材料没给的标为待定。',
    '负责人和期限都能在材料中找到依据，或标为待定。',
  ],
} as const
export type EditCode = keyof typeof catalog
export type Suggestion = { code: EditCode; reason: string; observation: Observation }

function signature(s: string) {
  const text = s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  const pairs = new Set<string>()
  for (let i = 1; i < text.length; i++) pairs.add(text.slice(i - 1, i + 1))
  return { size: text.length, pairs }
}

const hype =
  /最(?:强|好|佳|顶级|先进|专业|领先)|绝对|保证(?:能|会|有效|成功|提升)|必定|百分之百|100\s*%|全网(?:第[一1]|最)|全球(?:领先|第一|首创)|行业(?:领先|第一|顶尖)|无与伦比|颠覆|革命性|独一无二|完美|顶级|划时代|遥遥领先|史无前例|震撼|无敌|零风险|一劳永逸|永远不会|极致|前所未有|\b(?:best|greatest|ultimate|unrivaled|unbeatable|flawless|guaranteed?|unmatched|revolutionary|perfect|unparalleled|unprecedented|always|never|world[- ](?:leading|class)|game[- ]changing|world['’]s only|fastest|number one|most advanced|risk[- ]free)\b/i
const emoji = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u
const bold = /(?:\*\*[^*\n]+?\*\*|__[^_\n]+?__)/
const heading = /^ {0,3}#{1,6}[ \t]+\S/m
const table = /^\s*\|?[ \t]*:?-{3,}:?[ \t]*\|[ \t]*:?-{3,}:?/m
const owner = (s: string) => /负责人|责任人|\bowner\b/i.test(s) && /截止|期限|\b(?:due|deadline)\b/i.test(s)
const multiple = (pattern: RegExp, s: string) => (s.match(pattern)?.length ?? 0) >= 2
const bullets = (s: string) => multiple(/^[ \t]*[-*+•][ \t]+\S/gm, s)
const numbers = (s: string) => multiple(/^[ \t]*(?:\d{1,2}[.、)]|\(\d{1,2}\))[ \t]*[^\d\s]/gm, s)
const stamps = (s: string) => multiple(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, s)
const tests = (s: string) => multiple(/\b(?:assert(?:\.\w+)?[ (]|expect\(|(?:it|test)\()/g, s)

export function discover(input: { domain: string; before: string; after: string }): Suggestion[] {
  const { before, after, domain } = revisionInput.parse(input)
  if (before === after || blockObservation(before) || blockObservation(after)) return []
  const a = signature(before),
    b = signature(after)
  const shared = [...a.pairs].filter((k) => b.pairs.has(k)).length
  // A style difference between unrelated works is not evidence of an edit.
  if (shared < 2 || shared < Math.min(a.pairs.size, b.pairs.size) * 0.33) return []
  const codes: EditCode[] = []
  // Markdown and programming syntax overlap (# comments, __init__ and
  // multiplication). Restrict source comparisons to executable test signals.
  const source =
    domain === '编程' &&
    [before, after].some((s) =>
      /^\s*(?:\x60{3}|def\s+\w+|class\s+\w+|function\s+\w+|(?:const|let|var)\s+\w+\s*=|(?:from|import)\s+\w+|\/\/|#include\b)|\b__\w+__\b/m.test(
        s,
      ),
    )
  if (source && !(tests(after) && !tests(before))) return []
  const added = (fn: (s: string) => boolean) => fn(after) && !fn(before)
  const removed = (re: RegExp) => re.test(before) && !re.test(after)
  if (added(bullets)) codes.push('bullets')
  if (added(numbers)) codes.push('ordered')
  if (!source && added((s) => heading.test(s))) codes.push('headings')
  if (removed(emoji)) codes.push('noEmoji')
  if (!source && removed(bold)) codes.push('plain')
  if (removed(hype)) codes.push('noHype')
  if ((domain === '音频' || domain === '视频') && added(stamps)) codes.push('timecodes')
  if (domain === '编程' && added(tests)) codes.push('tests')
  if (added((s) => table.test(s))) codes.push('table')
  if (['项目管理', '会议', '汇报'].includes(domain) && added(owner)) codes.push('owner')
  if (!codes.length && a.size >= 18 && b.size >= 5 && b.size <= a.size * 0.75 && b.size >= a.size * 0.18)
    codes.push('concise')
  return codes.map((code) => {
    const [title, reason, rule, check] = catalog[code]
    return {
      code,
      reason,
      observation: {
        title: domain + ' · ' + title,
        kind: 'workflow',
        rule,
        checks: [check],
        domains: [domain],
        tags: [domain],
        signal: 'inferred',
        scope: 'project',
        evidence: reason,
      },
    }
  })
}
