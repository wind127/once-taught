import { toggleLanguage, useEnglish } from './language'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  MessageSquareText,
  Lightbulb,
  TriangleAlert,
  Palette,
  Repeat2,
  Workflow,
  BookImage,
  X,
  Check,
  ImageOff,
  Upload,
  Copy,
  ArrowRightLeft,
  Sparkles,
  Shapes,
  Play,
} from 'lucide-react'
import type { Resource, Activity, Kind, Host, Status, Impact } from '../src/types'
export type State = {
  demo: boolean
  resources: Resource[]
  workspaces: { project: string; host: Host }[]
  activity: Activity[]
  impact: Impact
  reuseCounts: Record<string, number>
  conflicts: Record<string, string[]>
  duplicates: Record<string, string[]>
  expired: string[]
}
export const labels = {
  prompt: '提示词',
  experience: '成功经验',
  lesson: '失败教训',
  taste: '审美偏好',
  habit: '使用习惯',
  workflow: '工作方法',
  example: '任务范例',
}
export const KindIcons = {
  prompt: MessageSquareText,
  experience: Lightbulb,
  lesson: TriangleAlert,
  taste: Palette,
  habit: Repeat2,
  workflow: Workflow,
  example: BookImage,
}
export const kinds = Object.keys(labels) as Kind[]
export const automatic = '*'
export function DomainBar({
  resources,
  value,
  change,
  tryDemo,
}: {
  resources: Resource[]
  value: string
  change: (value: string) => void
  tryDemo?: () => void
}) {
  const counts = new Map<string, number>()
  for (const r of resources) {
    for (const d of r.domains?.length ? r.domains : [automatic]) {
      counts.set(d, (counts.get(d) ?? 0) + 1)
    }
  }
  const names = [...counts.keys()]
  if (value && !counts.has(value)) names.push(value)
  const label = (d: string) => (d === automatic ? '自动判断' : d)
  const featured = ['编程', '数据分析', '会议', '视频', '写作', '绘图']
  const quick = [...new Set([...featured.filter((d) => counts.has(d)), ...names])].slice(0, 6)
  return (
    <div className="domainbar">
      <label>
        <Shapes />
        <select aria-label="按任务领域筛选" value={value} onChange={(e) => change(e.target.value)}>
          <option value="">全部任务领域</option>
          {names.map((d) => (
            <option key={d} value={d}>
              {label(d)}（{counts.get(d) ?? 0}）
            </option>
          ))}
        </select>
      </label>
      <div className="quickdomains">
        {quick.map((d) => (
          <button key={d} aria-pressed={value === d} onClick={() => change(value === d ? '' : d)}>
            {label(d)}
          </button>
        ))}
      </div>
      {tryDemo && (
        <button className="democall" onClick={tryDemo}>
          <Play />
          体验任务
        </button>
      )}
    </div>
  )
}
export function Criteria({ checks }: { checks?: string[] }) {
  const en = useEnglish()
  if (!checks?.length) return null
  return (
    <div className="criteria">
      <h3>{en ? 'Acceptance criteria' : '验收标准'}</h3>
      <ol>
        {checks.map((check, i) => (
          <li key={i}>{check}</li>
        ))}
      </ol>
    </div>
  )
}
export const status = { active: '已生效', candidate: '待确认', disabled: '已停用' }
export const source = (s: string) =>
  ({ codex: 'Codex', claude: 'Claude Code', manual: '手动记录', import: '资源包' })[s] || s
export const short = (p: string) => (p === '@local' ? '独立收藏' : p.split(/[\\/]/).pop() || p)
export const time = (d: string) =>
  new Date(d).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
