import { useState } from 'react'
import {
  ArrowLeftRight,
  ArrowDown,
  ChartColumn,
  Pause,
  Pencil,
  Shapes,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react'
import { api, Dialog, KindIcon, type State } from './lib'
import type { Activity, Counts, Impact, Resource, Summary } from '../src/types'

export function Rate({
  event,
  refresh,
  notice,
}: {
  event: Activity
  refresh: () => Promise<void>
  notice: (text: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const { id, helpful, corrected } = event
  if (event.outdated)
    return (
      <div className="rate past">
        <small>已改写、停用或过期，仅供回顾</small>
        {helpful === undefined ? '未评价' : helpful ? '有效' : '不适用'} ·{' '}
        {corrected === undefined ? '未标记' : corrected ? '需要再次纠正' : '无需纠正'}
      </div>
    )

  async function submit(update: { helpful: boolean } | { corrected: boolean | null }) {
    if (busy) return
    setBusy(true)
    try {
      const vote = 'helpful' in update
      await api(vote ? 'vote' : 'correction', { event: id, ...update })
      await refresh()
      notice(vote ? '已记录你的评价' : update.corrected === null ? '已清除纠正标记' : '已记录纠正标记')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="rate" aria-busy={busy}>
      <div role="group" aria-label="复用评价">
        <button
          className="rate-pos"
          disabled={busy}
          aria-pressed={helpful === true}
          onClick={() => submit({ helpful: true })}
        >
          <ThumbsUp />
          有效
        </button>
        <button
          className="rate-neg"
          disabled={busy}
          aria-pressed={helpful === false}
          onClick={() => submit({ helpful: false })}
        >
          <ThumbsDown />
          不适用
        </button>
      </div>
      <div role="group" aria-label="纠正标记">
        <button
          className="rate-warn"
          disabled={busy}
          aria-pressed={corrected === true}
          onClick={() => submit({ corrected: true })}
        >
          需要再次纠正
        </button>
        <button
          className="rate-pos"
          disabled={busy}
          aria-pressed={corrected === false}
          onClick={() => submit({ corrected: false })}
        >
          无需纠正
        </button>
        {corrected !== undefined && (
          <button
            className="rate-clear"
            disabled={busy}
            aria-label="清除纠正标记"
            title="清除纠正标记"
            onClick={() => submit({ corrected: null })}
          >
            <X />
          </button>
        )}
      </div>
    </div>
  )
}

const periods = [
  ['week', '近 7 天'],
  ['fortnight', '近 14 天'],
  ['all', '全部时间'],
] as const

const coverage = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 })
const votes = (s: Counts) => s.helpful + s.unhelpful
const marks = (s: Counts) => s.corrected + s.unchanged

function Breakdown({ counts, corrections = false }: { counts: Counts; corrections?: boolean }) {
  const parts = corrections
    ? ([
        ['corrected', '需要再次纠正', counts.corrected],
        ['unchanged', '无需纠正', counts.unchanged],
        ['unknown', '未标记', counts.delivered - marks(counts)],
      ] as const)
    : ([
        ['helpful', '有效', counts.helpful],
        ['unhelpful', '不适用', counts.unhelpful],
        ['unknown', '未评价', counts.delivered - votes(counts)],
      ] as const)
  return (
    <section className="breakdown" aria-label={corrections ? '返工标记' : '复用评价'}>
      <h3>{corrections ? '手动标记返工' : '反馈覆盖率'}</h3>
      <div className="stat">
        <strong>
          {corrections
            ? marks(counts)
              ? counts.corrected
              : '—'
            : coverage.format(votes(counts) / counts.delivered)}
          {corrections && marks(counts) > 0 && <em>次</em>}
        </strong>
        <span>
          {corrections
            ? marks(counts)
              ? '已标记 ' + marks(counts) + ' 次，共提供 ' + counts.delivered + ' 次'
              : '尚未标记是否需要纠正'
            : '已评价 ' + votes(counts) + ' 次，共提供 ' + counts.delivered + ' 次'}
        </span>
      </div>
      <div className="distribution" aria-hidden="true">
        {parts.map(
          ([key, , count]) => count > 0 && <span key={key} className={key} style={{ flex: count }} />,
        )}
      </div>
      <div className="legend">
        {parts.map(([key, label, count]) => (
          <span key={key}>
            <i className={key} />
            {label} <b>{count}</b>
          </span>
        ))}
      </div>
    </section>
  )
}

function Domains({ domains }: Pick<Summary, 'domains'>) {
  const max = domains.reduce((max, d) => Math.max(max, d.delivered), 1)
  return (
    <section className="domain-stats">
      <h3>任务领域</h3>
      <p>按提供次数统计。返工只计算手动标记的记录。</p>
      <table aria-label="各任务领域的复用反馈">
        <thead>
          <tr>
            <th scope="col">领域</th>
            <th scope="col">提供</th>
            <th scope="col">有效</th>
            <th scope="col">不适用</th>
            <th scope="col">未评价</th>
            <th scope="col">返工 / 已标记</th>
          </tr>
        </thead>
        <tbody>
          {domains.map((d) => (
            <tr key={d.domain}>
              <th scope="row">{d.domain}</th>
              <td>
                <div className="volume">
                  <span aria-hidden="true">
                    <i style={{ width: (d.delivered / max) * 100 + '%' }} />
                  </span>
                  {d.delivered}
                </div>
              </td>
              <td>{d.helpful}</td>
              <td>{d.unhelpful}</td>
              <td>{d.delivered - votes(d)}</td>
              <td>{marks(d) ? d.corrected + ' / ' + marks(d) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

type ReviewActions = {
  edit: (r: Resource, scope?: boolean) => void
  open: (id: string) => void
  disable: (r: Resource) => Promise<void>
}

function Review({
  review,
  resources,
  open,
  edit,
  disable,
}: Pick<Summary, 'review'> & Pick<State, 'resources'> & ReviewActions) {
  const byId = new Map(resources.map((r) => [r.id, r]))
  return (
    <section className="review">
      <h3 tabIndex={-1} id="review-title">
        建议复核 {!!review.length && <span>{review.length}</span>}
      </h3>
      <p>仅看启用中的当前版本。建议不会自动修改或停用资源。</p>
      {!review.length && (
        <div className="no-review">
          <strong>暂无复核建议</strong>
          <p>同一领域多次出现不适用或返工时，相关资源会列在这里。</p>
        </div>
      )}
      {review.map((entry) => {
        const r = byId.get(entry.resourceId)
        if (!r) return null
        return (
          <article className="review-item" key={r.id + '-' + entry.domain}>
            <KindIcon kind={r.kind} box />
            <div>
              <button className="resource-link" onClick={() => open(r.id)}>
                {r.title}
              </button>
              <p>
                <b>{entry.domain}</b> · 提供 {entry.delivered} 次
                {!!entry.unhelpful && ' · 不适用 ' + entry.unhelpful + ' 次'}
                {!!entry.corrected && ' · 返工 ' + entry.corrected + ' 次'}
              </p>
              <small>
                {entry.reason === 'mixed'
                  ? '在其他领域有效，建议限定适用领域。'
                  : entry.reason === 'negative'
                    ? '请检查适用场景，或暂停提供这条经验。'
                    : '请检查复用方法和验收标准。'}
              </small>
              <div className="review-tools">
                <button onClick={() => edit(r)}>
                  <Pencil />
                  编辑
                </button>
                <button onClick={() => edit(r, true)}>
                  <Shapes />
                  限定领域
                </button>
                <button className="review-disable" onClick={() => disable(r)}>
                  <Pause />
                  停用
                </button>
              </div>
            </div>
          </article>
        )
      })}
    </section>
  )
}

export function ImpactPage({ data, guide, ...actions }: { data: State; guide: () => void } & ReviewActions) {
  const [period, setPeriod] = useState<keyof Impact>('fortnight')
  const s = data.impact[period]
  return (
    <div className="page impact">
      <div className="impact-title">
        <h2>复用反馈 {data.demo && <span>演示数据</span>}</h2>
        {!!s.review.length && (
          <button className="jump-review" onClick={() => document.getElementById('review-title')?.focus()}>
            {s.review.length} 项复核建议 <ArrowDown />
          </button>
        )}
        <div className="segments" role="group" aria-label="统计时段">
          {periods.map(([key, label]) => (
            <button key={key} onClick={() => setPeriod(key)} aria-pressed={key === period}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <p>每向助手提供一条经验记一次，包含历史版本。提供次数不代表采纳次数。</p>
      {s.delivered ? (
        <>
          <div className="overview">
            <Breakdown counts={s} />
            <Breakdown counts={s} corrections />
          </div>
          <div className="impact-details">
            <Domains domains={s.domains} />
            <Review resources={data.resources} review={s.review} {...actions} />
          </div>
        </>
      ) : (
        <div className="blank">
          <ChartColumn />
          {data.impact.all.delivered ? (
            <>
              <h3>这段时间还没有复用记录</h3>
              <button className="btn" onClick={() => setPeriod('all')}>
                查看全部时间
              </button>
            </>
          ) : (
            <>
              <h3>还没有复用记录</h3>
              <p>连接助手并在项目中使用已启用的经验。第一次提供经验后，这里就能查看反馈。</p>
              <button className="primary" onClick={guide}>
                了解如何试用
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

export function TrialGuide({
  close,
  demo,
  connect,
  records,
}: {
  close: () => void
  demo: boolean
  connect: () => void
  records: () => void
}) {
  return (
    <Dialog title="试用说明" close={close}>
      <div className="form trial-guide">
        {demo && (
          <p className="demo-hint">当前使用演示数据。你可以练习评价和调整资源，退出演示后更改会清空。</p>
        )}
        <section>
          <h3>1. 选一类经常重复的任务</h3>
          <p>
            例如每周整理会议纪要。连接助手，启用一条经验，照常工作 7 到 14 天。单纯预览匹配结果不会计入统计。
          </p>
        </section>
        <section>
          <h3>2. 在复用记录中分别反馈</h3>
          <p>
            根据实际结果选择「有效」或「不适用」。如果你还得再次纠正同一问题，可另行标记。两项互相独立，不确定就留空。标记只记录选择，不采集对话原文。
          </p>
        </section>
        <section>
          <h3>3. 分领域复核</h3>
          <p>先看有多少记录得到评价。未评价与未标记的结果未知，不能据此推断节省了多少返工。</p>
          <p>
            在所选时段内，同一版本在某领域有至少 2 次「不适用」且多于「有效」，或至少 2
            次「需要再次纠正」且多于「无需纠正」，就会建议复核。改写或停用后，历史反馈仍保留在汇总中。
          </p>
        </section>
        <div className="line">
          {!demo && (
            <button className="btn" onClick={connect}>
              连接助手
            </button>
          )}
          <button className="primary" onClick={records}>
            <ArrowLeftRight />
            前往复用记录
          </button>
        </div>
      </div>
    </Dialog>
  )
}
