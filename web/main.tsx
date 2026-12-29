import { toggleLanguage, useEnglish } from './language'
import { createRoot } from 'react-dom/client'
import { useState, useEffect, useRef } from 'react'
import {
  LibraryBig,
  Columns2,
  History as Clock,
  PackageOpen,
  Search,
  Plus,
  ChevronRight,
  SlidersHorizontal,
  ArrowDownToLine,
  Pencil,
  Copy,
  Menu,
  Settings2,
  ArrowLeft,
  X,
  Pause,
  Play,
  Globe2,
  Folder,
  ChartColumn,
  CircleHelp,
  Quote,
  Wand2,
  Ellipsis,
  HardDrive,
  ArrowLeftRight,
  Sparkles,
  CheckCheck,
  FileInput,
  FileDiff,
} from 'lucide-react'
import {
  api,
  KindIcon,
  labels,
  kinds,
  short,
  source,
  status,
  time,
  Dialog,
  Badge,
  Compare,
  Criteria,
  DomainBar,
  automatic,
  Blank,
  ActivityIcon,
  Zoom,
  type Side,
  type State,
} from './lib'
import { Importer, Editor, Preview, History, type Draft } from './forms'
import { ImpactPage, Rate, TrialGuide } from './impact'
import { Discovery, Resolve, type Comparison } from './discovery'
import type { Resource, Kind, Summary } from '../src/types'
import './style.css'
import './impact.css'
import './discovery.css'

const pages = ['资源库', '作品对照', '学习记录', '复用记录', '使用效果', '资源包', '改稿提炼']
const icons = [LibraryBig, Columns2, Sparkles, ArrowLeftRight, ChartColumn, PackageOpen, FileDiff]
const filtersByState = { ...status, expired: '已过期', duplicate: '相似经验', conflict: '可能冲突' }
const emptySummary: Summary = {
  delivered: 0,
  helpful: 0,
  unhelpful: 0,
  corrected: 0,
  unchanged: 0,
  domains: [],
  review: [],
}
const empty: State = {
  resources: [],
  workspaces: [],
  activity: [],
  impact: { all: emptySummary, week: emptySummary, fortnight: emptySummary },
  conflicts: {},
  expired: [],
  duplicates: {},
  reuseCounts: {},
  demo: false,
}
type Modal =
  | 'import'
  | 'edit'
  | 'scope'
  | 'preview'
  | 'history'
  | 'settings'
  | 'zoom'
  | 'copy'
  | 'trial'
  | 'renew'
  | 'resolve'
  | ''
const vars = (rule: string) =>
  Array.from(new Set([...rule.matchAll(/\{\{([^{}]{1,30})\}\}/g)].map((m) => m[1])))
const reusable = (r: Resource) =>
  [
    r.rule,
    r.avoid && '注意事项\n' + r.avoid,
    r.checks?.length ? '验收标准\n' + r.checks.map((item, i) => i + 1 + '. ' + item).join('\n') : '',
  ]
    .filter(Boolean)
    .join('\n\n')
