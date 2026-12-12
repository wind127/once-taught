import { useState, type FormEvent } from 'react'
import { Upload, FileUp, ChevronRight, FolderOpen, Check, Wand2, X } from 'lucide-react'
import type { Resource, Match } from '../src/types'
import { api, Dialog, kinds, labels, short, status, Badge, KindIcon } from './lib'
export type Draft = Partial<Resource>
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
  return (
    <label>
      所属项目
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
}: Sheet & { initial: Draft; saved: (r: Resource) => Promise<void> }) {
  const [r, set] = useState<Draft>({
    scope: 'project',
    kind: 'experience',
    project,
    status: 'active',
    ...initial,
  })
  const [tags, setTags] = useState(r.tags?.join('，') || '')
  const [files, attach] = useState<Record<string, File | undefined>>({})
  const [err, error] = useState(''),
    [busy, setBusy] = useState(false)
  const change = (key: string, val: string) => set((s) => ({ ...s, [key]: val }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!r.title?.trim()) return error('请填写标题。')
    if (!r.rule?.trim()) return error('请填写复用方法。')
    setBusy(true)
    error('')
    try {
      const data = {
        ...r,
        tags: tags
          .split(/[,，、\n]/)
          .map((t) => t.trim())
          .filter(Boolean),
      }
      if (data.tags.length > 20 || data.tags.some((t) => t.length > 48)) {
        return error('适用场景最多 20 项，每项最多 48 个字符。')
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
            placeholder="例如，产品摄影的光线与留白"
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
          适用场景
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="写作，产品介绍，开头（用逗号分隔）"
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
          <small>方法、标题、标签和避免事项可跨项目使用。请去掉其中的私人信息。</small>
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
                    placeholder="脱敏文字片段或作品描述"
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
              placeholder="例如，用户明确喜欢第二版的柔和侧光"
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
  const [p, choose] = useState(project),
    [err, error] = useState('')
  const [mode, setMode] = useState<'text' | 'pack'>('text'),
    [drafts, write] = useState({ text: '', pack: '' }),
    [busy, setBusy] = useState(false),
    [items, setItems] = useState<Draft[]>([])
  const text = drafts[mode]
  async function read(file?: File) {
    if (!file) return
    if (file.size > 4 * 1024 * 1024) return error('文件不能超过 4 MB')
    setBusy(true)
    try {
      const t = await file.text()
      const next = /\.json$/i.test(file.name) || t.trim().startsWith('# OnceTaught') ? 'pack' : 'text'
      setMode(next)
      write((d) => ({ ...d, [next]: t }))
      if (next === 'text') setItems([])
      error('')
    } catch {
      error('文件读取失败，请重新选择或直接粘贴内容。')
    } finally {
      setBusy(false)
    }
  }
  async function process() {
    if (busy) return
    if (mode === 'text' && text.length > 50000) return error('对话选段请控制在 5 万个字符以内。')
    try {
      setBusy(true)
      error('')
      if (mode === 'text' && !items.length) {
        const rs = await api('extract', { text })
        if (!rs.length) error('没有识别到明确偏好。可尝试“以后写文章从具体事件开头”，或手动添加资源。')
        setItems(rs)
        return
      }
      const input =
        mode === 'pack'
          ? text
          : JSON.stringify({
              format: 'once-taught',
              version: 1,
              resources: items.map(({ kind, title, tags, rule, avoid }) => ({
                kind,
                title,
                tags,
                rule,
                avoid,
              })),
            })
      const added = await api('import', { project: p, text: input })
      await done(added)
      notice(added.length ? '新增 ' + added.length + ' 条待确认资源' : '没有新增资源，已略过重复项')
    } catch (e: any) {
      error(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="导入资源" close={close}>
      <div className="form">
        <div className="segments">
          {['对话选段', '资源包'].map((name, i) => (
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
          {mode === 'text' ? '粘贴用户说过的要求或纠正，每行一条' : '粘贴 OnceTaught 导出的 JSON 或 Markdown'}
          <textarea
            rows={6}
            readOnly={busy}
            value={text}
            onChange={(e) => {
              write({ ...drafts, [mode]: e.target.value })
              if (mode === 'text') setItems([])
              error('')
            }}
            placeholder={mode === 'text' ? '以后写产品介绍别用空泛开场。' : '也可以从本机选择资源包。'}
          />
        </label>
        <label className="btn">
          <FolderOpen />
          选择本地文件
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
        <small>仅处理你选择的文字，导入后需确认才会生效。原始对话不会入库。</small>
        {mode === 'text' &&
          items.map((r, i) => (
            <div className="line result" key={i}>
              <KindIcon kind={r.kind!} />
              <span>{r.rule}</span>
              <button onClick={() => setItems(items.filter((_, j) => j !== i))}>略过</button>
            </div>
          ))}
        <footer>
          {err && <p role="alert">{err}</p>}
          <button disabled={busy} onClick={close}>
            取消
          </button>
          <button disabled={busy || !text.trim()} className="primary" onClick={process}>
            {mode === 'text' && !items.length ? (
              <>
                <Wand2 />
                提炼选段
              </>
            ) : (
              <>
                <FileUp />
                导入待确认
              </>
            )}
          </button>
        </footer>
      </div>
    </Dialog>
  )
}
export function Preview({
  close,
  projects,
  project,
  open,
  demo,
  refresh,
}: Sheet & { open: (s: string) => void; demo: boolean; refresh: () => Promise<void> }) {
  const [p, choose] = useState(project),
    [q, set] = useState('为一组白瓷茶具设计一张产品海报'),
    [hits, show] = useState<Match[]>()
  const [simulate, switchMode] = useState(false),
    [first, teach] = useState('以后写产品介绍用短句，第一段只写一个使用场景。'),
    [second, ask] = useState('为一款新水壶写产品介绍')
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
  async function run() {
    if (busy) return
    setBusy(true)
    clear()
    try {
      if (!simulate) {
        show(await api('preview', { project: p, prompt: q }))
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
    <Dialog title="试试自动复用" close={close}>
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
              预览匹配
            </button>
            <button
              className={simulate ? 'chosen' : ''}
              disabled={busy}
              onClick={() => {
                switchMode(true)
                clear()
              }}
            >
              双助手演示
            </button>
          </div>
        )}
        {simulate ? (
          <>
            <label>
              在 {from} 里给出反馈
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
              在 {to} 里提出新任务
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
            <small>两次提交模拟两个独立会话。只更新演示库，不会调用模型。</small>
            <div className="line">
              <button
                className="btn"
                disabled={busy}
                onClick={() => {
                  reverse(to)
                  clear()
                }}
              >
                交换助手
              </button>
              <button className="primary" disabled={busy || !first.trim() || !second.trim()} onClick={run}>
                <Wand2 />
                运行演示
              </button>
            </div>
            {learned && (
              <>
                <h3>{from} 识别到的反馈</h3>
                {learned.length ? (
                  learned.map((item) => (
                    <div className="line" key={item.id}>
                      <span>{item.rule}</span>
                      <Badge value={item.status} />
                    </div>
                  ))
                ) : (
                  <p>未识别到明确反馈，可试试“以后写作使用短句”。</p>
                )}
                <h3>提供给 {to} 的经验</h3>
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
              新任务
              <textarea
                rows={3}
                value={q}
                readOnly={busy}
                onChange={(e) => {
                  set(e.target.value)
                  clear()
                }}
                maxLength={2000}
              />
            </label>
            <div className="line">
              <small>仅预览匹配结果，不向模型发送内容。</small>
              <button className="primary" disabled={busy || !q.trim()} onClick={run}>
                <Wand2 />
                查看结果
              </button>
            </div>
          </>
        )}
        {err && <p role="alert">{err}</p>}
        {hits?.length === 0 && <p>没有匹配到已生效的资源。</p>}
        {hits?.map(({ resource: r, reason }) => (
          <button className="match" key={r.id} onClick={() => open(r.id)}>
            <div>
              <strong>{r.title}</strong>
              <small>{reason}</small>
              <p>{r.rule}</p>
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
            <small>{new Date(r.updatedAt).toLocaleString()}</small>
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
