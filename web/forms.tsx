import { useEnglish } from './language'
import { useState, useRef, useEffect, type FormEvent } from 'react'
import { Upload, FileUp, ChevronRight, FolderOpen, Check, Wand2, X } from 'lucide-react'
import { domainNames, type Resource, type Match } from '../src/types'
import { api, Dialog, kinds, labels, short, status, Badge, KindIcon, Criteria } from './lib'
export type Draft = Partial<Resource>
const builtins: readonly string[] = domainNames
function editedEntries(raw: string, original: string[] = [], multiline = false) {
  // Packs can contain commas in one tag or line breaks within one check.
  // Only parse separators after an edit to that particular input.
  if (raw === original.join(multiline ? '\n' : '，')) return original
  const delimiter = multiline ? /\r?\n/ : /[,，、\n]/
  return [
    ...new Set(
      raw
        .split(delimiter)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ]
}
type Sheet = { close: () => void; notice: (s: string) => void; projects: string[]; project: string }
function Projects({
  projects,
  project,
  set,
  disabled = false,
}: {
  projects: string[]
  project: string
  set: (s: string) => void
  disabled?: boolean
}) {
  const en = useEnglish()
  return (
    <label>
      {en ? 'Project' : '所属项目'}
      <select value={project} disabled={disabled} onChange={(e) => set(e.target.value)}>
        {projects.map((p) => (
          <option key={p} value={p}>
            {short(p)}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Editor({
  initial,
  close,
  notice,
  projects,
  project,
  saved,
  focusDomains,
  focusDate,
}: Sheet & {
  initial: Draft
  saved: (r: Resource) => Promise<void>
  focusDomains?: boolean
  focusDate?: boolean
}) {
  const [r, set] = useState<Draft>({
    scope: 'project',
    kind: 'experience',
    project,
    status: 'active',
    ...initial,
  })
  const [tags, setTags] = useState(r.tags?.join('，') || '')
  const initialDomains = initial.domains ?? []
  const aliases = initialDomains.filter((d) => !builtins.includes(d))
  const [selected, select] = useState(initialDomains.filter((d) => builtins.includes(d)))
  const [custom, setCustom] = useState(aliases.join('，'))
  const [criteria, setCriteria] = useState(initial.checks?.join('\n') || '')
  const picker = useRef<HTMLFieldSetElement>(null)
  const date = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focusDate) {
      date.current?.focus()
      date.current?.scrollIntoView({ block: 'center' })
      return
    }
    if (!focusDomains) return
    picker.current?.querySelector('button')?.focus()
    picker.current?.scrollIntoView({ block: 'center' })
  }, [focusDomains, focusDate])
  // The feedback digest includes domain order. Keep existing labels in place.
  const chosen = new Set([...selected, ...editedEntries(custom, aliases)])
  const domains = [...new Set([...initialDomains.filter((d) => chosen.has(d)), ...chosen])]
  const checks = editedEntries(criteria, initial.checks, true)
  const [files, attach] = useState<Record<string, File | undefined>>({})
  const [err, error] = useState(''),
    [busy, setBusy] = useState(false)
  const change = (key: string, val: string) => set((s) => ({ ...s, [key]: val }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!r.title?.trim()) return error('请填写标题。')
    if (!r.rule?.trim()) return error('请填写复用方法。')
    if (domains.length > 12 || domains.some((d) => d.length < 2 || d.length > 48))
      return error('任务领域与别名合计最多 12 项，每项 2 到 48 个字符。')
    if (checks.length > 8 || checks.some((s) => s.length > 180))
      return error('验收标准最多 8 条，每条最多 180 个字符。')
    setBusy(true)
    error('')
    try {
      const data = {
        ...r,
        expiresOn: r.expiresOn || '',
        domains,
        checks,
        tags: editedEntries(tags, initial.tags),
      }
      if (data.tags.length > 20 || data.tags.some((t) => t.length > 48)) {
        return error('检索标签最多 20 项，每项最多 48 个字符。')
      }
      for (const field of ['asset', 'assetBefore'] as const) {
        if (files[field]) data[field] = (await api('copy', files[field]!)).asset
      }
      const item = await api('save', {
        resource: data,
        project: r.project,
        status: r.status,
        id: r.id,
        version: r.version,
      })
      await saved(item)
      notice('资源已保存')
    } catch (e: any) {
      error(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title={r.id ? '编辑资源' : '添加资源'} close={close}>
      <form onSubmit={submit} onChangeCapture={() => error('')}>
        <label>
          标题
          <input
            required
            maxLength={120}
            placeholder="例如，修复缺陷前先写回归测试"
            value={r.title || ''}
            onChange={(e) => change('title', e.target.value)}
          />
        </label>
        <div className="pair">
          <label>
            资源类型
            <select value={r.kind} onChange={(e) => change('kind', e.target.value)}>
              {kinds.map((k) => (
                <option value={k} key={k}>
                  {labels[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            状态
            <select value={r.status} onChange={(e) => change('status', e.target.value)}>
              {Object.entries(status).map(([s, label]) => (
                <option key={s} value={s}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="expiry-field">
          <label>
            有效期至（选填）
            <input
              ref={date}
              type="date"
              max="9999-12-31"
              value={r.expiresOn || ''}
              onChange={(e) => change('expiresOn', e.target.value)}
            />
          </label>
          {r.expiresOn && (
            <button type="button" className="btn" onClick={() => change('expiresOn', '')}>
              取消期限
            </button>
          )}
          <small>留空长期有效。按本机日期计算，截止当天仍可复用，之后自动停止推荐。</small>
        </div>
        <fieldset ref={picker} className="domain-picker">
          <legend>
            任务领域 <span>{domains.length ? '已选 ' + domains.length + ' / 12' : '自动判断'}</span>
          </legend>
          <div className="choices">
            {builtins.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={selected.includes(d)}
                onClick={() => {
                  select(selected.includes(d) ? selected.filter((v) => v !== d) : [...selected, d])
                  error('')
                }}
              >
                {d}
              </button>
            ))}
          </div>
          <label>
            自定义场景或别名
            <input
              placeholder="如展厅导览，看展路线（用逗号分隔）"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
          </label>
          <small>新任务匹配任一所选领域，或包含任一自定义短语，就会考虑这条经验。留空时按内容判断。</small>
        </fieldset>
        <label>
          复用方法
          <textarea
            rows={3}
            required
            maxLength={4000}
            placeholder="写清做法和适用条件。可用 {{主体}} 表示可替换的内容。"
            value={r.rule || ''}
            onChange={(e) => change('rule', e.target.value)}
          />
        </label>
        <label>
          验收标准
          <textarea
            value={criteria}
            rows={2}
            onChange={(e) => setCriteria(e.target.value)}
            placeholder="每行一条，最多 8 条。例如，修复前失败的测试已通过。"
          />
        </label>
        <label>
          检索标签
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="回归测试，边界条件（用逗号分隔）"
          />
        </label>
        <label>
          避免事项
          <textarea
            rows={2}
            maxLength={1000}
            value={r.avoid || ''}
            onChange={(e) => change('avoid', e.target.value)}
          />
        </label>
        <div className="pair">
          <Projects projects={projects} project={r.project!} set={(p) => change('project', p)} />
          <label>
            使用范围
            <select value={r.scope} onChange={(e) => change('scope', e.target.value)}>
              <option value="project">仅所属项目</option>
              <option value="global">跨项目通用</option>
            </select>
          </label>
        </div>
        {r.scope === 'global' && (
          <small>方法、标题、领域、标签、验收标准和避免事项可跨项目使用。请去掉其中的私人信息。</small>
        )}
        <details
          open={
            !!(initial.before || initial.after || initial.evidence || initial.asset || initial.assetBefore)
          }
        >
          <summary>作品对照与学习依据</summary>
          {(['before', 'after'] as const).map((side) => {
            const field = side === 'after' ? 'asset' : 'assetBefore'
            const name = side === 'after' ? '采用图' : '初始图'
            const ref = r[field] || ''
            const file = files[field]
            const label =
              file?.name ||
              (ref.startsWith('copy:') ? '已收藏的副本' : ref.startsWith('demo:') ? '演示图片' : '')
            return (
              <div className="filegroup" key={field}>
                <label>
                  {side === 'before' ? '初始版本' : '采用版本'}
                  <textarea
                    rows={2}
                    maxLength={1500}
                    placeholder="脱敏示例、执行结果或作品描述"
                    value={r[side] || ''}
                    onChange={(e) => change(side, e.target.value)}
                  />
                </label>
                <div className="line">
                  <div className="assetfield">
                    <input
                      aria-label={name + '路径'}
                      placeholder="项目内图片的相对路径"
                      value={label || ref}
                      readOnly={!!label}
                      onChange={(e) => change(field, e.target.value)}
                    />
                    {(file || ref) && (
                      <button
                        type="button"
                        aria-label={'移除' + name}
                        onClick={() => {
                          attach({ ...files, [field]: undefined })
                          change(field, '')
                          error('')
                        }}
                      >
                        <X />
                      </button>
                    )}
                  </div>
                  <label className="btn">
                    <Upload />
                    收藏副本
                    <input
                      type="file"
                      className="file-input"
                      aria-label={'收藏' + name + '副本'}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const next = e.target.files?.[0]
                        e.target.value = ''
                        if (!next) return
                        if (next.size > 16 * 1024 * 1024) return error('图片不能超过 16 MB。')
                        attach({ ...files, [field]: next })
                      }}
                    />
                  </label>
                </div>
              </div>
            )
          })}
          <small>原图引用限已连接的项目。选择副本后，保存时会将图片复制到本地库。</small>
          <label>
            学习依据
            <textarea
              rows={2}
              maxLength={700}
              placeholder="例如，用户确认这个检查步骤能发现重复行"
              value={r.evidence || ''}
              onChange={(e) => change('evidence', e.target.value)}
            />
          </label>
        </details>
        <footer>
          {err && <p role="alert">{err}</p>}
          <button type="button" disabled={busy} onClick={close}>
            取消
          </button>
          <button className="primary" disabled={busy}>
            <Check />
            保存资源
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
export function Importer({
  close,
  notice,
  projects,
  project,
  done,
}: Sheet & { done: (rs: Resource[]) => Promise<void> }) {
  const en = useEnglish()
  const [p, choose] = useState(project),
    [err, error] = useState('')
  const [mode, setMode] = useState<'text' | 'pack'>('text'),
    [drafts, write] = useState({ text: '', pack: '' }),
    [busy, setBusy] = useState(false),
    [items, setItems] = useState<Draft[]>([])
  const text = drafts[mode]
  async function read(file?: File) {
    if (!file) return
    if (file.size > 4 * 1024 * 1024) return error(en ? 'Files must be 4 MB or smaller.' : '文件不能超过 4 MB')
    setBusy(true)
    try {
      const t = await file.text()
      const next = /\.json$/i.test(file.name) || t.trim().startsWith('# OnceTaught') ? 'pack' : 'text'
      setMode(next)
      write((d) => ({ ...d, [next]: t }))
      if (next === 'text') setItems([])
      error('')
    } catch {
      error(
        en
          ? 'Could not read the file. Choose another file or paste text.'
          : '文件读取失败，请重新选择或直接粘贴内容。',
      )
    } finally {
      setBusy(false)
    }
  }
  async function process() {
    if (busy) return
    if (mode === 'text' && text.length > 50000)
      return error(en ? 'Use at most 50,000 characters per excerpt.' : '对话选段请控制在 5 万个字符以内。')
    try {
      setBusy(true)
      error('')
      if (mode === 'text' && !items.length) {
        const rs = await api('extract', { text })
        if (!rs.length)
          error(
            en
              ? 'No clear preference found. Try “From now on, for [Field Notes], keep the timestamps.” or add a resource manually.'
              : '没有识别到明确偏好。可尝试“以后写文章从具体事件开头”，或手动添加资源。',
          )
        setItems(rs)
        return
      }
      const input =
        mode === 'pack'
          ? text
          : JSON.stringify({
              format: 'once-taught',
              version: 2,
              resources: items.map(({ kind, title, tags, rule, avoid, domains, checks }) => ({
                kind,
                title,
                tags,
                rule,
                avoid,
                domains,
                checks,
              })),
            })
      const added = await api('import', { project: p, text: input })
      await done(added)
      notice(
        added.length
          ? en
            ? added.length + ' pending review'
            : '新增 ' + added.length + ' 条待确认资源'
          : en
            ? 'Nothing added. Duplicates were skipped.'
            : '没有新增资源，已略过重复项',
      )
    } catch (e: any) {
      error(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title={en ? 'Import resources' : '导入资源'} close={close}>
      <div className="form">
        <div className="segments">
          {[en ? 'Conversation excerpt' : '对话选段', en ? 'Resource pack' : '资源包'].map((name, i) => (
            <button
              key={name}
              disabled={busy}
              className={(mode === 'pack') === !!i ? 'chosen' : ''}
              onClick={() => {
                setMode(i ? 'pack' : 'text')
                error('')
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <Projects projects={projects} project={p} set={choose} disabled={busy} />
        <label>
          {mode === 'text'
            ? en
              ? 'Paste requests or corrections, one per line'
              : '粘贴用户说过的要求或纠正，每行一条'
            : en
              ? 'Paste a OnceTaught JSON or Markdown export'
              : '粘贴 OnceTaught 导出的 JSON 或 Markdown'}
          <textarea
            rows={6}
            readOnly={busy}
            value={text}
            onChange={(e) => {
              write({ ...drafts, [mode]: e.target.value })
              if (mode === 'text') setItems([])
              error('')
            }}
            placeholder={
              mode === 'text'
                ? en
                  ? 'From now on, for [Field Notes], keep the timestamps.'
                  : '以后做数据分析先核对统计口径。'
                : en
                  ? 'Or select a resource pack on this device.'
                  : '也可以从本机选择资源包。'
            }
          />
        </label>
        <label className="btn">
          <FolderOpen />
          {en ? 'Choose a local file' : '选择本地文件'}
          <input
            type="file"
            className="file-input"
            disabled={busy}
            accept=".txt,.md,.json"
            onChange={(e) => {
              read(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        {mode === 'text' && (
          <small>
            {en
              ? 'For a custom task, try “From now on, for [Field Notes], keep the timestamps.”'
              : '自定义任务可写成“以后【展厅导览】时，每站留一个观察问题”。'}
          </small>
        )}
        <small>
          {en
            ? 'Only the selected text is processed. Review and enable imported rules before reuse. Original conversations are not saved.'
            : '仅处理你选择的文字，导入后需确认才会生效。原始对话不会入库。'}
        </small>
        {mode === 'text' &&
          items.map((r, i) => (
            <div className="line result" key={i}>
              <KindIcon kind={r.kind!} />
              <span>
                {r.rule}
                {!!r.domains?.length && <small>{r.domains.join(' · ')}</small>}
                <Criteria checks={r.checks} />
              </span>
              <button onClick={() => setItems(items.filter((_, j) => j !== i))}>
                {en ? 'Skip' : '略过'}
              </button>
            </div>
          ))}
        <footer>
          {err && <p role="alert">{err}</p>}
          <button disabled={busy} onClick={close}>
            {en ? 'Cancel' : '取消'}
          </button>
          <button disabled={busy || !text.trim()} className="primary" onClick={process}>
            {mode === 'text' && !items.length ? (
              <>
                <Wand2 />
                {en ? 'Extract rules' : '提炼选段'}
              </>
            ) : (
              <>
                <FileUp />
                {en ? 'Import for review' : '导入待确认'}
              </>
            )}
          </button>
        </footer>
      </div>
    </Dialog>
  )
}
const tasks = [
  {
    domain: '编程',
    task: '修复日期计算的跨月缺陷，并补齐回归测试',
    feedback: '以后修复代码缺陷先写失败用例，改完再跑回归测试。',
  },
  {
    domain: '数据分析',
    task: '分析上周的下单转化率，给出数据分析结果',
    feedback: '以后做数据分析先写清统计周期和去重单位。',
  },
  {
    domain: '会议',
    task: '把今天的项目会议整理成会议纪要',
    feedback: '以后会议纪要中的待确认事项单独成组。',
  },
  {
    domain: '音频',
    task: '给一期访谈播客标出可以删减的音频片段',
    feedback: '以后处理播客音频时，标出每段的起止时间。',
  },
  {
    domain: '视频',
    task: '给这段访谈视频列一份剪辑建议',
    feedback: '以后剪辑视频时，保留提问和回答的完整语义。',
  },
  {
    domain: '演示文稿',
    task: '做一份介绍新产品方案的演示文稿',
    feedback: '以后演示文稿标题都写成有依据的判断。',
  },
  {
    domain: '教学',
    task: '给初学者设计一节分数加法课的教案',
    feedback: '以后备课先安排一道独立尝试的练习题。',
  },
  {
    domain: '展览策划',
    task: '设计一条半小时的展厅导览路线',
    feedback: '以后【展厅导览】时，给观众预留步行时间。',
  },
  {
    domain: '绘图',
    task: '为一组白瓷茶具设计一张产品海报',
    feedback: '以后画产品海报用自然侧光，标题放在右边。',
  },
  {
    domain: '写作',
    task: '为一款新水壶写产品介绍',
    feedback: '以后写产品介绍用短句，第一段只写一个使用场景。',
  },
]
const sampleNames: Record<string, string> = {
  编程: 'Coding',
  数据分析: 'Data',
  会议: 'Meetings',
  音频: 'Audio',
  视频: 'Video',
  演示文稿: 'Slides',
  教学: 'Teaching',
  展览策划: 'Exhibitions',
  绘图: 'Design',
  写作: 'Writing',
}

export function Preview({
  close,
  projects,
  project,
  open,
  demo,
  domain,
  refresh,
}: Sheet & { open: (s: string) => void; domain: string; demo: boolean; refresh: () => Promise<void> }) {
  const en = useEnglish()
  const preset =
    (
      {
        电子表格: '数据分析',
        项目管理: '会议',
        看展路线: '展览策划',
        展厅导览: '展览策划',
        汇报: '演示文稿',
      } as Record<string, string>
    )[domain] ?? domain
  const current = tasks.find((t) => t.domain === preset)
  const [p, choose] = useState(project),
    [q, set] = useState(current?.task ?? (demo ? tasks.find((t) => t.domain === '绘图')!.task : '')),
    [hits, show] = useState<Match[]>()
  const sample = current ?? tasks.find((t) => t.domain === '写作')!
  const [simulate, switchMode] = useState(false),
    [first, teach] = useState(sample.feedback),
    [second, ask] = useState(sample.task)
  const [learned, record] = useState<Resource[]>()
  const [from, reverse] = useState('Codex')
  const [err, error] = useState('')
  const [busy, setBusy] = useState(false)
  const to = from === 'Codex' ? 'Claude Code' : 'Codex'
  function clear() {
    show(undefined)
    record(undefined)
    error('')
  }
  async function run(prompt = q) {
    if (busy) return
    setBusy(true)
    clear()
    try {
      if (!simulate) {
        show(await api('preview', { project: p, prompt }))
        return
      }
      const a = await api('replay', { host: from === 'Codex' ? 'codex' : 'claude', prompt: first })
      const b = await api('replay', { host: from === 'Codex' ? 'claude' : 'codex', prompt: second })
      record(a.learned)
      show(b.hits)
    } catch (e: any) {
      error(e.message)
    } finally {
      if (simulate) await refresh()
      setBusy(false)
    }
  }
  return (
    <Dialog title={en ? 'Try reuse' : '试试自动复用'} close={close}>
      <div className="form">
        {demo && (
          <div className="segments">
            <button
              className={simulate ? '' : 'chosen'}
              disabled={busy}
              onClick={() => {
                switchMode(false)
                clear()
              }}
            >
              {en ? 'Preview matches' : '预览匹配'}
            </button>
            <button
              className={simulate ? 'chosen' : ''}
              disabled={busy}
              onClick={() => {
                switchMode(true)
                clear()
              }}
            >
              {en ? 'Two assistants' : '双助手演示'}
            </button>
          </div>
        )}
        {demo && (
          <div className="choices" role="group" aria-label={en ? 'Sample tasks' : '任务示例'}>
            {tasks.map((t) => (
              <button
                key={en ? (sampleNames[t.domain] ?? t.domain) : t.domain}
                disabled={busy}
                aria-pressed={(simulate ? second : q) === t.task}
                onClick={() => {
                  clear()
                  teach(t.feedback)
                  ask(t.task)
                  set(t.task)
                  if (!simulate) run(t.task)
                }}
              >
                {t.domain}
              </button>
            ))}
          </div>
        )}
        {simulate ? (
          <>
            <label>
              {en ? `Feedback for ${from}` : `在 ${from} 里给出反馈`}
              <textarea
                rows={2}
                value={first}
                readOnly={busy}
                onChange={(e) => {
                  teach(e.target.value)
                  clear()
                }}
                maxLength={480}
              />
            </label>
            <label>
              {en ? `New task for ${to}` : `在 ${to} 里提出新任务`}
              <textarea
                rows={2}
                value={second}
                readOnly={busy}
                onChange={(e) => {
                  ask(e.target.value)
                  clear()
                }}
                maxLength={2000}
              />
            </label>
            <small>
              {en
                ? 'This simulates two separate conversations. Only the demo library changes. No model is called.'
                : '两次提交模拟两个独立会话。只更新演示库，不会调用模型。'}
            </small>
            <div className="line">
              <button
                className="btn"
                disabled={busy}
                onClick={() => {
                  reverse(to)
                  clear()
                }}
              >
                {en ? 'Swap assistants' : '交换助手'}
              </button>
              <button
                className="primary"
                disabled={busy || !first.trim() || !second.trim()}
                onClick={() => run()}
              >
                <Wand2 />
                {en ? 'Run demo' : '运行演示'}
              </button>
            </div>
            {learned && (
              <>
                <h3>{en ? `Feedback detected by ${from}` : `${from} 识别到的反馈`}</h3>
                {learned.length ? (
                  learned.map((item) => (
                    <div className="line" key={item.id}>
                      <span>{item.rule}</span>
                      <Badge value={item.status} />
                    </div>
                  ))
                ) : (
                  <p>
                    {en
                      ? 'No clear feedback found. Try “From now on, for [Writing], use short sentences.”'
                      : '未识别到明确反馈，可试试“以后写作使用短句”。'}
                  </p>
                )}
                <h3>{en ? `Rules for ${to}` : `提供给 ${to} 的经验`}</h3>
              </>
            )}
          </>
        ) : (
          <>
            <Projects
              projects={projects}
              project={p}
              disabled={busy}
              set={(v) => {
                choose(v)
                clear()
              }}
            />
            <label>
              {en ? 'New task' : '新任务'}
              <textarea
                rows={3}
                value={q}
                readOnly={busy}
                placeholder={
                  en ? 'Summarize the meeting and list action items.' : '例如，整理会议纪要，列出后续行动项。'
                }
                onChange={(e) => {
                  set(e.target.value)
                  clear()
                }}
                maxLength={2000}
              />
            </label>
            <div className="line">
              <small>
                {en ? 'Preview only. No content is sent to a model.' : '仅预览匹配结果，不向模型发送内容。'}
              </small>
              <button className="primary" disabled={busy || !q.trim()} onClick={() => run()}>
                <Wand2 />
                {en ? 'View matches' : '查看结果'}
              </button>
            </div>
          </>
        )}
        {err && <p role="alert">{err}</p>}
        {hits?.length === 0 && <p>{en ? 'No active resources matched.' : '没有匹配到已生效的资源。'}</p>}
        {hits?.map(({ resource: r, reason }) => (
          <button className="match" key={r.id} onClick={() => open(r.id)}>
            <div>
              <strong>{r.title}</strong>
              <small>{reason}</small>
              <p>{r.rule}</p>
              <Criteria checks={r.checks} />
            </div>
            <ChevronRight />
          </button>
        ))}
      </div>
    </Dialog>
  )
}
export function History({
  versions,
  close,
  restore,
}: {
  versions: Resource[]
  close: () => void
  restore: (r: Resource) => void
}) {
  return (
    <Dialog title="版本记录" close={close}>
      <div className="form">
        {versions.map((r, i) => (
          <div key={r.version} className="history">
            <div className="line">
              <strong>
                v{r.version}　{r.title}
              </strong>
              <Badge value={r.status} />
            </div>
            <p>{r.rule}</p>
            {!!r.domains?.length && <small>{r.domains.join(' · ')}</small>}
            <Criteria checks={r.checks} />
            <small>
              {new Date(r.updatedAt).toLocaleString()} ·{' '}
              {r.expiresOn ? '有效期至 ' + r.expiresOn : '未设期限'}
            </small>
            {i > 0 && (
              <button className="btn" onClick={() => restore(r)}>
                以此版为基础编辑
              </button>
            )}
          </div>
        ))}
      </div>
    </Dialog>
  )
}