function App() {
  const en = useEnglish()
  const displayFilters = en
    ? {
        active: 'Active',
        candidate: 'Pending',
        disabled: 'Disabled',
        expired: 'Expired',
        duplicate: 'Similar',
        conflict: 'Possible conflict',
      }
    : filtersByState
  const pageNames = en ? ['Library', 'Comparison', 'Learning', 'Reuse', 'Results', 'Packs', 'Extract'] : pages
  const [data, update] = useState<State>(empty),
    [loaded, ready] = useState(false)
  const [page, nav] = useState(0),
    [kind, pick] = useState<Kind | ''>(''),
    [query, search] = useState(''),
    [domain, setDomain] = useState(''),
    [state, filter] = useState(''),
    [project, workspace] = useState('')
  const [id, select] = useState(''),
    [modal, popup] = useState<Modal>(''),
    [draft, setDraft] = useState<Draft>({}),
    [versions, setVersions] = useState<Resource[]>([]),
    [pic, image] = useState<Side>('after')
  const [detail, expand] = useState(false),
    [drawer, toggle] = useState(false),
    [filters, showFilters] = useState(false),
    [more, options] = useState(false)
  const [toast, message] = useState(''),
    timer = useRef(0)
  const [selected, setSelected] = useState<string[]>([]),
    [incl, include] = useState(false),
    [values, fill] = useState<Record<string, string>>({})
  const mark = (ids: string[]) => {
    setSelected(ids)
    include(false)
  }
  const [logView, setLogView] = useState('最近投递')
  const [pair, compare] = useState<Comparison>()
  const { resources, activity, workspaces, conflicts, duplicates } = data
  const expired = new Set(data.expired)
  const matchesState = (item: Resource) => {
    if (state === 'duplicate') return !!duplicates[item.id]?.length
    if (state === 'conflict') return !!conflicts[item.id]?.length
    if (state === 'expired') return expired.has(item.id)
    return !state || (!expired.has(item.id) && item.status === state)
  }
  const exportable = selected.filter((key) => !expired.has(key))
  const exportIds = new Set(exportable)
  const origins = new Set(resources.filter((item) => exportIds.has(item.id)).map((item) => item.project))
  const [origin] = origins
  const withExamples = incl && origins.size === 1
  const projects = Array.from(
    new Set([...workspaces.map((w) => w.project), ...resources.map((r) => r.project), '@local']),
  )
  const here = project || projects[0]
  const needle = query.trim().toLowerCase()
  const available = resources.filter(
    (r) =>
      (!project || r.project === project || r.scope === 'global') &&
      (!kind || kind === r.kind) &&
      matchesState(r) &&
      (page !== 5 || !expired.has(r.id)) &&
      (page !== 1 || r.asset || r.assetBefore || r.before || r.after),
  )
  const rows = available.filter(
    (r) =>
      (!domain || (domain === automatic ? !r.domains?.length : r.domains?.includes(domain))) &&
      (!needle ||
        [
          r.title,
          r.rule,
          r.avoid,
          r.before,
          r.after,
          r.evidence,
          labels[r.kind],
          ...r.tags,
          ...(r.domains ?? []),
          ...(r.checks ?? []),
        ]
          .join(' ')
          .toLowerCase()
          .includes(needle)),
  )
  const r = rows.find((r) => r.id === id) ?? rows[0]
  const logs = activity.filter((e) => e.resourceId === r?.id)
  const candidate = resources.filter((r) => r.status === 'candidate' && !expired.has(r.id)).length
  const events = activity
    .filter((e) => {
      if (page === 2) return !['feedback', 'reuse'].includes(e.type)
      if (logView === '评价动态') return e.type === 'feedback'
      if (logView === '未评价') return e.type === 'reuse' && !e.outdated && e.helpful === undefined
      return e.type === 'reuse'
    })
    .filter(
      (e) =>
        !needle || [e.title, e.detail, e.domain, source(e.source)].join(' ').toLowerCase().includes(needle),
    )
  const notice = (s: string) => {
    message(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => message(''), 3200)
  }
  async function refresh() {
    try {
      update(await api('state'))
      ready(true)
    } catch (e: any) {
      notice(e.message)
    }
  }
  useEffect(() => {
    refresh()
    const onError = (e: PromiseRejectionEvent) => {
      notice(e.reason?.message || '操作失败')
      e.preventDefault()
    }
    window.addEventListener('unhandledrejection', onError)
    window.addEventListener('focus', refresh)
    const interval = setInterval(() => {
      if (!document.hidden) refresh()
    }, 15000)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('unhandledrejection', onError)
      clearInterval(interval)
    }
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal) {
        toggle(false)
        showFilters(false)
        options(false)
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'k' && !modal) {
        e.preventDefault()
        document.querySelector<HTMLInputElement>('#search')?.focus()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal])
  useEffect(() => {
    document.documentElement.lang = en ? 'en' : 'zh-CN'
    document.title = pageNames[page] + ' · OnceTaught'
  }, [page, en])
  useEffect(() => {
    document.querySelector('.inspector')?.scrollTo(0, 0)
    options(false)
  }, [r?.id, page])
  useEffect(() => {
    // A background refresh can move the open item out of the filtered collection.
    if (detail && r?.id !== id) expand(false)
  }, [detail, r?.id, id])
  useEffect(() => {
    document.querySelector('.rows')?.scrollTo(0, 0)
  }, [needle, state, domain, project, kind, page])
  function go(n: number, k: Kind | '' = '') {
    nav(n)
    toggle(false)
    pick(k)
    search('')
    setLogView('最近投递')
    setDomain('')
    workspace('')
    filter('')
    expand(false)
    select('')
    options(false)
    showFilters(false)
  }
  const close = () => popup('')
  const open = (i: string) => {
    go(0)
    select(i)
    expand(true)
    close()
  }
  const edit = (d: Draft, scope = false) => {
    setDraft(d)
    popup(scope ? 'scope' : 'edit')
  }
  const candidates = () => {
    go(0)
    filter('candidate')
  }
  const pairActions = (item: Resource, duplicate: boolean) => {
    const related = duplicate ? duplicates : conflicts
    return related[item.id]?.map((key) => {
      const other = resources.find((row) => row.id === key)
      if (!other) return null
      const eligible = item.project === other.project && item.scope === other.scope
      return (
        <button
          className={'warning compare-action' + (duplicate ? ' similar' : '')}
          key={key}
          onClick={() => {
            if (!eligible) return open(key)
            compare({ current: item, other, duplicate })
            popup('resolve')
          }}
        >
          <span>
            {duplicate ? '做法相似' : '可能冲突'} · {other.title}
          </span>
          <span>
            {eligible ? '对照处理' : '查看另一条'}
            <ChevronRight />
          </span>
        </button>
      )
    })
  }
  const saved = async (item: Resource) => {
    await refresh()
    if (page === 4) close()
    else open(item.id)
  }
  async function flip(item: Resource) {
    const value = item.status === 'active' ? 'disabled' : 'active'
    await saved(
      await api('save', {
        resource: item,
        id: item.id,
        project: item.project,
        status: value,
        version: item.version,
      }),
    )
    notice(
      value === 'active'
        ? en
          ? 'Enabled for future tasks'
          : '已启用，后续任务可以复用'
        : en
          ? 'Disabled. Assistants will no longer receive this rule.'
          : '已停用，不再提供给助手',
    )
  }
  const zoom = (side: Side) => {
    image(side)
    popup('zoom')
  }
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text)
    close()
    notice('已复制到剪贴板')
  }
  const copyRule = (r: Resource, params: Record<string, string>) =>
    reusable(r).replace(/\{\{([^{}]+)\}\}/g, (all, key) => (Object.hasOwn(params, key) && params[key]) || all)
  async function download(format: string) {
    const { text } = await api('export', {
      format,
      ids: exportable,
      includeExamples: withExamples,
      project: withExamples ? origin : undefined,
    })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    a.download = 'once-taught.' + format
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const props = { close, notice, projects, project: here }
  const btnImport = (
    <button className="btn" onClick={() => popup('import')}>
      <FileInput />
      {en ? 'Import' : '导入'}
    </button>
  )
  const btnNew = (
    <button
      className="primary"
      onClick={() =>
        edit({ kind: kind || 'experience', domains: domain && domain !== automatic ? [domain] : [] })
      }
    >
      <Plus />
      {en ? 'Add resource' : '添加资源'}
    </button>
  )
  const clearFilters = () => {
    filter('')
    setDomain('')
    workspace('')
    showFilters(false)
    expand(false)
  }
  const reset = () => {
    clearFilters()
    search('')
    pick('')
  }
  const pickRow = (item: Resource) => {
    select(item.id)
    expand(true)
  }
  if (!loaded)
    return (
      <div className="blank">
        {toast || '正在打开资源库…'}
        {toast && (
          <button className="btn" onClick={() => location.reload()}>
            重新载入
          </button>
        )}
      </div>
    )
  return (
    <div className={'app ' + (drawer ? 'drawer ' : '') + (detail ? 'expanded' : '')}>
      {drawer && <button className="mask navmask" aria-label="关闭导航" onClick={() => toggle(false)} />}
      <aside>
        <button className="brand" onClick={() => go(0)}>
          <img src="/mark.svg" alt="" />
          OnceTaught
        </button>
        <nav>
          {[0, 1, 6, 2, 3, 4, 5].map((i) => {
            const Icon = icons[i]
            return (
              <button className={page === i && !kind ? 'current' : ''} key={i} onClick={() => go(i)}>
                <Icon />
                {pageNames[i]}
                {i === 2 && candidate > 0 && <b>{candidate}</b>}
              </button>
            )
          })}
        </nav>
        <h4>{en ? 'Resource types' : '资源类型'}</h4>
        <nav className="kinds">
          {kinds.map((k) => (
            <button key={k} className={k === kind ? 'current' : ''} onClick={() => go(0, k)}>
              <KindIcon kind={k} />
              {labels[k]}
              <span>{resources.filter((r) => r.kind === k).length}</span>
            </button>
          ))}
        </nav>
        <div className="bottom">
          <button
            className="simulate"
            onClick={() => {
              toggle(false)
              popup('preview')
            }}
          >
            <Wand2 />
            {en ? 'Try reuse' : '试试自动复用'}
          </button>
          <button
            className="settings"
            onClick={() => {
              toggle(false)
              popup('settings')
            }}
          >
            <span className="storage">
              <HardDrive />
            </span>
            <span>
              {data.demo ? (en ? 'Demo library' : '演示资源库') : en ? 'Local library' : '本地资源库'}
              <small>
                {data.demo ? (en ? 'This session only' : '仅本次运行') : workspaces.length + ' 个助手连接'}
              </small>
            </span>
            <Settings2 />
          </button>
        </div>
      </aside>
      <main>
        <div className="top">
          <button className="navtoggle" aria-label={en ? 'Navigation' : '导航'} onClick={() => toggle(true)}>
            <Menu />
          </button>
          <h1>{kind ? labels[kind] : pageNames[page]}</h1>
          <button className="btn ui-language" onClick={toggleLanguage}>
            {en ? '中文' : 'English'}
          </button>
          {page !== 4 && page !== 6 && (
            <div className="search">
              <Search />
              <input
                aria-label={en ? 'Search' : '搜索'}
                id="search"
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  expand(false)
                }}
                placeholder={
                  page === 2 || page === 3
                    ? en
                      ? 'Search history'
                      : '搜索记录'
                    : en
                      ? 'Search tasks, rules or criteria'
                      : '搜索任务、方法或验收标准'
                }
              />
              {query ? (
                <button
                  aria-label={en ? 'Clear search' : '清空搜索'}
                  onClick={() => {
                    search('')
                    expand(false)
                  }}
                >
                  <X />
                </button>
              ) : (
                <kbd>Ctrl K</kbd>
              )}
            </div>
          )}
          <div className="actions">
            {page === 6 ? (
              <button className="btn" onClick={candidates}>
                <LibraryBig />
                {en ? 'Review pending' : '查看待确认'}
              </button>
            ) : page === 4 ? (
              <>
                <button className="btn" onClick={() => popup('trial')}>
                  <CircleHelp />
                  {en ? 'Trial guide' : '试用说明'}
                </button>
                <button className="primary" onClick={() => go(3)}>
                  <ArrowLeftRight />
                  {en ? 'View history' : '查看记录'}
                </button>
              </>
            ) : page === 3 ? (
              <button className="primary" onClick={() => go(4)}>
                <ChartColumn />
                {en ? 'View results' : '查看效果'}
              </button>
            ) : (
              <>
                {btnImport}
                {btnNew}
              </>
            )}
          </div>
        </div>
        {(page <= 1 || page === 5) && (resources.length > 0 || domain) && (
          <DomainBar
            resources={available}
            value={domain}
            change={(d) => {
              setDomain(d)
              select('')
              expand(false)
            }}
            tryDemo={data.demo && page <= 1 ? () => popup('preview') : undefined}
          />
        )}
        {page <= 1 ? (
          <div className="body">
            <section className="index">
              <div className="rowhead">
                <strong>
                  {state
                    ? displayFilters[state as keyof typeof filtersByState]
                    : page === 1
                      ? '对照作品'
                      : kind
                        ? labels[kind]
                        : en
                          ? 'All resources'
                          : '全部资源'}
                </strong>
                <span>{rows.length}</span>
                <button
                  className={state || project || domain ? 'selected' : ''}
                  onClick={() => showFilters(!filters)}
                >
                  <SlidersHorizontal />
                  {en ? 'Filter' : '筛选'}
                </button>
                {filters && (
                  <>
                    <button aria-label="关闭筛选" className="mask" onClick={() => showFilters(false)} />
                    <div className="popover form">
                      <label>
                        {en ? 'Status' : '状态'}
                        <select value={state} onChange={(e) => filter(e.target.value)}>
                          <option value="">{en ? 'All statuses' : '全部状态'}</option>
                          {Object.entries(displayFilters).map(([v, l]) => (
                            <option key={v} value={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        项目及通用经验
                        <select value={project} onChange={(e) => workspace(e.target.value)}>
                          <option value="">全部项目</option>
                          {projects.map((p) => (
                            <option key={p} value={p}>
                              {short(p)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="line">
                        <button onClick={clearFilters}>{en ? 'Reset' : '重置'}</button>
                        <button className="primary" onClick={() => showFilters(false)}>
                          {en ? 'Done' : '完成'}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
              <div className="rows">
                {rows.map((item) => (
                  <button
                    className={'row ' + (r?.id === item.id ? 'highlight' : '')}
                    key={item.id}
                    onClick={() => pickRow(item)}
                  >
                    <KindIcon kind={item.kind} box />
                    <div>
                      <strong>{item.title}</strong>
                      <p>{item.rule}</p>
                      <small>
                        {labels[item.kind]}
                        <i />
                        {expired.has(item.id) ? (
                          <em>{en ? 'Expired' : '已过期'}</em>
                        ) : item.status === 'active' ? (
                          Array.from(new Set([...(item.domains ?? []), ...item.tags]))
                            .slice(0, 2)
                            .join(' · ') || (en ? 'Active' : '已生效')
                        ) : (
                          <em>
                            {en
                              ? { active: 'Active', candidate: 'Pending', disabled: 'Disabled' }[item.status]
                              : status[item.status]}
                          </em>
                        )}
                      </small>
                    </div>
                  </button>
                ))}
                {!rows.length && (
                  <Blank>
                    {resources.length ? (
                      <>
                        <span>{en ? 'No matching resources' : '没有匹配的资源'}</span>
                        {state || project || domain ? (
                          <button className="btn" onClick={clearFilters}>
                            {en ? 'Reset filters' : '重置筛选'}
                          </button>
                        ) : (
                          <button className="btn" onClick={() => go(0)}>
                            {en ? 'Show all' : '查看全部'}
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <span>{en ? 'No resources yet' : '还没有资源'}</span>
                        {btnImport}
                        <button className="btn" onClick={() => go(6)}>
                          <FileDiff />
                          从改稿提炼
                        </button>
                      </>
                    )}
                  </Blank>
                )}
              </div>
            </section>
            <article className="inspector" key={r?.id}>
              <button className="back" onClick={() => expand(false)}>
                <ArrowLeft />
                {en ? 'Back to list' : '返回列表'}
              </button>
              {!r ? (
                <Blank>
                  {resources.length ? (
                    '调整筛选条件，查看相关资源。'
                  ) : (
                    <>
                      <h2>从一次有用的纠正开始</h2>
                      <p>
                        保存调试方法、数据核对步骤或创作偏好。下次遇到相似任务，助手可以连同验收标准一起复用。
                      </p>
                      <div className="line">
                        {btnNew}
                        <button className="btn" onClick={() => popup('settings')}>
                          连接助手
                        </button>
                      </div>
                    </>
                  )}
                </Blank>
              ) : (
                <>
                  <div className="detailbar">
                    <span className={'type ' + r.kind}>
                      <KindIcon kind={r.kind} />
                      {labels[r.kind]}
                    </span>
                    <Badge value={expired.has(r.id) ? 'expired' : r.status} />
                    <div className="tools">
                      <button
                        title={en ? 'Copy rule' : '复制复用方法'}
                        onClick={() => {
                          if (vars(reusable(r)).length) {
                            fill({})
                            popup('copy')
                          } else copy(copyRule(r, {}))
                        }}
                      >
                        <Copy />
                        {en ? 'Copy' : '复制'}
                      </button>
                      <button title={en ? 'Edit resource' : '编辑资源'} onClick={() => edit(r)}>
                        <Pencil />
                        {en ? 'Edit' : '编辑'}
                      </button>
                      <button aria-label={en ? 'More actions' : '更多操作'} onClick={() => options(!more)}>
                        <Ellipsis />
                      </button>
                    </div>
                    {more && (
                      <>
                        <button
                          className="mask"
                          aria-label={en ? 'Close actions' : '关闭操作'}
                          onClick={() => options(false)}
                        />
                        <div className="popover menu">
                          <button
                            onClick={async () => {
                              options(false)
                              setVersions(await api('history', { id: r.id }))
                              popup('history')
                            }}
                          >
                            <Clock />
                            {en ? 'History' : '版本记录'}
                          </button>
                          <button
                            disabled={expired.has(r.id)}
                            onClick={() => {
                              options(false)
                              mark([...new Set([...selected, r.id])])
                              go(5)
                            }}
                          >
                            <PackageOpen />
                            {en ? 'Add to pack' : '加入资源包'}
                          </button>
                          <button
                            disabled={expired.has(r.id) && r.status !== 'active'}
                            onClick={() => {
                              options(false)
                              flip(r)
                            }}
                          >
                            {r.status === 'active' ? (
                              <>
                                <Pause />
                                {en ? 'Disable rule' : '停用资源'}
                              </>
                            ) : (
                              <>
                                <Play />
                                {en ? 'Enable rule' : '启用资源'}
                              </>
                            )}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                  <h2>{r.title}</h2>
                  <div className="meta">
                    {r.scope === 'global' ? (
                      <>
                        <Globe2 />
                        {en ? 'Across projects' : '跨项目通用'}
                      </>
                    ) : (
                      <>
                        <Folder />
                        {short(r.project)}
                      </>
                    )}
                    <i />
                    更新于 {time(r.updatedAt)}
                    <i />
                    累计提供 {data.reuseCounts[r.id] ?? 0} 次
                    {r.expiresOn && (
                      <>
                        <i />
                        有效期至 {r.expiresOn}
                      </>
                    )}
                  </div>
                  {expired.has(r.id) ? (
                    <div className="warning">
                      <span>
                        {en ? 'Expired. No longer suggested.' : '已过期，停止推荐。'}
                        {r.status === 'active' ? '续期后恢复推荐。' : '续期后还需手动启用。'}
                      </span>
                      <button
                        className="btn"
                        onClick={() => {
                          setDraft(r)
                          popup('renew')
                        }}
                      >
                        {en ? 'Change expiry' : '更新有效期'}
                      </button>
                    </div>
                  ) : (
                    r.status !== 'active' && (
                      <div className="warning">
                        <span>
                          {r.status === 'candidate'
                            ? en
                              ? 'Review this rule before enabling it for future tasks.'
                              : '确认后，助手才能复用这条经验。'
                            : en
                              ? 'Disabled. Assistants will not receive this rule.'
                              : '已停用，不会再提供给助手。'}
                        </span>
                        <button className="btn" onClick={() => flip(r)}>
                          {en ? 'Enable' : '启用'}
                        </button>
                      </div>
                    )
                  )}
                  {pairActions(r, false)}
                  {pairActions(r, true)}
                  {page === 1 && (r.asset || r.assetBefore || r.before || r.after) && (
                    <Compare r={r} zoom={zoom} verbose />
                  )}
                  <section>
                    <h3>{en ? 'Rule' : '复用方法'}</h3>
                    <p>{r.rule}</p>
                    {r.tags.length > 0 || r.domains?.length ? (
                      <div className="tags">
                        {r.domains?.map((d) => (
                          <button
                            className="domain"
                            key={'domain:' + d}
                            aria-label={'筛选领域 ' + d}
                            onClick={() => {
                              reset()
                              setDomain(d)
                            }}
                          >
                            {d}
                          </button>
                        ))}
                        {r.tags
                          .filter((tag) => !r.domains?.includes(tag))
                          .map((tag) => (
                            <button
                              key={'tag:' + tag}
                              onClick={() => {
                                reset()
                                search(tag)
                                expand(false)
                              }}
                            >
                              {tag}
                            </button>
                          ))}
                      </div>
                    ) : null}
                  </section>
                  {page === 0 && (r.asset || r.assetBefore || r.before || r.after) && (
                    <section>
                      <h3>{en ? 'Comparison' : '作品对照'}</h3>
                      <Compare r={r} zoom={zoom} />
                    </section>
                  )}
                  {!!r.checks?.length && (
                    <section>
                      <Criteria checks={r.checks} />
                    </section>
                  )}
                  {r.avoid && (
                    <section>
                      <h3>{en ? 'Avoid' : '避免事项'}</h3>
                      <p>{r.avoid}</p>
                    </section>
                  )}
                  {r.evidence && (
                    <section>
                      <h3>{en ? 'Evidence' : '学习依据'}</h3>
                      <div className="evidence">
                        <Quote />
                        <p>{r.evidence}</p>
                      </div>
                    </section>
                  )}
                  <section className="recent">
                    <h3>最近动态</h3>
                    {logs.slice(0, 5).map((e) => (
                      <div className="entry" key={e.id}>
                        <ActivityIcon type={e.type} />
                        <span>
                          {source(e.source)} · {e.detail}
                        </span>
                        <small>{time(e.time)}</small>
                      </div>
                    ))}
                  </section>
                </>
              )}
            </article>
          </div>
        ) : page === 6 ? (
          <Discovery
            projects={projects}
            project={here}
            finish={async (items) => {
              await refresh()
              if (items.length) open(items[0].id)
              notice(
                items.some((item) => item.status === 'candidate')
                  ? '新经验已加入待确认，请核对后再启用'
                  : '经验已在库中，保留原状态',
              )
            }}
          />
        ) : page === 4 ? (
          <ImpactPage data={data} edit={edit} open={open} disable={flip} guide={() => popup('trial')} />
        ) : page === 5 ? (
          <div className="page">
            <h2>组合你的资源包</h2>
            <p>选择想要复用的资源，导出到另一台设备或与他人分享。已过期的资源不参与导出。</p>
            <div className="packtools">
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!rows.length && rows.every((r) => selected.includes(r.id))}
                  onChange={(e) =>
                    mark(
                      e.target.checked
                        ? Array.from(new Set([...selected, ...rows.map((r) => r.id)]))
                        : selected.filter((key) => !rows.some((r) => r.id === key)),
                    )
                  }
                />
                选择当前列表
              </label>
              <button onClick={() => mark([])}>清空</button>
            </div>
            {rows.map((item) => (
              <label key={item.id} className="packrow">
                <input
                  type="checkbox"
                  checked={selected.includes(item.id)}
                  onChange={(e) =>
                    mark(e.target.checked ? [...selected, item.id] : selected.filter((i) => i !== item.id))
                  }
                />
                <KindIcon box kind={item.kind} />
                <span>
                  <strong>{item.title}</strong>
                  <small>
                    {short(item.project)} · {item.rule}
                  </small>
                </span>
                <Badge value={item.status} />
              </label>
            ))}
            {!rows.length && <Blank>没有可选择的资源</Blank>}
            <div className="export">
              <label className="check">
                <input
                  type="checkbox"
                  disabled={origins.size !== 1}
                  checked={withExamples}
                  onChange={(e) => include(e.target.checked)}
                />
                包含改前改后文字
              </label>
              <small>
                {origins.size > 1
                  ? '已选多个项目。要包含改前改后文字，请按项目分别导出。'
                  : '包含任务领域与验收标准，不含图片、路径和学习依据。分享前请核对正文。'}
              </small>
              <div className="line">
                <strong>已选 {exportable.length} 条</strong>
                <button disabled={!exportable.length} className="btn" onClick={() => download('md')}>
                  Markdown
                </button>
                <button disabled={!exportable.length} className="primary" onClick={() => download('json')}>
                  <ArrowDownToLine />
                  导出 JSON
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="page" key={page}>
            <h2>{page === 2 ? '从反馈中学到的经验' : '提供给助手的经验'}</h2>
            <p>
              {page === 2
                ? '单次选择保留为候选。你可以随时查看依据、修改或停用。'
                : '评价和纠正标记分别记录，会影响后续相同领域的排序。不确定时可以留空。'}
              {activity.length >= 500 && '此处仅检索最近 500 条动态。'}
            </p>
            {page === 3 && (
              <div className="segments log-views" role="group" aria-label="记录类型">
                {['最近投递', '未评价', '评价动态'].map((label) => (
                  <button key={label} aria-pressed={logView === label} onClick={() => setLogView(label)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {page === 2 && candidate > 0 && (
              <button className="warning" onClick={candidates}>
                {candidate} 条资源待确认
                <ChevronRight />
              </button>
            )}
            {events.map((e) => (
              <div className="log" key={e.id}>
                <ActivityIcon type={e.type} />
                <button onClick={() => open(e.resourceId)}>
                  <strong>{e.title}</strong>
                  <span>{e.detail}</span>
                  <small>
                    {e.type === 'reuse' && (e.domain || '未分类') + '　'}
                    {source(e.source)}　{short(e.project)}　{time(e.time)}
                  </small>
                </button>
                {e.type === 'reuse' && <Rate event={e} refresh={refresh} notice={notice} />}
                <button aria-label="查看详情" onClick={() => open(e.resourceId)}>
                  <ChevronRight />
                </button>
              </div>
            ))}
            {!events.length && (
              <Blank>
                <span>
                  {needle
                    ? '没有匹配的记录'
                    : page === 3 && logView === '未评价'
                      ? '最近的记录中没有待评价的投递'
                      : '暂无记录'}
                </span>
                {page === 3 && (
                  <button className="btn" onClick={() => popup('trial')}>
                    试用说明
                  </button>
                )}
              </Blank>
            )}
          </div>
        )}
      </main>
      {(modal === 'edit' || modal === 'scope' || modal === 'renew') && (
        <Editor
          {...props}
          initial={draft}
          saved={saved}
          focusDomains={modal === 'scope'}
          focusDate={modal === 'renew'}
        />
      )}
      {modal === 'resolve' && pair && (
        <Resolve
          pair={pair}
          close={close}
          finish={async (item) => {
            await saved(item)
            notice('所选经验已启用，另一条已停用')
          }}
        />
      )}
      {modal === 'trial' && (
        <TrialGuide
          close={close}
          demo={data.demo}
          connect={() => popup('settings')}
          records={() => {
            close()
            go(3)
          }}
        />
      )}
      {modal === 'import' && (
        <Importer
          {...props}
          done={async (rs) => {
            await refresh()
            if (rs.length) open(rs[0].id)
            else close()
          }}
        />
      )}
      {modal === 'preview' && (
        <Preview {...props} domain={domain} open={open} demo={data.demo} refresh={refresh} />
      )}
      {modal === 'history' && (
        <History
          close={close}
          versions={versions}
          restore={(old) => edit({ ...old, version: versions[0].version })}
        />
      )}
      {modal === 'zoom' && r && <Zoom r={r} initial={pic} close={close} />}
      {modal === 'copy' && r && (
        <Dialog title="填入模板参数" close={close}>
          <div className="form">
            {vars(reusable(r)).map((v) => (
              <label key={v}>
                {v}
                <input
                  value={Object.hasOwn(values, v) ? values[v] : ''}
                  onChange={(e) => fill({ ...values, [v]: e.target.value })}
                />
              </label>
            ))}
            <p>{copyRule(r, values)}</p>
            <button className="primary" onClick={() => copy(copyRule(r, values))}>
              <Copy />
              复制结果
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'settings' && (
        <Dialog title="资源库与助手连接" close={close}>
          <div className="form">
            <p>
              {data.demo
                ? '当前为独立演示库，示例和修改仅在本次服务运行期间保留。退出后运行 npm start 即可使用本地库。'
                : '资料保存在本机。仅在主动连接的工作区启用学习。跨项目偏好会作为上下文发送给当前助手。'}
            </p>
            {workspaces.map((w) => (
              <div key={w.host + w.project} className="entry">
                <CheckCheck />
                <strong>{source(w.host)}</strong>
                <small>{w.project}</small>
              </div>
            ))}
            {!data.demo && (
              <>
                <h3>在项目根目录运行</h3>
                <small>
                  把 PATH 换成目标工作区。连接后，请在助手中检查并信任 Hook 与 MCP。断开时把 connect 替换为
                  disconnect。
                </small>
                {['codex', 'claude'].map((host) => {
                  const command = 'node dist/cli.js connect ' + host + ' --workspace "PATH"'
                  return (
                    <button key={host} className="code" onClick={() => copy(command)}>
                      {command}
                      <Copy />
                    </button>
                  )
                })}
              </>
            )}
          </div>
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