const key = document.querySelector('meta[name=ot-key]')!.getAttribute('content')!
export async function api<T = any>(action: string, body: object = {}): Promise<T> {
  const res = await fetch('/api/' + action, {
    method: 'POST',
    headers: { 'X-Once-Taught': key },
    body: body instanceof File ? body : JSON.stringify(body),
  })
  const json = await res.json()
  if (!res.ok) throw Error(json.error || '无法访问资源库，请刷新页面')
  return json
}
export function KindIcon({ kind, box = false }: { kind: Kind; box?: boolean }) {
  const Icon = KindIcons[kind]
  return (
    <span className={'kind ' + kind + (box ? ' tile' : '')}>
      <Icon size={box ? 20 : 17} strokeWidth={1.8} />
    </span>
  )
}
export function Badge({ value }: { value: Status | 'expired' }) {
  const en = useEnglish()
  return (
    <span className={'badge ' + value}>
      <i />
      {value === 'expired'
        ? en
          ? 'Expired'
          : '已过期'
        : en
          ? { active: 'Active', candidate: 'Pending', disabled: 'Disabled' }[value]
          : status[value]}
    </span>
  )
}
export function Blank({ children }: { children: ReactNode }) {
  return (
    <div className="blank">
      <BookImage size={30} />
      {children}
    </div>
  )
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const en = useEnglish()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogbody">
        <header>
          <h2>{title}</h2>
          <button onClick={toggleLanguage}>{en ? '中文' : 'English'}</button>
          <button onClick={close} aria-label={en ? 'Close' : '关闭'}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export type Side = 'before' | 'after'
const imgUrl = (r: Resource, side: Side) =>
  '/media?key=' + key + '&id=' + r.id + '&side=' + side + '&v=' + r.version
function Artwork({ src, side, zoom }: { src: string; side: Side; zoom?: (side: Side) => void }) {
  const [failed, fail] = useState(false)
  const after = side === 'after'
  const image = (
    <img
      className={zoom ? undefined : 'large'}
      src={src}
      alt={after ? '采用的作品' : '原作品'}
      onError={() => fail(true)}
    />
  )
  if (failed)
    return (
      <button className="photo broken" onClick={() => fail(false)} title="检查图片引用，或点击重新加载">
        <ImageOff />
        原图不可用，点击重试
      </button>
    )
  if (!zoom) return image
  return (
    <button className="photo" onClick={() => zoom(side)} aria-label={after ? '放大采用图' : '放大原图'}>
      {image}
    </button>
  )
}
export function Zoom({ r, initial, close }: { r: Resource; initial: Side; close: () => void }) {
  const [side, switchTo] = useState(initial)
  const src = imgUrl(r, side)
  return (
    <Dialog title="作品预览" close={close}>
      {r.asset && r.assetBefore && (
        <div className="segments zoomtools">
          {(['before', 'after'] as const).map((value) => (
            <button
              key={value}
              aria-pressed={value === side}
              className={value === side ? 'chosen' : ''}
              onClick={() => switchTo(value)}
            >
              {value === 'before' ? '初始版本' : '采用版本'}
            </button>
          ))}
        </div>
      )}
      <Artwork key={src} src={src} side={side} />
    </Dialog>
  )
}
export function Compare({
  r,
  zoom,
  verbose = false,
}: {
  r: Resource
  zoom: (side: Side) => void
  verbose?: boolean
}) {
  return (
    <div className="compare">
      {(['before', 'after'] as const).map((side) => {
        const after = side === 'after',
          src = imgUrl(r, side),
          has = after ? r.asset : r.assetBefore
        if (!has && !r[side]) return null
        return (
          <figure key={side} className={side}>
            {has && <Artwork key={src} src={src} side={side} zoom={zoom} />}
            <figcaption className={has ? 'overlay' : ''}>
              {after ? (
                <>
                  <Check size={14} />
                  采用版本
                </>
              ) : (
                '初始版本'
              )}
            </figcaption>
            {(!has || verbose) && r[side] && <p>{r[side]}</p>}
          </figure>
        )
      })}
    </div>
  )
}
export function ActivityIcon({ type }: { type: string }) {
  const Icon =
    type === 'reuse' ? ArrowRightLeft : type === 'import' ? Upload : type === 'learn' ? Sparkles : Copy
  return (
    <span className="histicon">
      <Icon size={16} />
    </span>
  )
}
