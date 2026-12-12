import { useRef, useState } from 'react'
import {
  Check,
  ClipboardPaste,
  FilePenLine,
  FileCheck2,
  ShieldCheck,
  ListChecks,
  ScanText,
} from 'lucide-react'
import { domainNames, type Observation, type Resource } from '../src/types'
import { api, Badge, Criteria, Dialog, short } from './lib'

type Suggestion = { code: string; reason: string; observation: Observation }

function sample(domain: string) {
  if (domain === '编程') {
    const code = 'def square(n):\n    return n * n'
    return [code, code + '\n\nassert square(3) == 9\nassert square(0) == 0']
  }
  if (domain === '音频' || domain === '视频')
    return [
      '开场，介绍来宾。\n第一段采访，聊聊小店开张那天。',
      '00:00 开场，介绍来宾。\n00:24 第一段采访，聊聊小店开张那天。',
    ]
  if (['会议', '项目管理', '汇报'].includes(domain))
    return ['补齐调研问卷，汇总反馈。', '补齐调研问卷，汇总反馈。\n负责人待定，截止日期待定。']
  return ['🎉 **报名须知**\n请携带学生证。\n请提前到场。', '报名须知\n- 请携带学生证。\n- 请提前到场。']
}

export function Discovery({
  projects,
  project,
  finish,
}: {
  projects: string[]
  project: string
  finish: (items: Resource[]) => Promise<void>
}) {
  const [workspace, setWorkspace] = useState(project)
  const [domain, setDomain] = useState<string>('写作')
  const [before, setBefore] = useState('')
  const [after, setAfter] = useState('')
  const [suggestions, result] = useState<Suggestion[]>()
  const [codes, choose] = useState<string[]>([])
  const [error, report] = useState('')
  const [busy, wait] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  function reset() {
    report('')
    result(undefined)
    choose([])
  }
  function replace([first, second]: string[]) {
    reset()
    setBefore(first)
    setAfter(second)
  }
  async function run(save: boolean) {
    if (busy) return
    report('')
    wait(true)
    try {
      const request = { domain, before, after }
      if (save) {
        const items = await api<Resource[]>('discover', {
          ...request,
          project: workspace,
          confirmedCodes: codes,
        })
        await finish(items)
      } else {
        const choices = await api<Suggestion[]>('discover', request)
        choose([])
        result(choices)
        requestAnimationFrame(() => {
          heading.current?.focus({ preventScroll: true })
          heading.current?.scrollIntoView({ block: 'nearest' })
        })
      }
    } catch (e: any) {
      report(e.message)
    } finally {
      wait(false)
    }
  }
  const hasResult = !!suggestions?.length
  return (
    <div className="page discovery">
      <h2>从修改中找出可复用的做法</h2>
      <p>贴入同一份作品的两个版本，找出你希望助手下次也沿用的改动。</p>
      <div className="draft-controls">
        <label>
          任务领域
          <select
            disabled={busy}
            value={domain}
            onChange={(e) => {
              setDomain(e.target.value)
              reset()
            }}
          >
            {domainNames.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        {before || after ? (
          <button disabled={busy} onClick={() => replace(['', ''])}>
            清空两稿
          </button>
        ) : (
          <button className="fill-sample" disabled={busy} onClick={() => replace(sample(domain))}>
            <ClipboardPaste />
            填入示例
          </button>
        )}
      </div>
      <div className="drafts">
        {(['初稿', '定稿'] as const).map((label, i) => {
          const value = i ? after : before
          return (
            <label key={label}>
              <span>
                {i ? <FileCheck2 /> : <FilePenLine />}
                {label}
                <small>{value.length} / 4000</small>
              </span>
              <textarea
                aria-label={label}
                autoComplete="off"
                spellCheck={false}
                disabled={busy}
                rows={5}
                value={value}
                maxLength={4000}
                placeholder={i ? '贴入你修改后的版本' : '贴入修改前的文字、代码或脚本'}
                onChange={(e) => {
                  ;(i ? setAfter : setBefore)(e.target.value)
                  reset()
                }}
              />
            </label>
          )
        })}
      </div>
      <div className="extract-bar">
        <p>
          <ShieldCheck />
          仅在本机对照，不保存两稿原文。请先移除私人信息。
        </p>
        <button
          className="primary"
          onClick={() => run(false)}
          disabled={busy || !before.trim() || !after.trim() || !!suggestions}
        >
          <ScanText />
          {busy && !hasResult ? '提炼中…' : suggestions ? '已提炼' : '提炼经验'}
        </button>
      </div>
      {!hasResult && error && <p role="alert">{error}</p>}
      {suggestions && (
        <section className="discoveries">
          <h3 ref={heading} tabIndex={-1}>
            {hasResult ? '选择要保留的做法' : '没有找到明确的偏好变化'}
            {hasResult && <small>{suggestions.length} 条建议</small>}
          </h3>
          {!hasResult && (
            <p>
              可试试补充步骤编号、时间码或调整段落结构。仅修改事实、两稿内容不相关或含敏感信息时，可能没有结果。
            </p>
          )}
          {suggestions.map(({ code, reason, observation: o }) => (
            <label className="suggestion" key={code}>
              <input
                type="checkbox"
                checked={codes.includes(code)}
                disabled={busy}
                aria-label={o.title}
                onChange={(e) =>
                  choose(e.target.checked ? [...codes, code] : codes.filter((x) => x !== code))
                }
              />
              <span>
                <strong>{o.title}</strong>
                <small>{reason}</small>
              </span>
              <span className="proposal">
                {o.rule}
                {o.checks?.map((check) => (
                  <small key={check}>
                    <ListChecks />
                    验收时核对　{check}
                  </small>
                ))}
              </span>
            </label>
          ))}
        </section>
      )}
      {hasResult && (
        <div className="discovery-save">
          {error && <p role="alert">{error}</p>}
          <small>新经验仅存入所选项目，手动启用后才会复用。已存在的经验保留原状态。</small>
          <div>
            <label>
              所属项目
              <select value={workspace} disabled={busy} onChange={(e) => setWorkspace(e.target.value)}>
                {projects.map((p) => (
                  <option key={p} value={p}>
                    {short(p)}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary" disabled={busy || !codes.length} onClick={() => run(true)}>
              <Check />
              存入待确认{codes.length ? '（' + codes.length + '）' : ''}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export type Comparison = { current: Resource; other: Resource; duplicate: boolean }

export function Resolve({
  pair: { current, other, duplicate },
  close,
  finish,
}: {
  pair: Comparison
  close: () => void
  finish: (r: Resource) => Promise<void>
}) {
  const [keep, prefer] = useState(current)
  const remove = keep.id === current.id ? other : current
  const [error, report] = useState('')
  const [busy, wait] = useState(false)
  const checks = new Set([...(current.checks ?? []), ...(other.checks ?? [])])
  const blocked =
    current.avoid !== other.avoid || (current.expiresOn || '') !== (other.expiresOn || '')
      ? '避免事项或有效期不同，请先编辑成一致再合并。'
      : checks.size > 8
        ? '合并后会超过 8 条验收标准，请先精简。'
        : ''
  async function resolve(mode: 'prefer' | 'merge') {
    if (busy) return
    wait(true)
    report('')
    try {
      const item = await api<Resource>('resolve', {
        keep: keep.id,
        keepVersion: keep.version,
        other: remove.id,
        otherVersion: remove.version,
        mode,
      })
      await finish(item)
    } catch (e: any) {
      report(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <Dialog title={duplicate ? '对照相似经验' : '处理冲突'} close={close}>
      <div className="form resolve">
        <p>选择要保留并启用的经验。另一条会停用，仍可在资源库中查看和恢复。</p>
        {[current, other].map((item) => (
          <label key={item.id} className="resolution">
            <input
              type="radio"
              name="keep"
              checked={keep.id === item.id}
              disabled={busy}
              aria-label={item.title}
              onChange={() => prefer(item)}
            />
            <div>
              <div className="line">
                <strong>{item.title}</strong>
                <Badge value={item.status} />
              </div>
              <small>
                {[
                  short(item.project),
                  item.scope === 'global' ? '跨项目通用' : '仅所属项目',
                  ...(item.domains ?? []),
                  item.expiresOn ? '有效期至 ' + item.expiresOn : '未设期限',
                ].join(' · ')}
              </small>
              <p>{item.rule}</p>
              {item.avoid && <p>避免事项　{item.avoid}</p>}
              <Criteria checks={item.checks} />
            </div>
          </label>
        ))}
        {duplicate && (
          <small>
            {blocked ||
              '合并只追加另一条的验收标准，去重后共 ' + checks.size + ' 条。做法、范围和范例沿用所选经验。'}
          </small>
        )}
        <footer>
          {error && <p role="alert">{error}</p>}
          <button
            className={duplicate && !blocked ? 'btn' : 'primary'}
            disabled={busy}
            onClick={() => resolve('prefer')}
          >
            仅保留所选
          </button>
          {duplicate && !blocked && (
            <button className="primary" disabled={busy} onClick={() => resolve('merge')}>
              合并验收标准
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  )
}
